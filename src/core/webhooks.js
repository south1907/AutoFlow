"use strict";

const crypto = require("node:crypto");
const { assertFlowSocialReady } = require("./social-accounts");

function sanitizeSlug(raw) {
  const cleaned = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return cleaned || `hook-${crypto.randomBytes(4).toString("hex")}`;
}

function generateSecret() {
  return `afh_${crypto.randomBytes(20).toString("hex")}`;
}

function maskSecret(secret) {
  const s = String(secret || "");
  if (!s) return "";
  if (s.length <= 10) return "••••••••";
  return `${s.slice(0, 6)}••••••${s.slice(-4)}`;
}

function timingSafeEqualStr(a, b) {
  const ba = Buffer.from(String(a || ""), "utf8");
  const bb = Buffer.from(String(b || ""), "utf8");
  if (ba.length !== bb.length || ba.length === 0) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function redactHeaders(headers = {}) {
  const out = {};
  for (const [k, v] of Object.entries(headers || {})) {
    const lk = String(k).toLowerCase();
    if (/authorization|secret|token|cookie|signature|api-key/i.test(lk)) continue;
    out[lk] = Array.isArray(v) ? v.join(", ") : String(v ?? "");
  }
  return out;
}

class WebhookStore {
  constructor(db, { vault = null } = {}) {
    this.db = db;
    this.vault = vault;
  }

  _encrypt(val) {
    if (!val) return "";
    return this.vault ? this.vault.encrypt(val) : String(val);
  }

  _decrypt(val) {
    if (!val) return "";
    return this.vault ? this.vault.decrypt(val) : String(val);
  }

  _rowToItem(row, { includeSecret = false } = {}) {
    if (!row) return null;
    const secret = this._decrypt(row.secret);
    let profiles = ["default"];
    try { profiles = JSON.parse(row.profiles_json || '["default"]'); } catch {}
    const item = {
      id: row.id,
      name: row.name,
      slug: row.slug,
      secretMasked: maskSecret(secret),
      hasSecret: Boolean(secret),
      targetType: row.target_type === "crawler" ? "crawler" : "flow",
      targetId: row.target_id,
      profiles: Array.isArray(profiles) ? profiles : ["default"],
      enabled: row.enabled !== 0,
      waitForResult: row.wait_for_result === 1,
      closeProfileAfter: row.close_profile_after === 1,
      triggerCount: Number(row.trigger_count) || 0,
      lastTriggeredAt: row.last_triggered_at || null,
      lastStatus: row.last_status || null,
      lastRunId: row.last_run_id || null,
      lastError: row.last_error || null,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
    if (includeSecret) item.secret = secret;
    return item;
  }

  list() {
    return this.db.prepare("SELECT * FROM webhooks ORDER BY created_at DESC").all().map((r) => this._rowToItem(r));
  }

  get(id, opts = {}) {
    const row = this.db.prepare("SELECT * FROM webhooks WHERE id = ?").get(id);
    return this._rowToItem(row, opts);
  }

  getBySlug(slug) {
    const row = this.db.prepare("SELECT * FROM webhooks WHERE slug = ?").get(String(slug || "").trim().toLowerCase());
    return this._rowToItem(row, { includeSecret: true });
  }

  save(input = {}, id = null) {
    const name = String(input.name || "").trim().slice(0, 120);
    if (!name) throw new Error("Tên webhook không được để trống");
    const targetType = input.targetType === "crawler" ? "crawler" : "flow";
    const targetId = String(input.targetId || input.flowId || input.crawlerId || "").trim();
    if (!targetId) throw new Error("Cần chọn Workflow hoặc Crawler đích");

    const existingRow = id ? this.db.prepare("SELECT * FROM webhooks WHERE id = ?").get(id) : null;
    if (id && !existingRow) return null;
    const existing = existingRow ? this._rowToItem(existingRow, { includeSecret: true }) : null;

    const slug = input.slug !== undefined && String(input.slug).trim()
      ? sanitizeSlug(input.slug)
      : (existing?.slug || sanitizeSlug(name));

    // Check slug uniqueness
    const conflict = this.db.prepare("SELECT id FROM webhooks WHERE slug = ?").get(slug);
    if (conflict && conflict.id !== (existing?.id || id)) {
      throw new Error(`Slug webhook "${slug}" đã tồn tại`);
    }

    const profilesRaw = Array.isArray(input.profiles)
      ? input.profiles
      : String(input.profiles || "").split(/[,;\s]+/);
    const profiles = [...new Set(profilesRaw.map((p) => String(p || "").trim()).filter(Boolean))];
    const finalProfiles = profiles.length ? profiles : (existing?.profiles || ["default"]);

    const secret = (typeof input.secret === "string" && input.secret.trim())
      ? input.secret.trim().slice(0, 200)
      : (existing?.secret || generateSecret());

    const now = new Date().toISOString();
    const recordId = existing?.id || id || crypto.randomUUID();
    this.db.prepare(`
      INSERT INTO webhooks(
        id, name, slug, secret, target_type, target_id, profiles_json,
        enabled, wait_for_result, close_profile_after,
        trigger_count, last_triggered_at, last_status, last_run_id, last_error,
        created_at, updated_at
      ) VALUES(
        @id, @name, @slug, @secret, @target_type, @target_id, @profiles_json,
        @enabled, @wait_for_result, @close_profile_after,
        @trigger_count, @last_triggered_at, @last_status, @last_run_id, @last_error,
        @created_at, @updated_at
      )
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        slug = excluded.slug,
        secret = excluded.secret,
        target_type = excluded.target_type,
        target_id = excluded.target_id,
        profiles_json = excluded.profiles_json,
        enabled = excluded.enabled,
        wait_for_result = excluded.wait_for_result,
        close_profile_after = excluded.close_profile_after,
        updated_at = excluded.updated_at
    `).run({
      id: recordId,
      name,
      slug,
      secret: this._encrypt(secret),
      target_type: targetType,
      target_id: targetId,
      profiles_json: JSON.stringify(finalProfiles),
      enabled: input.enabled === false ? 0 : 1,
      wait_for_result: input.waitForResult === true ? 1 : 0,
      close_profile_after: input.closeProfileAfter === true ? 1 : 0,
      trigger_count: existing?.triggerCount || 0,
      last_triggered_at: existing?.lastTriggeredAt || null,
      last_status: existing?.lastStatus || null,
      last_run_id: existing?.lastRunId || null,
      last_error: existing?.lastError || null,
      created_at: existing?.createdAt || now,
      updated_at: now
    });

    return this.get(recordId, { includeSecret: !existing });
  }

  rotateSecret(id) {
    const existing = this.get(id, { includeSecret: true });
    if (!existing) return null;
    const nextSecret = generateSecret();
    const now = new Date().toISOString();
    this.db.prepare("UPDATE webhooks SET secret = ?, updated_at = ? WHERE id = ?")
      .run(this._encrypt(nextSecret), now, id);
    return this.get(id, { includeSecret: true });
  }

  delete(id) {
    this.db.prepare("DELETE FROM webhook_logs WHERE webhook_id = ?").run(id);
    return this.db.prepare("DELETE FROM webhooks WHERE id = ?").run(id).changes > 0;
  }

  recordLog({ webhookId, slug, status, runId = null, remoteIp = "", payloadPreview = "", error = null }) {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO webhook_logs(id, webhook_id, slug, status, run_id, remote_ip, payload_preview, error, created_at)
      VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, webhookId, slug, status, runId, String(remoteIp || "").slice(0, 80), String(payloadPreview || "").slice(0, 2000), error ? String(error).slice(0, 500) : null, now);
    this.db.prepare(`
      DELETE FROM webhook_logs WHERE webhook_id = ? AND id NOT IN (
        SELECT id FROM webhook_logs WHERE webhook_id = ? ORDER BY created_at DESC LIMIT 100
      )
    `).run(webhookId, webhookId);
  }

  recordTriggerStats(id, { status, runId = null, error = null }) {
    const now = new Date().toISOString();
    this.db.prepare(`
      UPDATE webhooks SET
        trigger_count = trigger_count + 1,
        last_triggered_at = ?,
        last_status = ?,
        last_run_id = ?,
        last_error = ?,
        updated_at = ?
      WHERE id = ?
    `).run(now, status, runId, error ? String(error).slice(0, 500) : null, now, id);
  }

  listLogs(webhookId, limit = 50) {
    const max = Math.max(1, Math.min(200, Number(limit) || 50));
    return this.db.prepare(
      "SELECT * FROM webhook_logs WHERE webhook_id = ? ORDER BY created_at DESC LIMIT ?"
    ).all(webhookId, max).map((r) => ({
      id: r.id,
      webhookId: r.webhook_id,
      slug: r.slug,
      status: r.status,
      runId: r.run_id,
      remoteIp: r.remote_ip,
      payloadPreview: r.payload_preview,
      error: r.error,
      createdAt: r.created_at
    }));
  }
}

function verifyWebhookAuth(req, rawBody, webhook, url) {
  const secret = String(webhook?.secret || "");
  if (!secret) return { ok: false, error: "Webhook chưa có khóa bí mật" };

  const headers = req?.headers || {};
  const sigHeader = String(headers["x-autoflow-signature"] || headers["x-hub-signature-256"] || "").trim();
  if (sigHeader) {
    const provided = sigHeader.replace(/^sha256=/i, "").trim().toLowerCase();
    const expected = crypto.createHmac("sha256", secret).update(Buffer.isBuffer(rawBody) ? rawBody : String(rawBody || ""), "utf8").digest("hex");
    if (timingSafeEqualStr(provided, expected)) {
      return { ok: true, method: "hmac-sha256" };
    }
    return { ok: false, error: "Chữ ký HMAC-SHA256 không hợp lệ" };
  }

  const secretHeader = String(headers["x-autoflow-secret"] || "").trim();
  if (secretHeader) {
    if (timingSafeEqualStr(secretHeader, secret)) return { ok: true, method: "header" };
    return { ok: false, error: "X-AutoFlow-Secret không hợp lệ" };
  }

  const authHeader = String(headers.authorization || "").trim();
  if (/^Bearer\s+/i.test(authHeader)) {
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (timingSafeEqualStr(token, secret)) return { ok: true, method: "bearer" };
    return { ok: false, error: "Bearer token không hợp lệ" };
  }

  const querySecret = url?.searchParams?.get("secret") || "";
  if (querySecret) {
    if (timingSafeEqualStr(querySecret, secret)) return { ok: true, method: "query" };
    return { ok: false, error: "Tham số secret không hợp lệ" };
  }

  return { ok: false, error: "Thiếu xác thực webhook (X-AutoFlow-Secret, Bearer hoặc X-AutoFlow-Signature)" };
}

async function waitForCompletion(getter, timeoutMs = 60_000) {
  const deadline = Date.now() + Math.max(1000, Math.min(120_000, timeoutMs));
  while (Date.now() < deadline) {
    const state = getter();
    if (!state || ["success", "error", "cancelled"].includes(state.status)) return state;
    await new Promise((r) => setTimeout(r, 80));
  }
  return getter();
}

async function executeWebhookTrigger({
  webhook, rawBody, parsedBody, req, url,
  store, runner, crawlerStore, crawlerEngine, meta, webhookStore
}) {
  const remoteIp = req?.socket?.remoteAddress || "";
  const preview = typeof rawBody === "string" ? rawBody.slice(0, 500) : JSON.stringify(parsedBody || {}).slice(0, 500);

  if (!webhook.enabled) {
    webhookStore.recordLog({ webhookId: webhook.id, slug: webhook.slug, status: "rejected", remoteIp, payloadPreview: preview, error: "Webhook đang tắt" });
    return { status: 403, body: { ok: false, error: "Webhook đang tắt" } };
  }

  const auth = verifyWebhookAuth(req, rawBody, webhook, url);
  if (!auth.ok) {
    webhookStore.recordLog({ webhookId: webhook.id, slug: webhook.slug, status: "unauthorized", remoteIp, payloadPreview: preview, error: auth.error });
    return { status: 401, body: { ok: false, error: auth.error } };
  }

  const queryObj = {};
  if (url?.searchParams) {
    for (const [k, v] of url.searchParams.entries()) {
      if (k.toLowerCase() === "secret") continue;
      queryObj[k] = v;
    }
  }

  const webhookVar = {
    slug: webhook.slug,
    authMethod: auth.method,
    receivedAt: new Date().toISOString(),
    query: queryObj,
    headers: redactHeaders(req?.headers || {}),
    body: parsedBody
  };

  try {
    if (webhook.targetType === "crawler") {
      const crawler = crawlerStore?.get?.(webhook.targetId);
      if (!crawler) throw Object.assign(new Error("Không tìm thấy Crawler đích"), { status: 404 });
      const started = crawlerEngine.start(crawler.id, {
        profilesOverride: Array.isArray(parsedBody?.profiles) && parsedBody.profiles.length ? parsedBody.profiles : null,
        closeProfileAfter: webhook.closeProfileAfter
      });
      webhookStore.recordTriggerStats(webhook.id, { status: "triggered", runId: started.id });
      webhookStore.recordLog({ webhookId: webhook.id, slug: webhook.slug, status: "triggered", runId: started.id, remoteIp, payloadPreview: preview });

      if (webhook.waitForResult) {
        const finalRun = await waitForCompletion(
          () => crawlerEngine.getActiveRun(started.id) || crawlerStore.getRun(started.id),
          60_000
        );
        webhookStore.recordTriggerStats(webhook.id, { status: finalRun?.status || "unknown", runId: started.id, error: finalRun?.error || null });
        return {
          status: 200,
          body: {
            ok: finalRun?.status === "success",
            targetType: "crawler",
            runId: started.id,
            status: finalRun?.status || "running",
            itemsCount: finalRun?.itemsCount ?? finalRun?.items?.length ?? 0,
            newItemsCount: finalRun?.newItemsCount ?? 0,
            error: finalRun?.error || null
          }
        };
      }
      return { status: 202, body: { ok: true, targetType: "crawler", runId: started.id, status: "running" } };
    }

    // Target: Flow
    const flow = store?.get?.(webhook.targetId);
    if (!flow) throw Object.assign(new Error("Không tìm thấy Workflow đích"), { status: 404 });

    const reqProfiles = Array.isArray(parsedBody?.profiles) && parsedBody.profiles.length
      ? parsedBody.profiles.map(String)
      : (parsedBody?.profile ? [String(parsedBody.profile)] : webhook.profiles);
    const profiles = reqProfiles.length ? reqProfiles : ["default"];

    if (meta) assertFlowSocialReady(flow, profiles, meta);

    const extraVars = (parsedBody?.variables && typeof parsedBody.variables === "object" && !Array.isArray(parsedBody.variables))
      ? parsedBody.variables
      : {};
    const variables = { ...extraVars, webhook: webhookVar };

    const job = profiles.length > 1
      ? runner.startBatch(flow, profiles, { variables, closeProfileAfter: webhook.closeProfileAfter })
      : runner.start(flow, profiles[0], { variables, closeProfileAfter: webhook.closeProfileAfter });

    webhookStore.recordTriggerStats(webhook.id, { status: "triggered", runId: job.id });
    webhookStore.recordLog({ webhookId: webhook.id, slug: webhook.slug, status: "triggered", runId: job.id, remoteIp, payloadPreview: preview });

    if (webhook.waitForResult) {
      const isBatch = Array.isArray(job.runIds);
      const finalJob = await waitForCompletion(
        () => (isBatch ? runner.getBatch(job.id) : runner.get(job.id)),
        60_000
      );
      webhookStore.recordTriggerStats(webhook.id, { status: finalJob?.status || "unknown", runId: job.id, error: finalJob?.error || null });
      return {
        status: 200,
        body: {
          ok: finalJob?.status === "success",
          targetType: "flow",
          runId: job.id,
          isBatch,
          status: finalJob?.status || "running",
          variables: isBatch ? undefined : (finalJob?.variables || {}),
          error: finalJob?.error || null
        }
      };
    }

    return {
      status: 202,
      body: { ok: true, targetType: "flow", runId: job.id, status: "running", profiles }
    };
  } catch (err) {
    webhookStore.recordTriggerStats(webhook.id, { status: "error", error: err.message });
    webhookStore.recordLog({ webhookId: webhook.id, slug: webhook.slug, status: "error", remoteIp, payloadPreview: preview, error: err.message });
    return { status: err.status || 400, body: { ok: false, error: err.message } };
  }
}

module.exports = {
  WebhookStore,
  sanitizeSlug,
  generateSecret,
  maskSecret,
  verifyWebhookAuth,
  executeWebhookTrigger
};
