"use strict";

const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { openDatabase, defaultDataDir } = require("./db");
const { SENSITIVE_SETTINGS_KEYS } = require("./crypto-vault");
const { validateCron, nextScheduleRun } = require("./cron");

function jsonSafe(value, seen = new WeakSet()) {
  if (typeof value === "bigint") return String(value);
  if (!value || typeof value !== "object") return value;
  if (seen.has(value)) return "[Circular]";
  seen.add(value);
  const output = Array.isArray(value) ? [] : {};
  for (const [key, child] of Object.entries(value)) output[key] = jsonSafe(child, seen);
  seen.delete(value);
  return output;
}

function resolveDb(dbOrDir) {
  if (dbOrDir && typeof dbOrDir.prepare === "function") return dbOrDir;
  if (typeof dbOrDir === "string") {
    const looksLikeFile = /\.(json|sqlite|db)$/i.test(dbOrDir);
    const dir = looksLikeFile ? path.dirname(dbOrDir) : dbOrDir;
    return openDatabase(dir);
  }
  return openDatabase(defaultDataDir());
}

class SettingsStore {
  constructor(dbOrDir, { vault = null } = {}) {
    this.db = resolveDb(dbOrDir);
    this.vault = vault;
    this.defaults = {
      concurrency: 2,
      chromeExecutablePath: process.env.CHROME_PATH || "",
      defaultHeadless: false,
      defaultTurnstile: false,
      autoRecoverCrash: false,
      telegramBotToken: "",
      telegramChatId: "",
      discordWebhookUrl: "",
      webhookUrl: "",
      notifyOnSuccess: false,
      notifyOnError: true,
      notifyOnCrash: true,
      theme: "dark"
    };
  }

  _readAll() {
    const rows = this.db.prepare("SELECT key, value FROM settings").all();
    const data = { ...this.defaults };
    for (const row of rows) {
      let rawVal = row.value;
      if (SENSITIVE_SETTINGS_KEYS.has(row.key) && this.vault && rawVal) {
        rawVal = this.vault.decrypt(rawVal);
      }
      if (row.key === "concurrency") {
        const n = Number(rawVal);
        data.concurrency = Number.isFinite(n) ? n : data.concurrency;
      } else {
        try {
          data[row.key] = JSON.parse(rawVal);
        } catch {
          data[row.key] = rawVal;
        }
      }
    }
    return data;
  }

  get() {
    const data = this._readAll();
    return {
      concurrency: data.concurrency,
      chromeExecutablePath: data.chromeExecutablePath || "",
      defaultHeadless: Boolean(data.defaultHeadless),
      defaultTurnstile: Boolean(data.defaultTurnstile),
      autoRecoverCrash: Boolean(data.autoRecoverCrash),
      telegramBotToken: data.telegramBotToken ? "••••••••" : "",
      hasTelegramBotToken: Boolean(data.telegramBotToken),
      telegramChatId: data.telegramChatId || "",
      discordWebhookUrl: data.discordWebhookUrl || "",
      webhookUrl: data.webhookUrl || "",
      notifyOnSuccess: Boolean(data.notifyOnSuccess),
      notifyOnError: data.notifyOnError !== false,
      notifyOnCrash: data.notifyOnCrash !== false,
      theme: data.theme || "dark"
    };
  }

  raw() {
    return this._readAll();
  }

  _write(data) {
    const upsert = this.db.prepare(`
      INSERT INTO settings(key, value) VALUES(?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `);
    const tx = this.db.transaction(() => {
      for (const [key, value] of Object.entries(data)) {
        if (value === undefined) continue;
        let stored = typeof value === "string" ? value : JSON.stringify(value);
        if (SENSITIVE_SETTINGS_KEYS.has(key) && this.vault && stored) {
          stored = this.vault.encrypt(stored);
        }
        upsert.run(key, stored);
      }
    });
    tx();
  }

