"use strict";

const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { openDatabase, defaultDataDir } = require("./db");
const {
  SOCIAL_TYPES,
  SOCIAL_TYPE_IDS,
  SOCIAL_STATUSES,
  normalizeType,
  normalizeAccount,
  normalizeCommon,
  normalizeSocialAccounts,
  migrateCommonFromAccounts,
  socialAccountsList,
  socialAccountsForContext,
  mergeAccountForContext,
  normalizeSocialEnabled,
  assertFlowSocialReady
} = require("./social-accounts");

function resolveDb(dbOrDir) {
  if (dbOrDir && typeof dbOrDir.prepare === "function") return dbOrDir;
  if (typeof dbOrDir === "string") {
    const looksLikeFile = /\.(json|sqlite|db)$/i.test(dbOrDir);
    const dir = looksLikeFile ? path.dirname(dbOrDir) : dbOrDir;
    return openDatabase(dir);
  }
  return openDatabase(defaultDataDir());
}

/** Local overlay: groups / resources / notes / social accounts (SQLite). */
class ProfileMetaStore {
  constructor(dbOrDir, { vault = null } = {}) {
    this.db = resolveDb(dbOrDir);
    this.vault = vault;
    this.data = this._load();
  }

  _load() {
    const row = this.db.prepare("SELECT value FROM developer_meta WHERE key = ?").get("document");
    if (row) {
      try {
        const parsed = JSON.parse(row.value);
        const doc = {
          profiles: parsed.profiles && typeof parsed.profiles === "object" ? parsed.profiles : {},
          groups: Array.isArray(parsed.groups) ? parsed.groups : [{ id: "default", name: "Default" }],
          defaultBrowserVersion: parsed.defaultBrowserVersion ?? "chrome"
        };
        return this.vault ? this.vault.decryptDeveloperMetaDoc(doc) : doc;
      } catch {}
    }
    return {
      profiles: {},
      groups: [{ id: "default", name: "Default" }],
      defaultBrowserVersion: "chrome"
    };
  }

  reload() {
    this.data = this._load();
    return this.data;
  }

  raw() { return this.data; }

