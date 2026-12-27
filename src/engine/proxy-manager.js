"use strict";

const { checkProxy, maskProxy } = require("./proxy");

class ProxyManager {
  /**
   * Proxy health monitor, circuit breaker cooldown, and intelligent pool selector
   * supporting auto-rotation on failure or rate-limiting.
   */
  constructor({ proxyStore, checker = checkProxy, cooldownMs = 5 * 60_000, failThreshold = 2, degradedLatencyMs = 3500 } = {}) {
    this.proxyStore = proxyStore;
    this.checker = checker;
    this.cooldownMs = cooldownMs;
    this.failThreshold = Math.max(1, Number(failThreshold) || 2);
    this.degradedLatencyMs = degradedLatencyMs;
    this._rrCursor = 0;
  }

  _findProxy(valueOrId) {
    if (!this.proxyStore || !valueOrId) return null;
    const key = String(valueOrId).trim();
    return this.proxyStore.all().find((p) => p.id === key || p.value === key) || null;
  }

  _isInCooldown(proxy, nowMs = Date.now()) {
    if (!proxy?.disabledUntil) return false;
    const until = Date.parse(proxy.disabledUntil);
    return Number.isFinite(until) && until > nowMs;
  }

  reportSuccess(valueOrId, latencyMs = null, geo = null) {
    const item = this._findProxy(valueOrId);
    if (!item) return null;
    const latency = Number.isFinite(Number(latencyMs)) ? Math.round(Number(latencyMs)) : item.lastLatencyMs;
    const status = latency != null && latency >= this.degradedLatencyMs ? "degraded" : "healthy";
    const lastCheck = geo ? { at: new Date().toISOString(), check: { ok: true, latency_ms: latency, ...geo }, geo } : item.lastCheck;
    return this.proxyStore.put({
      ...item,
      status,
      failCount: 0,
      disabledUntil: null,
      lastLatencyMs: latency,
      lastCheck
    }, item.id);
  }

  reportFailure(valueOrId, reason = "Proxy error") {
    const item = this._findProxy(valueOrId);
    if (!item) return null;
    const failCount = (Number(item.failCount) || 0) + 1;
    const tripped = failCount >= this.failThreshold;
    const disabledUntil = tripped ? new Date(Date.now() + this.cooldownMs).toISOString() : item.disabledUntil;
    const status = tripped ? "dead" : "degraded";
    return this.proxyStore.put({
      ...item,
      status,
      failCount,
      disabledUntil,
      lastCheck: {
        at: new Date().toISOString(),
        check: { ok: false, error: String(reason || "Proxy error") },
        geo: null
      }
    }, item.id);
  }

  async checkOne(itemOrId) {
    const item = typeof itemOrId === "string" ? this._findProxy(itemOrId) : itemOrId;
    if (!item) throw new Error("Không tìm thấy proxy");
    const check = await this.checker(item.value);
    if (check && check.ok) {
      const geo = {
        ip: check.ip || null,
        country: check.country || null,
        country_code: check.country_code || null,
        city: check.city || null,
        timezone: check.timezone || null,
        isp: check.isp || null
      };
      const updated = this.reportSuccess(item.id, check.latency_ms, geo);
      return { id: item.id, name: item.name, masked: maskProxy(item.value), ok: true, status: updated?.status || "healthy", check, geo };
    }
    const updated = this.reportFailure(item.id, check?.error || "Không kết nối được proxy");
    return { id: item.id, name: item.name, masked: maskProxy(item.value), ok: false, status: updated?.status || "dead", check };
  }

  async checkAll({ concurrency = 5 } = {}) {
    if (!this.proxyStore) return { total: 0, healthy: 0, degraded: 0, dead: 0, results: [] };
    const list = this.proxyStore.all();
    const queue = [...list];
    const results = [];
    const limit = Math.max(1, Math.min(10, Number(concurrency) || 5, queue.length || 1));

    const workers = Array.from({ length: limit }, async () => {
      while (queue.length) {
        const item = queue.shift();
        try {
          results.push(await this.checkOne(item));
        } catch (err) {
          results.push({ id: item.id, name: item.name, ok: false, status: "dead", error: err.message });
        }
      }
    });
    await Promise.all(workers);

    let healthy = 0;
    let degraded = 0;
    let dead = 0;
    for (const r of results) {
      if (r.status === "healthy") healthy += 1;
      else if (r.status === "degraded") degraded += 1;
      else dead += 1;
    }
    return { total: list.length, healthy, degraded, dead, results };
  }

  listHealthy({ excludeValues = [], allowCooldownFallback = false } = {}) {
    if (!this.proxyStore) return [];
    const excluded = new Set((excludeValues || []).filter(Boolean));
    const nowMs = Date.now();
    const all = this.proxyStore.all().filter((p) => p.value && !excluded.has(p.value));
    const active = all.filter((p) => !this._isInCooldown(p, nowMs) && p.status !== "dead");
    if (active.length || !allowCooldownFallback) return active;
    // Fallback to expired-dead or cooldown proxies if pool is exhausted
    return all.filter((p) => !this._isInCooldown(p, nowMs));
  }

  pickNext({ excludeValues = [], usedValues = [], strategy = "lowest-latency" } = {}) {
    const candidates = this.listHealthy({ excludeValues, allowCooldownFallback: true });
    if (!candidates.length) return null;

    const usedCounts = new Map();
    for (const v of usedValues || []) {
      if (!v) continue;
      usedCounts.set(v, (usedCounts.get(v) || 0) + 1);
    }

    if (strategy === "random") {
      return candidates[Math.floor(Math.random() * candidates.length)];
    }

    if (strategy === "round-robin") {
      const picked = candidates[this._rrCursor % candidates.length];
      this._rrCursor = (this._rrCursor + 1) % candidates.length;
      return picked;
    }

    if (strategy === "least-used") {
      const sorted = [...candidates].sort((a, b) => {
        const ua = usedCounts.get(a.value) || 0;
        const ub = usedCounts.get(b.value) || 0;
        if (ua !== ub) return ua - ub;
        return (a.lastLatencyMs ?? 99999) - (b.lastLatencyMs ?? 99999);
      });
      return sorted[0];
    }

    // Default: lowest-latency (prefer healthy over unknown/degraded, then lowest latency)
    const rank = (s) => (s === "healthy" ? 0 : s === "unknown" ? 1 : s === "degraded" ? 2 : 3);
    const sorted = [...candidates].sort((a, b) => {
      const ra = rank(a.status);
      const rb = rank(b.status);
      if (ra !== rb) return ra - rb;
      const la = a.lastLatencyMs ?? 50_000;
      const lb = b.lastLatencyMs ?? 50_000;
      if (la !== lb) return la - lb;
      return (usedCounts.get(a.value) || 0) - (usedCounts.get(b.value) || 0);
    });
    return sorted[0];
  }
}

module.exports = { ProxyManager };