  update(input = {}) {
    const data = this._readAll();
    if (input.concurrency !== undefined) {
      const value = Number(input.concurrency);
      if (!Number.isInteger(value) || value < 1 || value > 20) {
        throw new Error("concurrency phải từ 1 đến 20");
      }
      data.concurrency = value;
    }
    if (typeof input.chromeExecutablePath === "string") {
      data.chromeExecutablePath = input.chromeExecutablePath.trim().slice(0, 500);
    }
    if (input.defaultHeadless !== undefined) {
      data.defaultHeadless = Boolean(input.defaultHeadless);
    }
    if (input.defaultTurnstile !== undefined) {
      data.defaultTurnstile = Boolean(input.defaultTurnstile);
    }
    if (input.autoRecoverCrash !== undefined) {
      data.autoRecoverCrash = Boolean(input.autoRecoverCrash);
    }
    if (typeof input.telegramBotToken === "string" && input.telegramBotToken !== "••••••••") {
      data.telegramBotToken = input.telegramBotToken.trim().slice(0, 200);
    }
    if (typeof input.telegramChatId === "string") {
      data.telegramChatId = input.telegramChatId.trim().slice(0, 100);
    }
    if (typeof input.discordWebhookUrl === "string") {
      data.discordWebhookUrl = input.discordWebhookUrl.trim().slice(0, 500);
    }
    if (typeof input.webhookUrl === "string") {
      data.webhookUrl = input.webhookUrl.trim().slice(0, 500);
    }
    if (input.notifyOnSuccess !== undefined) {
      data.notifyOnSuccess = Boolean(input.notifyOnSuccess);
    }
    if (input.notifyOnError !== undefined) {
      data.notifyOnError = Boolean(input.notifyOnError);
    }
    if (input.notifyOnCrash !== undefined) {
      data.notifyOnCrash = Boolean(input.notifyOnCrash);
    }
    if (typeof input.theme === "string") {
      data.theme = input.theme.slice(0, 40);
    }
    this._write(data);
    return this.get();
  }
}

class ProxyStore {
  constructor(dbOrDir, { vault = null } = {}) {
    this.db = resolveDb(dbOrDir);
    this.vault = vault;
  }