  save() {
    const toStore = this.vault ? this.vault.encryptDeveloperMetaDoc(this.data) : this.data;
    this.db.prepare(`
      INSERT INTO developer_meta(key, value) VALUES(?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run("document", JSON.stringify(toStore));
  }

  getMeta(name) { return this.data.profiles[name] || {}; }

  setMeta(name, patch = {}) {
    const current = { ...(this.data.profiles[name] || {}) };
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) continue;
      if (value === null && (key === "groupId" || key === "note")) {
        delete current[key];
        continue;
      }
      current[key] = value;
    }
    this.data.profiles[name] = current;
    this.save();
    return current;
  }

  deleteMeta(name) {
    if (!(name in this.data.profiles)) return false;
    delete this.data.profiles[name];
    this.save();
    return true;
  }

  listGroups() { return Array.isArray(this.data.groups) ? this.data.groups : []; }

  putGroup(input, id) {
    const groups = this.listGroups();
    const gid = id || (typeof input.id === "string" && input.id ? input.id : randomUUID().slice(0, 8));
    const name = String(input.name || "").trim() || `Group ${gid}`;
    const existing = groups.findIndex((g) => String(g.id) === String(gid));
    const item = { id: gid, name };
    if (existing >= 0) groups[existing] = item;
    else groups.push(item);
    this.data.groups = groups;
    this.save();
    return item;
  }

  deleteGroup(id) {
    const before = this.listGroups().length;
    this.data.groups = this.listGroups().filter((g) => String(g.id) !== String(id));
    for (const [name, meta] of Object.entries(this.data.profiles)) {
      if (String(meta.groupId) === String(id)) {
        delete meta.groupId;
        this.data.profiles[name] = meta;
      }
    }
    this.save();
    return this.listGroups().length < before;
  }

  getDefaultBrowserVersion() { return this.data.defaultBrowserVersion ?? "chrome"; }

  setDefaultBrowserVersion(value) {
    this.data.defaultBrowserVersion = value == null || value === "" ? "chrome" : value;
    this.save();
    return this.data.defaultBrowserVersion;
  }

  getSocialBundle(name) {
    const meta = this.getMeta(name);
    return migrateCommonFromAccounts(meta.socialCommon || meta.common || null, meta.socialAccounts || meta.social || null);
  }

  getSocialCommon(name) { return this.getSocialBundle(name).common; }
  getSocialAccounts(name) { return this.getSocialBundle(name).accounts; }

  setSocialCommon(name, input) {
    const socialCommon = normalizeCommon(input);
    this.setMeta(name, { socialCommon });
    return socialCommon;
  }

  setSocialAccounts(name, input) {
    const socialAccounts = normalizeSocialAccounts(input);
    this.setMeta(name, { socialAccounts });
    return socialAccounts;
  }

  setSocialBundle(name, { common, accounts } = {}) {
    const patch = {};
    if (common !== undefined) patch.socialCommon = normalizeCommon(common);
    if (accounts !== undefined) patch.socialAccounts = normalizeSocialAccounts(accounts);
    this.setMeta(name, patch);
    return this.getSocialBundle(name);
  }

  patchSocialAccount(name, type, patch = {}) {
    const tid = normalizeType(type);
    if (!tid) throw Object.assign(new Error(`Loại tài khoản không hợp lệ: ${type}`), { status: 400 });
    const current = this.getSocialAccounts(name);
    current[tid] = normalizeAccount(tid, { ...current[tid], ...patch, type: tid });
    this.setMeta(name, { socialAccounts: current });
    return current[tid];
  }

  isSocialEnabled(name) { return normalizeSocialEnabled(this.getMeta(name).socialEnabled); }

  setSocialEnabled(name, value) {
    const socialEnabled = normalizeSocialEnabled(value);
    this.setMeta(name, { socialEnabled });
    return socialEnabled;
  }
}

function ok(data, extra = {}) { return { success: true, data, ...extra }; }
function fail(message, extra = {}) { return { success: false, message, ...extra }; }

function toPublicProfile(profile, meta = {}) {
  const running = Boolean(profile.is_running);
  const { common: socialCommon, accounts: socialAccounts } = migrateCommonFromAccounts(
    meta.socialCommon || meta.common || null,
    meta.socialAccounts || meta.social || null
  );
  return {
    id: profile.name,
    name: profile.name,
    proxy: profile.proxy || "",
    proxy_masked: profile.proxy_masked || "",
    status: running ? 2 : 1,
    is_running: running,
    os: profile.os_type || profile.os || "windows",
    os_type: profile.os_type || "windows",
    engine: "chrome",
    timezone: profile.timezone ?? null,
    locale: profile.locale ?? null,
    headless: Boolean(profile.headless),
    turnstile: Boolean(profile.turnstile),
    data_dir: profile.data_dir,
    groupId: meta.groupId ?? null,
    browserVersion: meta.browserVersion ?? "chrome",
    note: meta.note || "",
    resource: Array.isArray(meta.resources) ? meta.resources : [],
    socialEnabled: normalizeSocialEnabled(meta.socialEnabled),
    socialCommon,
    socialAccounts,
    social: socialAccountsList(socialAccounts),
    fingerprint: meta.fingerprint || null
  };
}

function listFromClient(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.profiles)) return payload.profiles;
  return [];
}

function resolveProfileName(idOrName, profiles) {
  const key = decodeURIComponent(String(idOrName || ""));
  if (!key) return null;
  const exact = profiles.find((p) => p.name === key);
  if (exact) return exact.name;
  const byId = profiles.find((p) => String(p.id) === key);
  if (byId) return byId.name;
  if (/^\d+$/.test(key)) {
    const idx = Number(key) - 1;
    if (idx >= 0 && idx < profiles.length) return profiles[idx].name;
  }
  return key;
}

function scriptSummary(flow) {
  return {
    id: flow.id,
    name: flow.name,
    description: flow.description || "",
    socialLabels: Array.isArray(flow.socialLabels) ? flow.socialLabels : [],
    stepCount: Array.isArray(flow.steps) ? flow.steps.length : 0,
    variables: flow.variables || {}
  };
}

async function runScript(runner, store, scriptId, body = {}, meta = null, { fallbackDefaultProfile = false, client = null } = {}) {
  const flow = store.get(scriptId);
  if (!flow) {
    throw Object.assign(new Error("Script not found"), { status: 404 });
  }
  const rawProfiles = body.profiles
    || (body.profileIds ? body.profileIds : null)
    || (body.profile_ids ? body.profile_ids : null)
    || (body.profile ? [body.profile] : null)
    || (Array.isArray(body.profileId) ? body.profileId : (body.profileId ? [body.profileId] : null))
    || (body.profile_id ? [body.profile_id] : null)
    || [];
  let list = Array.isArray(rawProfiles) ? rawProfiles.filter(Boolean).map(String) : [];
  if (!list.length && fallbackDefaultProfile) {
    if (client && typeof client.ensureDefaultProfile === "function") client.ensureDefaultProfile();
    list = ["default"];
  }
  if (!list.length) {
    throw Object.assign(new Error("Chọn profile trước khi chạy"), { status: 400 });
  }
  if (meta) assertFlowSocialReady(flow, list, meta);
  const variables = body.variables || body.params || body.parameters || {};
  const closeProfileAfter = body.closeProfileAfter === true || body.closeBrowser === true;
  if (list.length > 1) {
    return runner.startBatch(flow, list, { concurrency: body.concurrency, variables, closeProfileAfter });
  }
  return runner.start(flow, list[0], { variables, closeProfileAfter });
}

function stopScript(runner, scriptId, body = {}) {
  const profiles = body.profiles || body.profileIds || body.profile_ids
    || (body.profile ? [body.profile] : null)
    || (body.profileId ? [body.profileId] : null);
  const active = runner.list().filter((run) => run.flowId === scriptId && ["running", "paused"].includes(run.status));
  const targets = Array.isArray(profiles) && profiles.length
    ? active.filter((run) => profiles.map(String).includes(String(run.profile)))
    : active;
  for (const run of targets) runner.cancel(run.id);
  return {
    stopped: targets.map((run) => run.id),
    runningProfileIds: runner.list()
      .filter((run) => run.flowId === scriptId && ["running", "paused"].includes(run.status))
      .map((run) => run.profile)
  };
}

function scriptStatus(runner, scriptId, profileId) {
  let runs = runner.list().filter((run) => run.flowId === scriptId);
  if (profileId != null && profileId !== "") {
    runs = runs.filter((run) => String(run.profile) === String(profileId));
  }
  const running = runs.filter((run) => ["running", "paused"].includes(run.status));
  return {
    status: running.length ? "running" : (runs[0]?.status || "idle"),
    running: running.length > 0,
    is_running: running.length > 0,
    runningProfileIds: running.map((run) => run.profile),
    runs: runs.slice(0, 20)
  };
}

const OPENAPI_V2 = `openapi: 3.0.3
info:
  title: AutoFlow Local Developer API
  version: "3.0.0"
  description: |
    Local Developer API v2 + v3 Studio Endpoints for AutoFlow (Standalone Chrome Multi-Profile Engine).
    Profiles are identified by **name** (or 1-based index).
servers:
  - url: http://127.0.0.1:3750
tags:
  - name: Profiles
  - name: Scripts
  - name: Webhooks
  - name: Crawler
  - name: Security & Backup
  - name: Reference
paths:
  /api/v2/status:
    get: { tags: [Reference], summary: Service status, responses: { "200": { description: OK } } }
  /api/v2/profiles:
    get: { tags: [Profiles], summary: List profiles, responses: { "200": { description: OK } } }
    post: { tags: [Profiles], summary: Create profile, responses: { "201": { description: Created } } }
  /api/v2/profiles/{profileId}:
    get: { tags: [Profiles], summary: Get profile }
    patch: { tags: [Profiles], summary: Update profile }
    delete: { tags: [Profiles], summary: Delete profile }
  /api/v2/profiles/{profileId}/start:
    post: { tags: [Profiles], summary: Start Chrome browser for profile }
  /api/v2/profiles/{profileId}/stop:
    post: { tags: [Profiles], summary: Stop Chrome browser for profile }
  /api/v2/profiles/{profileId}/status:
    get: { tags: [Profiles], summary: Profile running status }
  /api/v2/profiles/{profileId}/fingerprint:
    post: { tags: [Profiles], summary: Regenerate device fingerprint }
  /api/profiles/{name}/rotate-proxy:
    post: { tags: [Profiles], summary: Hot-rotate proxy from healthy pool without closing Chrome }
  /api/proxies/check-all:
    post: { tags: [Profiles], summary: Health-check all proxies in pool and update circuit breaker }
  /api/v2/profiles/{profileId}/resources:
    put: { tags: [Profiles], summary: Replace profile resources }
    patch: { tags: [Profiles], summary: Merge profile resources }
  /api/v2/profiles/{profileId}/social-accounts:
    get: { tags: [Profiles], summary: List social accounts }
    put: { tags: [Profiles], summary: Replace all social accounts }
    patch: { tags: [Profiles], summary: Merge social accounts }
  /api/v2/profiles/{profileId}/social-accounts/{type}:
    get: { tags: [Profiles], summary: Get one social account }
    put: { tags: [Profiles], summary: Replace one social account }
    patch: { tags: [Profiles], summary: Patch one social account }
  /api/v2/scripts:
    get: { tags: [Scripts], summary: List workflows/scripts }
  /api/v2/scripts/{scriptId}/run:
    post: { tags: [Scripts], summary: Execute workflow on one or more profiles }
  /api/v2/scripts/{scriptId}/stop:
    post: { tags: [Scripts], summary: Stop running workflow }
  /api/v2/scripts/{scriptId}/status:
    get: { tags: [Scripts], summary: Check workflow execution status }
  /api/webhooks:
    get: { tags: [Webhooks], summary: List inbound Webhook Triggers }
    post: { tags: [Webhooks], summary: Create inbound Webhook Trigger }
  /api/hooks/{slug}:
    post: { tags: [Webhooks], summary: Trigger workflow or crawler via HMAC-SHA256 / Secret }
  /api/crawlers:
    get: { tags: [Crawler], summary: List visual crawlers }
    post: { tags: [Crawler], summary: Save visual crawler (DOM + XHR API capture + deduplication) }
  /api/crawlers/{id}/seen:
    delete: { tags: [Crawler], summary: Reset deduplication memory for a crawler }
  /api/cron/validate:
    post: { tags: [Reference], summary: Validate 5-field cron expression and compute nextRunAt }
  /api/security/vault-status:
    get: { tags: [Security & Backup], summary: Inspect AES-256-GCM Credential Vault status }
  /api/security/encrypt-existing:
    post: { tags: [Security & Backup], summary: Encrypt any legacy plaintext credentials in SQLite }
  /api/backup/export:
    get: { tags: [Security & Backup], summary: Export full workspace snapshot as .zip }
  /api/backup/restore:
    post: { tags: [Security & Backup], summary: Restore workspace snapshot from .zip live }
  /api/v2/groups:
    get: { tags: [Reference], summary: List profile groups }
    post: { tags: [Reference], summary: Create profile group }
  /api/v2/social-account-types:
    get: { tags: [Reference], summary: List social platform types and flow variables }
  /api/v2/browser-versions:
    get: { tags: [Reference], summary: Available browser engines }
`;

const OPENAPI_V1 = `openapi: 3.0.3
info:
  title: AutoFlow Legacy API v1
  version: "1.0.0"
servers:
  - url: http://127.0.0.1:3750
paths:
  /api/status:
    get: { summary: Legacy app status }
  /api/browser/launch:
    post: { summary: Launch default Chrome profile }
  /api/browser/close:
    post: { summary: Close default Chrome profile }
  /api/flow/run:
    post: { summary: Run stored workflow by flowId or flowName }
  /api/scripts/execute/{flowId}:
    post: { summary: Trigger workflow webhook by flowId }
  /api/profiles/start/{id}:
    post: { summary: Start profile by id or name }
  /api/profiles/close/{id}:
    post: { summary: Stop profile by id or name }
`;

function docsHtml(origin = "http://127.0.0.1:3750") {
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>AutoFlow API Docs</title>
  <style>
    :root { --bg:#0d121a; --card:#141c28; --border:#273447; --text:#e6edf7; --muted:#8fa0b5; --accent:#7be495; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:Inter,-apple-system,BlinkMacSystemFont,sans-serif; background:var(--bg); color:var(--text); font-size:14px; }
    main { max-width:960px; margin:0 auto; padding:28px 24px 48px; }
    h1 { margin:0 0 6px; font-size:24px; }
    h2 { margin:24px 0 10px; font-size:15px; color:var(--accent); text-transform:uppercase; letter-spacing:1px; }
    p { color:var(--muted); margin:0 0 16px; }
    section { background:var(--card); border:1px solid var(--border); border-radius:12px; padding:16px 20px; margin-bottom:16px; }
    table { width:100%; border-collapse:collapse; font-size:13px; }
    th, td { text-align:left; padding:8px 10px; border-bottom:1px solid var(--border); }
    th { color:var(--muted); font-size:11px; text-transform:uppercase; }
    code { font-family:ui-monospace,Menlo,monospace; font-size:12px; color:#b8f09c; }
    .method { font-weight:700; width:90px; }
    .GET { color:#6dd3ff; } .POST { color:#9ef07a; } .PATCH, .PUT { color:#f5c969; } .DELETE { color:#ff8d8d; }
    a { color:var(--accent); }
  </style>
</head>
<body>
  <main>
    <h1>AutoFlow Local Developer API</h1>
    <p>Base URL: <code>${origin}</code> · OpenAPI YAML: <a href="/api-docs/v2.yaml">v2.yaml</a> · <a href="/api-docs/v1.yaml">v1.yaml</a></p>
    <section>
      <h2>Profiles</h2>
      <table>
        <thead><tr><th>Method</th><th>Path</th><th>Mô tả</th></tr></thead>
        <tbody>
          <tr><td class="method GET">GET</td><td><code>/api/v2/profiles</code></td><td>Danh sách profile (search, groupId, page, perPage)</td></tr>
          <tr><td class="method POST">POST</td><td><code>/api/v2/profiles</code></td><td>Tạo profile mới (proxy, os_type, timezone, locale, headless, turnstile)</td></tr>
          <tr><td class="method GET">GET</td><td><code>/api/v2/profiles/{id}</code></td><td>Chi tiết profile + fingerprint</td></tr>
          <tr><td class="method PATCH">PATCH</td><td><code>/api/v2/profiles/{id}</code></td><td>Cập nhật profile / proxy / group / social</td></tr>
          <tr><td class="method DELETE">DELETE</td><td><code>/api/v2/profiles/{id}</code></td><td>Xóa profile</td></tr>
          <tr><td class="method POST">POST</td><td><code>/api/v2/profiles/{id}/start</code></td><td>Mở Chrome cho profile</td></tr>
          <tr><td class="method POST">POST</td><td><code>/api/v2/profiles/{id}/stop</code></td><td>Dừng Chrome cho profile</td></tr>
          <tr><td class="method GET">GET</td><td><code>/api/v2/profiles/{id}/status</code></td><td>Trạng thái đang chạy</td></tr>
          <tr><td class="method POST">POST</td><td><code>/api/v2/profiles/{id}/fingerprint</code></td><td>Tạo mới fingerprint</td></tr>
          <tr><td class="method GET">GET/PUT/PATCH</td><td><code>/api/v2/profiles/{id}/social-accounts</code></td><td>Quản lý tài khoản Social của profile</td></tr>
        </tbody>
      </table>
    </section>
    <section>
      <h2>Workflows / Scripts</h2>
      <table>
        <thead><tr><th>Method</th><th>Path</th><th>Mô tả</th></tr></thead>
        <tbody>
          <tr><td class="method GET">GET</td><td><code>/api/v2/scripts</code></td><td>Danh sách workflow</td></tr>
          <tr><td class="method POST">POST</td><td><code>/api/v2/scripts/{id}/run</code></td><td>Chạy workflow (single hoặc batch profiles)</td></tr>
          <tr><td class="method POST">POST</td><td><code>/api/v2/scripts/{id}/stop</code></td><td>Dừng workflow</td></tr>
          <tr><td class="method GET">GET</td><td><code>/api/v2/scripts/{id}/status</code></td><td>Trạng thái chạy workflow</td></tr>
        </tbody>
      </table>
    </section>
    <section>
      <h2>Legacy AutoFlow v1 &amp; Reference</h2>
      <table>
        <thead><tr><th>Method</th><th>Path</th><th>Mô tả</th></tr></thead>
        <tbody>
          <tr><td class="method GET">GET</td><td><code>/api/v2/status</code></td><td>Trạng thái hệ thống</td></tr>
          <tr><td class="method GET">GET</td><td><code>/api/v2/groups</code></td><td>Danh sách nhóm profile</td></tr>
          <tr><td class="method GET">GET</td><td><code>/api/v2/browser-versions</code></td><td>Thông tin Chrome engine</td></tr>
          <tr><td class="method GET">GET</td><td><code>/api/v2/social-account-types</code></td><td>Loại tài khoản social &amp; cú pháp biến</td></tr>
          <tr><td class="method POST">POST</td><td><code>/api/scripts/execute/{flowId}</code></td><td>Webhook chạy flow v1 (hỗ trợ parameters, closeBrowser, profileId)</td></tr>
          <tr><td class="method POST">POST</td><td><code>/api/flow/run</code></td><td>Chạy workflow theo flowId hoặc flowName</td></tr>
          <tr><td class="method POST">POST</td><td><code>/api/browser/*</code></td><td>Điều khiển trực tiếp Chrome profile mặc định (launch/navigate/click/type/elements/screenshot)</td></tr>
        </tbody>
      </table>
    </section>
  </main>
</body>
</html>`;
}

function createDeveloperApi({ client, store, runner, dataDir, db, vault = null }) {
  const meta = new ProfileMetaStore(db || dataDir || defaultDataDir(), { vault });

  async function loadProfiles() {
    return listFromClient(await client.profiles());
  }

  async function getResolved(idOrName) {
    const profiles = await loadProfiles();
    const name = resolveProfileName(idOrName, profiles);
    if (!name) return null;
    try {
      const profile = await client.getProfile(name);
      return { name, profile, profiles };
    } catch (error) {
      if (error.status === 404) return null;
      const found = profiles.find((p) => p.name === name);
      return found ? { name, profile: found, profiles } : null;
    }
  }

  async function handle(req, res, ctx) {
    const { pathname: rawPath, method, url, readJson, json } = ctx;
    const pathname = (rawPath || "").replace(/\/$/, "") || "/";

    if ((pathname === "/api-docs" || pathname === "/docs") && method === "GET") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Frame-Options": "SAMEORIGIN" });
      res.end(docsHtml(url.origin));
      return true;
    }
    if (pathname === "/api-docs/v2.yaml" && method === "GET") {
      res.writeHead(200, { "Content-Type": "text/yaml; charset=utf-8", "Cache-Control": "no-store" });
      res.end(OPENAPI_V2);
      return true;
    }
    if (pathname === "/api-docs/v1.yaml" && method === "GET") {
      res.writeHead(200, { "Content-Type": "text/yaml; charset=utf-8", "Cache-Control": "no-store" });
      res.end(OPENAPI_V1);
      return true;
    }
    if ((pathname === "/api-docs/v2.json" || pathname === "/api-docs/v1.json") && method === "GET") {
      json(res, 200, {
        openapi: "3.0.3",
        info: { title: "AutoFlow Local Developer API", version: pathname.includes("v1") ? "1.0.0" : "3.0.0" },
        servers: [{ url: url.origin }],
        externalDocs: { url: pathname.replace(/\.json$/, ".yaml") }
      });
      return true;
    }

    const claimed = pathname.startsWith("/api/v2/")
      || pathname === "/api-docs"
      || pathname === "/docs"
      || pathname.startsWith("/api-docs/")
      || pathname === "/api/scripts"
      || pathname === "/api/groups"
      || pathname === "/api/browser_versions"
      || pathname === "/api/locations"
      || pathname === "/api/profiles/create"
      || pathname === "/api/profiles/changeFingerprint"
      || /^\/api\/profile\//.test(pathname)
      || /^\/api\/profiles\/(start|close|delete|check-status|update|resource)\//.test(pathname)
      || /^\/api\/scripts\/(execute|check-status|kill-execute)\//.test(pathname);

    if (!claimed) return false;
    if (method === "OPTIONS") { json(res, 200, {}); return true; }

    if (pathname === "/api/v2/status" && method === "GET") {
      json(res, 200, {
        success: true,
        status: "running",
        service: "autoflow",
        engine: "local-chrome",
        runs: runner.list().filter((r) => ["running", "paused"].includes(r.status)).length
      });
      return true;
    }

    if ((pathname === "/api/v2/groups" || pathname === "/api/groups") && method === "GET") {
      json(res, 200, ok(meta.listGroups()));
      return true;
    }
    if (pathname === "/api/v2/groups" && method === "POST") {
      json(res, 201, ok(meta.putGroup(await readJson(req))));
      return true;
    }
    const groupMatch = pathname.match(/^\/api\/v2\/groups\/([^/]+)$/);
    if (groupMatch) {
      const gid = decodeURIComponent(groupMatch[1]);
      if (method === "PUT" || method === "PATCH") { json(res, 200, ok(meta.putGroup(await readJson(req), gid))); return true; }
      if (method === "DELETE") {
        const deleted = meta.deleteGroup(gid);
        json(res, deleted ? 200 : 404, deleted ? ok(true) : fail("Group not found"));
        return true;
      }
    }

    if (pathname === "/api/v2/social-account-types" && method === "GET") {
      json(res, 200, ok({
        types: SOCIAL_TYPES,
        statuses: SOCIAL_STATUSES,
        commonFields: ["email", "full_name", "password", "birthday", "note"],
        accountFields: ["status", "username", "password", "detail", "note"],
        flowVariables: [
          { scope: "common", examples: ["{{common.email}}", "{{common.full_name}}", "{{common.password}}", "{{common.birthday}}"] },
          ...SOCIAL_TYPE_IDS.map((id) => ({
            type: id,
            examples: [`{{social.${id}.status}}`, `{{social.${id}.username}}`, `{{social.${id}.password}}`, `{{social.${id}.email}}`, `{{social.${id}.full_name}}`, `{{social.${id}.detail}}`]
          }))
        ]
      }));
      return true;
    }

    if ((pathname === "/api/v2/browser-versions" || pathname === "/api/browser_versions") && method === "GET") {
      json(res, 200, ok([
        { id: "chrome", version: "chrome", name: "Local Chrome (puppeteer-real-browser + anti-detect)" }
      ]));
      return true;
    }
    if ((pathname === "/api/v2/locations" || pathname === "/api/locations") && method === "GET") {
      json(res, 200, ok([{ id: "local", name: "Local" }, { id: "global", name: "Global" }]));
      return true;
    }
    if (pathname === "/api/v2/settings/browser-version" && method === "GET") {
      json(res, 200, { browserVersion: meta.getDefaultBrowserVersion() });
      return true;
    }
    if (pathname === "/api/v2/settings/browser-version" && method === "PUT") {
      const body = await readJson(req);
      json(res, 200, { browserVersion: meta.setDefaultBrowserVersion(body.browserVersion ?? body.version ?? "chrome") });
      return true;
    }

    if ((pathname === "/api/v2/scripts" || pathname === "/api/scripts") && method === "GET") {
      const data = store.all().map(scriptSummary);
      json(res, 200, { success: true, data, scripts: data });
      return true;
    }
    const v2Script = pathname.match(/^\/api\/v2\/scripts\/([a-zA-Z0-9_-]+)\/(run|stop|status)$/);
    if (v2Script) {
      const [, scriptId, action] = v2Script;
      if (!store.get(scriptId)) { json(res, 404, fail("Script not found")); return true; }
      if (action === "run" && method === "POST") {
        const result = await runScript(runner, store, scriptId, await readJson(req), meta, { client });
        json(res, 202, { success: true, ...result });
        return true;
      }
      if (action === "stop" && method === "POST") {
        json(res, 200, { success: true, ...stopScript(runner, scriptId, await readJson(req)) });
        return true;
      }
      if (action === "status" && method === "GET") {
        json(res, 200, { success: true, ...scriptStatus(runner, scriptId, url.searchParams.get("profileId")) });
        return true;
      }
    }
    const v1Script = pathname.match(/^\/api\/scripts\/(execute|check-status|kill-execute)\/([a-zA-Z0-9_-]+)$/);
    if (v1Script) {
      const [, action, scriptId] = v1Script;
      if (!store.get(scriptId)) {
        json(res, 404, fail("Script not found"));
        return true;
      }
      if (action === "execute" && method === "POST") {
        const result = await runScript(runner, store, scriptId, await readJson(req), meta, { fallbackDefaultProfile: true, client });
        json(res, 200, { ok: true, success: true, message: "Flow đã khởi chạy", flowId: scriptId, ...result });
        return true;
      }
      if (action === "kill-execute" && method === "POST") {
        json(res, 200, { success: true, ...stopScript(runner, scriptId, await readJson(req)) });
        return true;
      }
      if (action === "check-status" && method === "POST") {
        const body = await readJson(req);
        const state = scriptStatus(runner, scriptId, body.profileId ?? body.profile_id);
        json(res, 200, { is_running: state.running, runningProfileIds: state.runningProfileIds, success: true, ...state });
        return true;
      }
    }

    if ((pathname === "/api/v2/profiles" || pathname === "/api/profiles/create") && method === "POST") {
      const body = await readJson(req);
      const input = body.profile || body;
      const created = await client.createProfile({
        name: input.name,
        proxy: input.proxy,
        os_type: input.os_type || input.os,
        timezone: input.timezone,
        locale: input.locale,
        headless: input.headless,
        turnstile: input.turnstile,
        restore_tabs: input.restore_tabs,
        executable_path: input.executable_path || input.executablePath,
        args: input.args
      });
      const name = created.name || input.name;
      const createMeta = {
        groupId: input.groupId ?? input.group_id ?? null,
        browserVersion: input.browserVersion ?? input.browser_version ?? "chrome",
        note: input.note || "",
        resources: input.resource || input.resources || [],
        fingerprint: input.fingerprint || null,
        socialEnabled: normalizeSocialEnabled(input.socialEnabled !== undefined ? input.socialEnabled : input.social_enabled)
      };
      if (input.socialAccounts != null || input.social != null) {
        createMeta.socialAccounts = normalizeSocialAccounts(input.socialAccounts || input.social);
      }
      meta.setMeta(name, createMeta);
      json(res, 201, ok(toPublicProfile(created, meta.getMeta(name))));
      return true;
    }

    if (pathname === "/api/v2/profiles" && method === "GET") {
      let profiles = await loadProfiles();
      const search = (url.searchParams.get("search") || "").trim().toLowerCase();
      const groupId = url.searchParams.get("groupId");
      if (search) profiles = profiles.filter((p) => String(p.name).toLowerCase().includes(search));
      if (groupId === "none") profiles = profiles.filter((p) => !meta.getMeta(p.name).groupId);
      else if (groupId) profiles = profiles.filter((p) => String(meta.getMeta(p.name).groupId) === String(groupId));
      const page = Math.max(1, Number(url.searchParams.get("page") || 1));
      const perPage = Math.min(1000, Math.max(1, Number(url.searchParams.get("perPage") || 50)));
      const total = profiles.length;
      const slice = profiles.slice((page - 1) * perPage, page * perPage).map((p) => toPublicProfile(p, meta.getMeta(p.name)));
      json(res, 200, { success: true, data: slice, page, perPage, total });
      return true;
    }

    if (pathname === "/api/profiles/changeFingerprint" && (method === "GET" || method === "POST")) {
      const ids = String(url.searchParams.get("ids") || url.searchParams.get("profileIds") || "").split(",").map((s) => s.trim()).filter(Boolean);
      const body = method === "POST" ? await readJson(req) : {};
      const targets = ids.length ? ids : [].concat(body.ids || body.profileIds || []).map(String);
      const profiles = await loadProfiles();
      const data = [];
      for (const id of targets) {
        const name = resolveProfileName(id, profiles);
        try {
          await client.regenerateFingerprint(name);
          const fp = await client.fingerprint(name);
          meta.setMeta(name, { fingerprint: fp });
          data.push({ id: name, fingerprint: fp });
        } catch (error) {
          data.push({ id: name, error: error.message });
        }
      }
      json(res, 200, ok(data));
      return true;
    }

    const v2Social = pathname.match(/^\/api\/v2\/profiles\/([^/]+)\/social-accounts(?:\/([^/]+))?$/);
    if (v2Social) {
      const resolved = await getResolved(decodeURIComponent(v2Social[1]));
      if (!resolved) { json(res, 404, fail("Profile not found")); return true; }
      const { name } = resolved;
      if (!meta.isSocialEnabled(name)) { json(res, 403, fail("Profile không bật Social")); return true; }
      const typePart = v2Social[2] ? decodeURIComponent(v2Social[2]) : null;
      if (!typePart) {
        if (method === "GET") {
          const { common, accounts } = meta.getSocialBundle(name);
          json(res, 200, ok({ profile: name, common, accounts, list: socialAccountsList(accounts), merged: socialAccountsForContext(common, accounts) }));
          return true;
        }
        if (method === "PUT") {
          const body = await readJson(req);
          const { common, accounts } = meta.setSocialBundle(name, {
            common: body.common !== undefined ? body.common : body.socialCommon,
            accounts: body.accounts || body.socialAccounts || body.social || (body.common || body.socialCommon ? undefined : body)
          });
          json(res, 200, ok({ profile: name, common, accounts, list: socialAccountsList(accounts) }));
          return true;
        }
        if (method === "PATCH") {
          const body = await readJson(req);
          const current = meta.getSocialBundle(name);
          let nextCommon = current.common;
          if (body.common !== undefined || body.socialCommon !== undefined) {
            nextCommon = normalizeCommon({ ...current.common, ...(body.common || body.socialCommon || {}) });
          }
          let nextAccounts = current.accounts;
          const incoming = body.accounts || body.socialAccounts || body.social;
          if (incoming !== undefined) {
            const provided = new Set();
            if (Array.isArray(incoming)) incoming.forEach((item) => { const tid = normalizeType(item?.type || item?.platform); if (tid) provided.add(tid); });
            else if (incoming && typeof incoming === "object") Object.keys(incoming).forEach((k) => { const tid = normalizeType(k); if (tid) provided.add(tid); });
            const patchMap = normalizeSocialAccounts(incoming);
            nextAccounts = { ...current.accounts };
            for (const tid of provided) nextAccounts[tid] = normalizeAccount(tid, { ...current.accounts[tid], ...patchMap[tid] });
          }
          const saved = meta.setSocialBundle(name, { common: nextCommon, accounts: nextAccounts });
          json(res, 200, ok({ profile: name, common: saved.common, accounts: saved.accounts, list: socialAccountsList(saved.accounts) }));
          return true;
        }
      } else if (typePart === "common") {
        if (method === "GET") { json(res, 200, ok(meta.getSocialCommon(name))); return true; }
        if (method === "PUT" || method === "PATCH") {
          const body = await readJson(req);
          json(res, 200, ok(method === "PUT" ? meta.setSocialCommon(name, normalizeCommon(body)) : meta.setSocialCommon(name, { ...meta.getSocialCommon(name), ...body })));
          return true;
        }
      } else {
        const tid = normalizeType(typePart);
        if (!tid) { json(res, 400, fail(`Loại tài khoản không hợp lệ: ${typePart}`)); return true; }
        if (method === "GET") {
          const { common, accounts } = meta.getSocialBundle(name);
          json(res, 200, ok({ account: accounts[tid], common, merged: mergeAccountForContext(common, accounts[tid]) }));
          return true;
        }
        if (method === "PUT") { json(res, 200, ok(meta.patchSocialAccount(name, tid, normalizeAccount(tid, { ...(await readJson(req)), type: tid })))); return true; }
        if (method === "PATCH") { json(res, 200, ok(meta.patchSocialAccount(name, tid, await readJson(req)))); return true; }
      }
    }

    const v2Profile = pathname.match(/^\/api\/v2\/profiles\/([^/]+)(?:\/(start|stop|status|resources|fingerprint))?$/);
    if (v2Profile) {
      const idPart = decodeURIComponent(v2Profile[1]);
      const action = v2Profile[2];
      const resolved = await getResolved(idPart);
      if (!resolved) { json(res, 404, fail("Profile not found")); return true; }
      const { name, profile } = resolved;
      const profileMeta = meta.getMeta(name);

      if (!action && method === "GET") {
        let fingerprint = profileMeta.fingerprint || null;
        try { fingerprint = await client.fingerprint(name); } catch {}
        json(res, 200, ok({ ...toPublicProfile(profile, profileMeta), fingerprint }));
        return true;
      }
      if (!action && method === "PATCH") {
        const body = await readJson(req);
        const patch = {};
        if (body.name !== undefined) patch.name = body.name;
        if (body.proxy !== undefined) patch.proxy = body.proxy;
        if (body.os_type !== undefined || body.os !== undefined) patch.os_type = body.os_type || body.os;
        if (body.timezone !== undefined) patch.timezone = body.timezone;
        if (body.locale !== undefined) patch.locale = body.locale;
        if (body.headless !== undefined) patch.headless = body.headless;
        if (body.turnstile !== undefined) patch.turnstile = body.turnstile;
        const updated = Object.keys(patch).length ? await client.updateProfile(name, patch) : profile;
        const newName = updated.name || name;
        if (newName !== name) { meta.setMeta(newName, { ...profileMeta }); meta.deleteMeta(name); }
        const metaPatch = {
          groupId: body.groupId !== undefined ? body.groupId : undefined,
          note: body.note !== undefined ? body.note : undefined,
          browserVersion: body.browserVersion !== undefined ? body.browserVersion : undefined,
          fingerprint: body.fingerprint !== undefined ? body.fingerprint : undefined,
          resources: (body.resource !== undefined || body.resources !== undefined) ? (body.resource || body.resources) : undefined
        };
        if (body.socialEnabled !== undefined || body.social_enabled !== undefined) {
          metaPatch.socialEnabled = normalizeSocialEnabled(body.socialEnabled !== undefined ? body.socialEnabled : body.social_enabled);
        }
        if (body.socialAccounts !== undefined || body.social !== undefined) {
          metaPatch.socialAccounts = normalizeSocialAccounts(body.socialAccounts || body.social);
        }
        meta.setMeta(newName, metaPatch);
        json(res, 200, ok(toPublicProfile(updated, meta.getMeta(newName))));
        return true;
      }
      if (!action && method === "DELETE") {
        if (profile.is_running) { try { await client.stop(name); } catch {} }
        await client.deleteProfile(name);
        meta.deleteMeta(name);
        json(res, 200, { success: true, deletedIds: [name] });
        return true;
      }
      if (action === "start" && method === "POST") {
        let alreadyRunning = false;
        try { alreadyRunning = Boolean((await client.status(name))?.is_running); } catch {}
        const result = alreadyRunning ? { alreadyRunning: true } : await client.launch(name);
        const st = await client.status(name).catch(() => ({ is_running: true }));
        json(res, 200, { success: true, alreadyRunning, data: { id: name, name, running: Boolean(st.is_running), ...result } });
        return true;
      }
      if (action === "stop" && method === "POST") {
        const result = await client.stop(name);
        json(res, 200, { success: true, data: { id: name, name, ...result } });
        return true;
      }
      if (action === "status" && method === "GET") {
        let running = Boolean(profile.is_running);
        try { running = Boolean((await client.status(name)).is_running); } catch {}
        json(res, 200, ok({ id: name, name, running, status: running ? 2 : 1 }));
        return true;
      }
      if (action === "resources" && (method === "PUT" || method === "PATCH")) {
        const body = await readJson(req);
        const incoming = Array.isArray(body) ? body : (body.resources ?? body.resource ?? []);
        let resources = Array.isArray(incoming) ? incoming : [];
        if (method === "PATCH") {
          const current = Array.isArray(profileMeta.resources) ? profileMeta.resources : [];
          const byPlatform = new Map(current.map((r) => [String(r.platform || r.id || JSON.stringify(r)), r]));
          for (const item of resources) byPlatform.set(String(item.platform || item.id || JSON.stringify(item)), item);
          resources = [...byPlatform.values()];
        }
        meta.setMeta(name, { resources });
        json(res, 200, ok(toPublicProfile(profile, meta.getMeta(name))));
        return true;
      }
      if (action === "fingerprint" && method === "POST") {
        await client.regenerateFingerprint(name);
        const fingerprint = await client.fingerprint(name);
        meta.setMeta(name, { fingerprint });
        json(res, 200, ok({ id: name, name, fingerprint }));
        return true;
      }
    }

    const v1Get = pathname.match(/^\/api\/profile\/([^/]+)$/);
    if (v1Get && method === "GET") {
      const resolved = await getResolved(decodeURIComponent(v1Get[1]));
      if (!resolved) { json(res, 404, fail("Profile not found")); return true; }
      json(res, 200, ok(toPublicProfile(resolved.profile, meta.getMeta(resolved.name))));
      return true;
    }
    const v1Action = pathname.match(/^\/api\/profiles\/(start|close|delete|check-status|update|resource)\/([^/]+)$/);
    if (v1Action) {
      const action = v1Action[1];
      const resolved = await getResolved(decodeURIComponent(v1Action[2]));
      if (!resolved && action !== "delete") { json(res, 404, fail("Profile not found")); return true; }
      const name = resolved?.name || decodeURIComponent(v1Action[2]);
      if (action === "start" && (method === "GET" || method === "POST")) {
        json(res, 200, { success: true, data: { id: name, ...(await client.launch(name)) } });
        return true;
      }
      if (action === "close" && (method === "GET" || method === "POST")) {
        json(res, 200, { success: true, data: { id: name, ...(await client.stop(name)) } });
        return true;
      }
      if (action === "delete" && ["GET", "DELETE", "POST"].includes(method)) {
        try { await client.stop(name); } catch {}
        await client.deleteProfile(name);
        meta.deleteMeta(name);
        json(res, 200, { success: true, deletedIds: [name] });
        return true;
      }
      if (action === "check-status" && (method === "POST" || method === "GET")) {
        let running = Boolean(resolved.profile.is_running);
        try { running = Boolean((await client.status(name)).is_running); } catch {}
        json(res, 200, ok({ status: running ? 2 : 1, running }));
        return true;
      }
      if (action === "update" && (method === "POST" || method === "PATCH")) {
        const body = await readJson(req);
        const updated = await client.updateProfile(name, {
          name: body.name, proxy: body.proxy, os_type: body.os_type || body.os, timezone: body.timezone, locale: body.locale
        });
        meta.setMeta(updated.name || name, { groupId: body.groupId, note: body.note, browserVersion: body.browserVersion, resources: body.resource || body.resources });
        json(res, 200, ok(toPublicProfile(updated, meta.getMeta(updated.name || name))));
        return true;
      }
      if (action === "resource" && method === "POST") {
        const body = await readJson(req);
        const resources = Array.isArray(body) ? body : (body.resources ?? body.resource ?? []);
        meta.setMeta(name, { resources });
        json(res, 200, ok(toPublicProfile(resolved.profile, meta.getMeta(name))));
        return true;
      }
    }

    json(res, 404, fail("Route not found"));
    return true;
  }

  return { handle, meta, docsHtml, OPENAPI_V2, OPENAPI_V1 };
}

module.exports = {
  createDeveloperApi,
  ProfileMetaStore,
  toPublicProfile,
  resolveProfileName,
  docsHtml,
  OPENAPI_V2,
  OPENAPI_V1,
  SOCIAL_TYPES,
  SOCIAL_STATUSES
};
