"use strict";

function matchField(part, value) {
  if (part === "*") return true;
  if (part.startsWith("*/")) {
    const step = Number(part.slice(2));
    return Number.isInteger(step) && step > 0 && value % step === 0;
  }
  return part.split(",").some((token) => Number(token) === value);
}

function cronMatches(cron, date = new Date()) {
  const parts = String(cron || "").trim().split(/\s+/);
  if (parts.length !== 5) return false;
  const fields = [date.getMinutes(), date.getHours(), date.getDate(), date.getMonth() + 1, date.getDay()];
  return parts.every((part, index) => matchField(part, fields[index]));
}

function cronWasDueSince(cron, from, to, maxMinutes = 1440) {
  const start = from ? new Date(from) : null;
  if (!start || Number.isNaN(start.getTime())) return false;
  const end = to instanceof Date ? to : new Date(to);
  let cursor = new Date(start.getTime());
  cursor.setSeconds(0, 0);
  cursor = new Date(cursor.getTime() + 60_000);
  const earliest = new Date(Math.max(cursor.getTime(), end.getTime() - maxMinutes * 60_000));
  cursor = earliest;
  while (cursor <= end) {
    if (cronMatches(cron, cursor)) return true;
    cursor = new Date(cursor.getTime() + 60_000);
  }
  return false;
}

function ranInMinute(timestamp, date) {
  if (!timestamp) return false;
  const ranAt = new Date(timestamp);
  if (Number.isNaN(ranAt.getTime())) return false;
  return ranAt.getFullYear() === date.getFullYear()
    && ranAt.getMonth() === date.getMonth()
    && ranAt.getDate() === date.getDate()
    && ranAt.getHours() === date.getHours()
    && ranAt.getMinutes() === date.getMinutes();
}

class Scheduler {
  constructor({ scheduleStore, flowStore, runner, intervalMs = 15_000, socialGuard = null } = {}) {
    this.scheduleStore = scheduleStore;
    this.flowStore = flowStore;
    this.runner = runner;
    this.intervalMs = intervalMs;
    this.socialGuard = typeof socialGuard === "function" ? socialGuard : null;
    this.timer = null;
    this.lastTickMinute = "";
    this.active = new Map();
  }

  start() {
    if (this.timer) return;
    this.recoverInterrupted();
    this.tick().catch(() => {});
    this.timer = setInterval(() => this.tick().catch(() => {}), this.intervalMs);
    if (this.timer.unref) this.timer.unref();
  }