  _rowToItem(row) {
    const decrypted = this.vault ? this.vault.decrypt(row.value) : row.value;
    return {
      id: row.id,
      name: row.name,
      value: decrypted,
      notes: row.notes || "",
      status: row.status || "unknown",
      failCount: Number(row.fail_count) || 0,
      disabledUntil: row.disabled_until || null,
      lastLatencyMs: row.last_latency_ms != null ? Number(row.last_latency_ms) : null,
      lastCheck: row.last_check ? JSON.parse(row.last_check) : null,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  all() {
    return this.db.prepare("SELECT * FROM proxies ORDER BY created_at ASC").all().map((r) => this._rowToItem(r));
  }

  put(input, id) {
    if (!input || typeof input !== "object") throw new Error("Proxy không hợp lệ");
    const value = String(input.value || "").trim();
    if (!value) throw new Error("Giá trị proxy không được để trống");
    if (value.length > 500) throw new Error("Proxy quá dài");
    const existingRow = id ? this.db.prepare("SELECT * FROM proxies WHERE id = ?").get(id) : null;
    if (id && !existingRow) return null;
    const existing = existingRow ? this._rowToItem(existingRow) : null;
    const now = new Date().toISOString();
    const item = {
      id: id || (typeof input.id === "string" && input.id ? input.id : randomUUID()),
      name: String(input.name || value).slice(0, 120),
      value,
      notes: String(input.notes ?? existing?.notes ?? "").slice(0, 500),
      status: ["healthy", "degraded", "dead", "unknown"].includes(String(input.status || ""))
        ? String(input.status)
        : (existing?.status || "unknown"),
      failCount: input.failCount !== undefined ? Math.max(0, Number(input.failCount) || 0) : (existing?.failCount || 0),
      disabledUntil: input.disabledUntil !== undefined ? input.disabledUntil : (existing?.disabledUntil ?? null),
      lastLatencyMs: input.lastLatencyMs !== undefined ? input.lastLatencyMs : (existing?.lastLatencyMs ?? null),
      lastCheck: input.lastCheck !== undefined ? input.lastCheck : (existing?.lastCheck ?? null),
      createdAt: existing?.createdAt || input.createdAt || now,
      updatedAt: now
    };
    const storedValue = this.vault ? this.vault.encrypt(item.value) : item.value;
    this.db.prepare(`
      INSERT INTO proxies(id, name, value, notes, status, fail_count, disabled_until, last_latency_ms, last_check, created_at, updated_at)
      VALUES(@id, @name, @value, @notes, @status, @fail_count, @disabled_until, @last_latency_ms, @last_check, @created_at, @updated_at)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name, value = excluded.value, notes = excluded.notes,
        status = excluded.status, fail_count = excluded.fail_count,
        disabled_until = excluded.disabled_until, last_latency_ms = excluded.last_latency_ms,
        last_check = excluded.last_check, created_at = excluded.created_at, updated_at = excluded.updated_at
    `).run({
      id: item.id,
      name: item.name,
      value: storedValue,
      notes: item.notes,
      status: item.status,
      fail_count: item.failCount,
      disabled_until: item.disabledUntil,
      last_latency_ms: item.lastLatencyMs,
      last_check: item.lastCheck != null ? JSON.stringify(item.lastCheck) : null,
      created_at: item.createdAt,
      updated_at: item.updatedAt
    });
    return item;
  }

  delete(id) {
    return this.db.prepare("DELETE FROM proxies WHERE id = ?").run(id).changes > 0;
  }
}

class StorageStore {
  constructor(dbOrDir) {
    this.db = resolveDb(dbOrDir);
  }

  _rowToItem(row) {
    return {
      id: row.id,
      name: row.name,
      rows: JSON.parse(row.rows_json || "[]"),
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  all() {
    return this.db.prepare("SELECT * FROM storage_tables ORDER BY created_at ASC").all().map((r) => this._rowToItem(r));
  }

  get(id) {
    const row = this.db.prepare("SELECT * FROM storage_tables WHERE id = ?").get(id);
    return row ? this._rowToItem(row) : null;
  }

  put(input, id) {
    const name = String(input?.name || "").trim();
    if (!name) throw new Error("Tên bảng không được để trống");
    const rows = Array.isArray(input.rows) ? input.rows.slice(0, 5000) : [];
    const existing = id ? this.db.prepare("SELECT * FROM storage_tables WHERE id = ?").get(id) : null;
    if (id && !existing) return null;
    const now = new Date().toISOString();
    const item = {
      id: id || (typeof input.id === "string" && input.id ? input.id : randomUUID()),
      name: name.slice(0, 120),
      rows,
      createdAt: existing?.created_at || input?.createdAt || now,
      updatedAt: now
    };
    this.db.prepare(`
      INSERT INTO storage_tables(id, name, rows_json, created_at, updated_at)
      VALUES(@id, @name, @rows_json, @created_at, @updated_at)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name, rows_json = excluded.rows_json,
        created_at = excluded.created_at, updated_at = excluded.updated_at
    `).run({
      id: item.id,
      name: item.name,
      rows_json: JSON.stringify(item.rows),
      created_at: item.createdAt,
      updated_at: item.updatedAt
    });
    return item;
  }

  delete(id) {
    return this.db.prepare("DELETE FROM storage_tables WHERE id = ?").run(id).changes > 0;
  }

  asContext() {
    const context = {};
    for (const table of this.all()) context[table.name] = table.rows;
    return context;
  }

  appendValue(tableName, column, value) {
    const name = String(tableName || "").trim();
    const col = String(column || "").trim() || "value";
    if (!name) throw new Error("Tên bảng storage trống");
    let table = this.all().find((item) => item.name === name);
    if (!table) table = this.put({ name, rows: [] });
    const rows = Array.isArray(table.rows) ? [...table.rows] : [];
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      rows.push(value);
    } else if (Array.isArray(value)) {
      for (const item of value) {
        rows.push(item !== null && typeof item === "object" ? item : { [col]: item });
      }
    } else {
      rows.push({ [col]: value });
    }
    return this.put({ name: table.name, rows }, table.id);
  }
}

class LogStore {
  constructor(dbOrDir) {
    this.db = resolveDb(dbOrDir);
  }

  _rowToItem(row) {
    try {
      return JSON.parse(row.document);
    } catch {
      return {
        id: row.id,
        flowId: row.flow_id,
        flowName: row.flow_name,
        profile: row.profile,
        status: row.status,
        startedAt: row.started_at,
        finishedAt: row.finished_at,
        error: row.error
      };
    }
  }

  all() {
    return this.db.prepare("SELECT * FROM runs ORDER BY started_at DESC").all().map((r) => this._rowToItem(r));
  }

  get(id) {
    const row = this.db.prepare("SELECT * FROM runs WHERE id = ?").get(id);
    return row ? this._rowToItem(row) : null;
  }

  upsert(run) {
    const compact = {
      id: run.id,
      flowId: run.flowId,
      flowName: run.flowName,
      profile: run.profile,
      batchId: run.batchId || null,
      scheduleId: run.scheduleId || null,
      status: run.status,
      startedAt: run.startedAt,
      finishedAt: run.finishedAt,
      error: run.error,
      totalSteps: run.totalSteps,
      entryCount: run.entries?.length || 0,
      variables: jsonSafe(run.variables || run.context?.variables || {}),
      loopData: jsonSafe(run.loopData || run.context?.loopData || {}),
      loop: jsonSafe(run.loop || run.context?.loop || null),
      storage: jsonSafe(run.storage || run.context?.storage || {}),
      stepResults: jsonSafe(run.stepResults || run.context?.steps || {}),
      context: jsonSafe(run.context || null),
      entries: jsonSafe((run.entries || []).slice(-100))
    };
    this.db.prepare(`
      INSERT INTO runs(id, flow_id, flow_name, profile, batch_id, schedule_id, status,
        started_at, finished_at, error, total_steps, entry_count, document)
      VALUES(@id, @flow_id, @flow_name, @profile, @batch_id, @schedule_id, @status,
        @started_at, @finished_at, @error, @total_steps, @entry_count, @document)
      ON CONFLICT(id) DO UPDATE SET
        flow_id = excluded.flow_id, flow_name = excluded.flow_name, profile = excluded.profile,
        batch_id = excluded.batch_id, schedule_id = excluded.schedule_id, status = excluded.status,
        started_at = excluded.started_at, finished_at = excluded.finished_at, error = excluded.error,
        total_steps = excluded.total_steps, entry_count = excluded.entry_count, document = excluded.document
    `).run({
      id: compact.id,
      flow_id: compact.flowId || null,
      flow_name: compact.flowName || null,
      profile: compact.profile || null,
      batch_id: compact.batchId,
      schedule_id: compact.scheduleId,
      status: compact.status || null,
      started_at: compact.startedAt || null,
      finished_at: compact.finishedAt || null,
      error: compact.error || null,
      total_steps: compact.totalSteps ?? null,
      entry_count: compact.entryCount ?? null,
      document: JSON.stringify(compact)
    });
    this.db.prepare(`
      DELETE FROM runs WHERE id IN (
        SELECT id FROM runs ORDER BY started_at DESC LIMIT -1 OFFSET 500
      )
    `).run();
    return compact;
  }

  recoverInterrupted(now = new Date()) {
    const items = this.all();
    let recovered = 0;
    for (const run of items) {
      if (!["running", "paused"].includes(run.status)) continue;
      run.status = "error";
      run.finishedAt = run.finishedAt || now.toISOString();
      run.error = run.error || "AutoFlow đã dừng khi workflow đang chạy";
      this.upsert(run);
      recovered += 1;
    }
    return recovered;
  }

  clear() {
    this.db.prepare("DELETE FROM runs").run();
  }
}

class ScheduleStore {
  constructor(dbOrDir) {
    this.db = resolveDb(dbOrDir);
  }

  _rowToItem(row) {
    const item = {
      id: row.id,
      name: row.name,
      targetType: row.target_type === "crawler" ? "crawler" : "flow",
      flowId: row.flow_id || "",
      crawlerId: row.crawler_id || null,
      profiles: JSON.parse(row.profiles_json || "[]"),
      kind: row.kind,
      cron: row.cron || "",
      intervalMinutes: row.interval_minutes,
      enabled: row.enabled !== 0,
      catchUp: row.catch_up !== 0,
      closeProfileAfter: row.close_profile_after == null ? true : row.close_profile_after !== 0,
      retryCount: row.retry_count,
      retryBackoffSeconds: row.retry_backoff_seconds,
      lastRunAt: row.last_run_at,
      lastFinishedAt: row.last_finished_at,
      lastStatus: row.last_status,
      lastError: row.last_error,
      lastRunId: row.last_run_id,
      retryAttempt: row.retry_attempt,
      retryAt: row.retry_at,
      runHistory: JSON.parse(row.run_history_json || "[]"),
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
    item.nextRunAt = nextScheduleRun(item);
    return item;
  }

  all() {
    return this.db.prepare("SELECT * FROM schedules ORDER BY created_at ASC").all().map((r) => this._rowToItem(r));
  }

  get(id) {
    const row = this.db.prepare("SELECT * FROM schedules WHERE id = ?").get(id);
    return row ? this._rowToItem(row) : null;
  }

  _save(item) {
    this.db.prepare(`
      INSERT INTO schedules(
        id, name, target_type, flow_id, crawler_id, kind, cron, interval_minutes, enabled, catch_up, close_profile_after,
        retry_count, retry_backoff_seconds, last_run_at, last_finished_at, last_status,
        last_error, last_run_id, retry_attempt, retry_at, profiles_json, run_history_json,
        created_at, updated_at
      ) VALUES(
        @id, @name, @target_type, @flow_id, @crawler_id, @kind, @cron, @interval_minutes, @enabled, @catch_up, @close_profile_after,
        @retry_count, @retry_backoff_seconds, @last_run_at, @last_finished_at, @last_status,
        @last_error, @last_run_id, @retry_attempt, @retry_at, @profiles_json, @run_history_json,
        @created_at, @updated_at
      )
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name, target_type = excluded.target_type, flow_id = excluded.flow_id, crawler_id = excluded.crawler_id,
        kind = excluded.kind, cron = excluded.cron,
        interval_minutes = excluded.interval_minutes, enabled = excluded.enabled, catch_up = excluded.catch_up,
        close_profile_after = excluded.close_profile_after,
        retry_count = excluded.retry_count, retry_backoff_seconds = excluded.retry_backoff_seconds,
        last_run_at = excluded.last_run_at, last_finished_at = excluded.last_finished_at,
        last_status = excluded.last_status, last_error = excluded.last_error, last_run_id = excluded.last_run_id,
        retry_attempt = excluded.retry_attempt, retry_at = excluded.retry_at,
        profiles_json = excluded.profiles_json, run_history_json = excluded.run_history_json,
        created_at = excluded.created_at, updated_at = excluded.updated_at
    `).run({
      id: item.id,
      name: item.name,
      target_type: item.targetType === "crawler" ? "crawler" : "flow",
      flow_id: item.flowId || "",
      crawler_id: item.crawlerId || null,
      kind: item.kind,
      cron: item.cron || "",
      interval_minutes: item.intervalMinutes,
      enabled: item.enabled !== false ? 1 : 0,
      catch_up: item.catchUp !== false ? 1 : 0,
      close_profile_after: item.closeProfileAfter !== false ? 1 : 0,
      retry_count: item.retryCount,
      retry_backoff_seconds: item.retryBackoffSeconds,
      last_run_at: item.lastRunAt,
      last_finished_at: item.lastFinishedAt,
      last_status: item.lastStatus,
      last_error: item.lastError,
      last_run_id: item.lastRunId,
      retry_attempt: item.retryAttempt,
      retry_at: item.retryAt,
      profiles_json: JSON.stringify(item.profiles || []),
      run_history_json: JSON.stringify(item.runHistory || []),
      created_at: item.createdAt,
      updated_at: item.updatedAt
    });
    item.nextRunAt = nextScheduleRun(item);
    return item;
  }

  put(input, id) {
    const targetType = input?.targetType === "crawler" ? "crawler" : "flow";
    const flowId = String(input?.flowId || "").trim();
    const crawlerId = String(input?.crawlerId || "").trim() || null;
    if (targetType === "flow" && !flowId) throw new Error("flowId bắt buộc");
    if (targetType === "crawler" && !crawlerId) throw new Error("crawlerId bắt buộc");
    const profiles = Array.isArray(input?.profiles) ? input.profiles.map(String).filter(Boolean) : [];
    if (targetType === "flow" && !profiles.length) throw new Error("Cần ít nhất một profile");
    const kind = input.kind === "cron" ? "cron" : "interval";
    let cronExpr = "";
    if (kind === "cron") {
      cronExpr = String(input.cron || "0 * * * *").trim().slice(0, 80);
      const checked = validateCron(cronExpr);
      if (!checked.valid) throw new Error(`Biểu thức cron không hợp lệ: ${checked.error}`);
    }
    const existing = id ? this.get(id) : null;
    if (id && !existing) return null;
    const now = new Date().toISOString();
    const item = {
      id: id || (typeof input.id === "string" && input.id ? input.id : randomUUID()),
      name: String(input.name || "Lịch chạy").slice(0, 120),
      targetType,
      flowId: targetType === "flow" ? flowId : "",
      crawlerId: targetType === "crawler" ? crawlerId : null,
      profiles,
      kind,
      cron: cronExpr,
      intervalMinutes: kind === "interval" ? Math.max(1, Number(input.intervalMinutes) || 60) : null,
      enabled: input.enabled !== false,
      catchUp: input.catchUp === undefined ? (existing?.catchUp !== false) : input.catchUp !== false,
      closeProfileAfter: input.closeProfileAfter === undefined
        ? (existing ? existing.closeProfileAfter !== false : true)
        : input.closeProfileAfter !== false,
      retryCount: Math.min(10, Math.max(0, Number(input.retryCount ?? existing?.retryCount) || 0)),
      retryBackoffSeconds: Math.min(3600, Math.max(1, Number(input.retryBackoffSeconds ?? existing?.retryBackoffSeconds) || 30)),
      lastRunAt: input.lastRunAt ?? existing?.lastRunAt ?? null,
      lastFinishedAt: input.lastFinishedAt ?? existing?.lastFinishedAt ?? null,
      lastStatus: input.lastStatus ?? existing?.lastStatus ?? "never",
      lastError: input.lastError ?? existing?.lastError ?? null,
      lastRunId: input.lastRunId ?? existing?.lastRunId ?? null,
      retryAttempt: Math.max(0, Number(input.retryAttempt ?? existing?.retryAttempt) || 0),
      retryAt: input.retryAt ?? existing?.retryAt ?? null,
      runHistory: Array.isArray(input.runHistory)
        ? input.runHistory.slice(0, 100)
        : (Array.isArray(existing?.runHistory) ? existing.runHistory.slice(0, 100) : []),
      createdAt: existing?.createdAt || input.createdAt || now,
      updatedAt: now
    };
    return this._save(item);
  }

  delete(id) {
    return this.db.prepare("DELETE FROM schedules WHERE id = ?").run(id).changes > 0;
  }

  runtime(id, patch = {}) {
    const item = this.get(id);
    if (!item) return null;
    Object.assign(item, patch, { updatedAt: new Date().toISOString() });
    return this._save(item);
  }

  pushRunHistory(id, entry) {
    const item = this.get(id);
    if (!item || !entry?.id) return null;
    const history = Array.isArray(item.runHistory) ? [...item.runHistory] : [];
    const index = history.findIndex((row) => row.id === entry.id);
    if (index >= 0) history[index] = { ...history[index], ...entry };
    else history.unshift(entry);
    return this.runtime(id, { runHistory: history.slice(0, 100) });
  }
}

class ExtensionStore {
  constructor(dbOrDir) {
    this.db = resolveDb(dbOrDir);
  }

  _rowToItem(row) {
    return {
      id: row.id,
      name: row.name,
      path: row.path,
      notes: row.notes || "",
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  all() {
    return this.db.prepare("SELECT * FROM extensions ORDER BY created_at ASC").all().map((r) => this._rowToItem(r));
  }

  assignments() {
    const rows = this.db.prepare("SELECT profile, extension_ids_json FROM extension_assignments").all();
    const out = {};
    for (const row of rows) {
      try { out[row.profile] = JSON.parse(row.extension_ids_json || "[]"); } catch { out[row.profile] = []; }
    }
    return out;
  }

  put(input, id) {
    const filePath = String(input?.path || "").trim();
    if (!filePath) throw new Error("Đường dẫn extension bắt buộc");
    const existing = id ? this.db.prepare("SELECT * FROM extensions WHERE id = ?").get(id) : null;
    if (id && !existing) return null;
    const now = new Date().toISOString();
    const item = {
      id: id || (typeof input.id === "string" && input.id ? input.id : randomUUID()),
      name: String(input.name || path.basename(filePath)).slice(0, 120),
      path: filePath.slice(0, 1000),
      notes: String(input.notes || "").slice(0, 500),
      createdAt: existing?.created_at || input?.createdAt || now,
      updatedAt: now
    };
    this.db.prepare(`
      INSERT INTO extensions(id, name, path, notes, created_at, updated_at)
      VALUES(@id, @name, @path, @notes, @created_at, @updated_at)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name, path = excluded.path, notes = excluded.notes,
        created_at = excluded.created_at, updated_at = excluded.updated_at
    `).run({
      id: item.id,
      name: item.name,
      path: item.path,
      notes: item.notes,
      created_at: item.createdAt,
      updated_at: item.updatedAt
    });
    return item;
  }

  delete(id) {
    const result = this.db.prepare("DELETE FROM extensions WHERE id = ?").run(id);
    if (!result.changes) return false;
    const assignments = this.assignments();
    const upsert = this.db.prepare(`
      INSERT INTO extension_assignments(profile, extension_ids_json) VALUES(?, ?)
      ON CONFLICT(profile) DO UPDATE SET extension_ids_json = excluded.extension_ids_json
    `);
    for (const [profile, ids] of Object.entries(assignments)) {
      upsert.run(profile, JSON.stringify((ids || []).filter((extId) => extId !== id)));
    }
    return true;
  }

  assign(profile, extensionIds) {
    const name = String(profile || "").trim();
    if (!name) throw new Error("Profile bắt buộc");
    const valid = new Set(this.all().map((ext) => ext.id));
    const ids = [...new Set((extensionIds || []).filter((id) => valid.has(id)))];
    this.db.prepare(`
      INSERT INTO extension_assignments(profile, extension_ids_json) VALUES(?, ?)
      ON CONFLICT(profile) DO UPDATE SET extension_ids_json = excluded.extension_ids_json
    `).run(name, JSON.stringify(ids));
    return this.forProfile(name);
  }

  forProfile(profile) {
    const ids = this.assignments()[profile] || [];
    const byId = new Map(this.all().map((ext) => [ext.id, ext]));
    return {
      profile,
      extensions: ids.map((id) => byId.get(id)).filter(Boolean),
      loadExtensionArg: ids.map((id) => byId.get(id)?.path).filter(Boolean).join(",")
    };
  }
}

module.exports = {
  resolveDb,
  SettingsStore,
  ProxyStore,
  StorageStore,
  LogStore,
  ScheduleStore,
  ExtensionStore
};