  recoverInterrupted(now = new Date()) {
    for (const schedule of this.scheduleStore.all()) {
      if (schedule.lastStatus !== "running") continue;
      this.fail(schedule, new Error("AutoFlow đã dừng khi lịch đang chạy"), now);
    }
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  setSocialGuard(fn) {
    this.socialGuard = typeof fn === "function" ? fn : null;
  }

  async tick() {
    const now = new Date();
    this.reconcile(now);
    const minuteKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}-${now.getMinutes()}`;
    for (const schedule of this.scheduleStore.all()) {
      if (!schedule.enabled) continue;
      const flow = this.flowStore.get(schedule.flowId);
      if (!flow || this.active.has(schedule.id)) continue;
      let due = false;
      const retryAt = schedule.retryAt ? Date.parse(schedule.retryAt) : 0;
      if (retryAt) {
        if (retryAt > now.getTime()) continue;
        due = true;
      } else if (schedule.kind === "cron") {
        if (this.lastTickMinute !== minuteKey) {
          due = (!ranInMinute(schedule.lastRunAt, now) && cronMatches(schedule.cron, now))
            || (schedule.catchUp !== false && cronWasDueSince(schedule.cron, schedule.lastRunAt, now));
        }
      } else {
        const last = schedule.lastRunAt ? Date.parse(schedule.lastRunAt) : 0;
        due = now.getTime() - last >= (schedule.intervalMinutes || 60) * 60_000;
      }
      if (!due) continue;
      try {
        this.launch(schedule, flow, now);
      } catch (error) {
        this.fail(schedule, error, now);
      }
    }
    this.lastTickMinute = minuteKey;
  }

  launch(schedule, flow, now = new Date()) {
    if (this.socialGuard) this.socialGuard(flow, schedule.profiles);
    const opts = { scheduleId: schedule.id, closeProfileAfter: schedule.closeProfileAfter !== false };
    const job = schedule.profiles.length === 1
      ? this.runner.start(flow, schedule.profiles[0], opts)
      : this.runner.startBatch(flow, schedule.profiles, opts);
    this.active.set(schedule.id, job);
    const kind = Array.isArray(job.runIds) || Array.isArray(job.profiles) ? "batch" : "run";
    this.scheduleStore.runtime(schedule.id, {
      lastRunAt: now.toISOString(), lastStatus: "running", lastError: null, lastRunId: job.id, retryAt: null
    });
    this.scheduleStore.pushRunHistory(schedule.id, {
      id: job.id, kind,
      profile: kind === "run" ? schedule.profiles[0] : schedule.profiles.join(", "),
      startedAt: job.startedAt || now.toISOString(), finishedAt: null, status: "running", error: null
    });
    return job;
  }

  reconcile(now = new Date()) {
    for (const [scheduleId, job] of this.active) {
      if (!["success", "error", "cancelled"].includes(job.status)) continue;
      this.active.delete(scheduleId);
      const schedule = this.scheduleStore.get(scheduleId);
      if (!schedule) continue;
      this.scheduleStore.pushRunHistory(scheduleId, {
        id: job.id, finishedAt: job.finishedAt || now.toISOString(), status: job.status, error: job.error || null
      });
      if (job.status === "success") {
        this.scheduleStore.runtime(scheduleId, {
          lastFinishedAt: job.finishedAt || now.toISOString(), lastStatus: "success",
          lastError: null, retryAttempt: 0, retryAt: null
        });
      } else {
        this.fail(schedule, new Error(job.error || `Run ${job.status}`), now, job.finishedAt);
      }
    }
  }

  fail(schedule, error, now = new Date(), finishedAt = null) {
    const attempt = Math.max(0, Number(schedule.retryAttempt) || 0);
    const maxRetries = Math.max(0, Number(schedule.retryCount) || 0);
    const nextAttempt = attempt + 1;
    const retry = nextAttempt <= maxRetries;
    const backoff = Math.max(1, Number(schedule.retryBackoffSeconds) || 30) * (2 ** attempt);
    this.scheduleStore.runtime(schedule.id, {
      lastFinishedAt: finishedAt || now.toISOString(),
      lastStatus: retry ? "retrying" : "error",
      lastError: error.message,
      retryAttempt: retry ? nextAttempt : 0,
      retryAt: retry ? new Date(now.getTime() + backoff * 1000).toISOString() : null
    });
  }

  runNow(id) {
    const schedule = this.scheduleStore.get(id);
    if (!schedule) throw new Error("Không tìm thấy lịch");
    if (this.active.has(id)) throw new Error("Lịch đang chạy");
    const flow = this.flowStore.get(schedule.flowId);
    if (!flow) throw new Error("Không tìm thấy flow của lịch");
    const now = new Date();
    try { return this.launch(schedule, flow, now); } catch (error) { this.fail(schedule, error, now); throw error; }
  }

  history(id, { limit = 50 } = {}) {
    const schedule = this.scheduleStore.get(id);
    if (!schedule) return null;
    const max = Math.min(100, Math.max(1, Number(limit) || 50));
    const fromSchedule = Array.isArray(schedule.runHistory) ? schedule.runHistory : [];
    const belongs = (run) => run?.scheduleId === id;
    const fromLogs = (this.runner?.logStore?.all?.() || []).filter(belongs);
    const fromMemory = [...(this.runner?.list?.() || []), ...(this.runner?.listBatches?.() || [])].filter(belongs);
    const byId = new Map();
    for (const row of [...fromSchedule, ...fromLogs, ...fromMemory]) {
      if (!row?.id) continue;
      const prev = byId.get(row.id) || {};
      byId.set(row.id, {
        ...prev, ...row,
        kind: row.kind || (row.runIds || row.profiles ? "batch" : "run"),
        profile: row.profile || (Array.isArray(row.profiles) ? row.profiles.join(", ") : prev.profile) || null,
        startedAt: row.startedAt || prev.startedAt || null,
        finishedAt: row.finishedAt || prev.finishedAt || null,
        status: row.status || prev.status || "unknown",
        error: row.error ?? prev.error ?? null,
        entryCount: row.entryCount ?? row.entries?.length ?? prev.entryCount ?? 0,
        flowName: row.flowName || prev.flowName || null
      });
    }
    const runs = [...byId.values()]
      .sort((a, b) => String(b.startedAt || "").localeCompare(String(a.startedAt || "")))
      .slice(0, max);
    return { schedule, runs };
  }
}

module.exports = { Scheduler, cronMatches, cronWasDueSince, ranInMinute };
