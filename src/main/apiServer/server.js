"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { appVersion } = require("../defineLocation");
const browserAdapter = require("../browser");
const { openDatabase, defaultDataDir } = require("../../core/db");
const {
  SettingsStore, ProxyStore, StorageStore, LogStore, ScheduleStore, ExtensionStore
} = require("../../core/app-data");
const { FlowStore } = require("../../core/store");
const { exportFlowPackage, parseFlowImport, uniqueFlowName } = require("../../core/flow");
const { FlowRunner } = require("../../core/runner");
const { Scheduler } = require("../../core/scheduler");
const { listUnderRoot } = require("../../core/data-actions");
const {
  parseSnapshotCandidates, suggestSteps,
  recorderInstallScript, recorderDrainScript, recordedEventsToSteps
} = require("../../core/recording");
const { createDeveloperApi } = require("../../core/developer-api");
const {
  SOCIAL_TYPES,
  SOCIAL_STATUSES,
  normalizeType,
  normalizeAccount,
  normalizeCommon,
  normalizeSocialAccounts,
  normalizeSocialEnabled,
  socialAccountsForContext,
  mergeAccountForContext,
  assertFlowSocialReady
} = require("../../core/social-accounts");
const { LocalBrowserEngine } = require("../../engine/local-browser-engine");
const { ProxyManager } = require("../../engine/proxy-manager");
const { CrawlerStore, CrawlerEngine, exportCrawlerItems } = require("../../core/crawler");
const { Notifier } = require("../../core/notifier");
const { buildAnalyticsSummary } = require("../../core/analytics");
const { startPicker, pollPicker, stopPicker } = require("../../core/picker");
const { listTemplates, getTemplate } = require("../../core/templates");
const { CryptoVault } = require("../../core/crypto-vault");
const { WebhookStore, executeWebhookTrigger } = require("../../core/webhooks");
const { exportWorkspaceBackup, restoreWorkspaceBackup } = require("../../core/backup");
const { validateCron } = require("../../core/cron");

const projectRoot = path.resolve(__dirname, "../../..");
const publicDir = path.join(projectRoot, "public");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8"
};

function json(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization"
  });
  res.end(body);
}

function sendFile(res, file, method = "GET") {
  const bytes = fs.readFileSync(file);
  res.writeHead(200, {
    "Content-Type": MIME[path.extname(file)] || "application/octet-stream",
    "Content-Length": bytes.length,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(method === "HEAD" ? undefined : bytes);
}

async function readRawBuffer(req, limitBytes = 60_000_000) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > limitBytes) throw Object.assign(new Error("Dữ liệu quá lớn"), { status: 413 });
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

async function readJson(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 10_000_000) throw Object.assign(new Error("Dữ liệu quá lớn"), { status: 413 });
  }
  try { return JSON.parse(raw || "{}"); } catch {
    throw Object.assign(new Error("JSON không hợp lệ"), { status: 400 });
  }
}

function createAppContext(options = {}) {
  const dataDir = options.dataDir || defaultDataDir();
  const db = options.db || openDatabase(dataDir);
  const vault = options.vault || new CryptoVault({ dataDir });
  const settings = options.settings || new SettingsStore(db, { vault });
  const raw = settings.raw();
  const store = options.store || new FlowStore(db);
  const proxies = options.proxies || new ProxyStore(db, { vault });
  const proxyManager = options.proxyManager || new ProxyManager({
    proxyStore: proxies,
    ...(options.proxyChecker ? { checker: options.proxyChecker } : {})
  });
  const storage = options.storage || new StorageStore(db);
  const logs = options.logs || new LogStore(db);
  if (typeof logs.recoverInterrupted === "function") logs.recoverInterrupted();
  const schedules = options.schedules || new ScheduleStore(db);
  const extensions = options.extensions || new ExtensionStore(db);
  const webhookStore = options.webhookStore || new WebhookStore(db, { vault });
  const filesRoot = options.filesRoot || path.join(dataDir, "files");
  fs.mkdirSync(filesRoot, { recursive: true });

  const client = options.client || new LocalBrowserEngine({
    db,
    dataDir,
    extensionStore: extensions,
    settingsStore: settings,
    vault,
    proxyManager,
    connector: options.connector,
    geoLookup: options.geoLookup
  });
  if (typeof client.ensureDefaultProfile === "function") {
    client.ensureDefaultProfile();
  }
  browserAdapter.bindEngine(client);

  const runner = options.runner || new FlowRunner(client, {
    logStore: logs,
    concurrency: raw.concurrency || 2,
    filesRoot
  });
  runner.concurrency = raw.concurrency || 2;
  runner.setStorageProvider(() => storage.asContext());
  runner.setStorageStore(storage);
  runner.setFilesRoot(filesRoot);
  runner.setFlowResolver((id) => store.get(id));

  const notifier = options.notifier || new Notifier(settings);
  const crawlerStore = options.crawlerStore || new CrawlerStore(db);
  const crawlerEngine = options.crawlerEngine || new CrawlerEngine({
    client,
    crawlerStore,
    storageStore: storage,
    onRunFinished: (run) => notifier.notifyCrawlerFinished(run)
  });
  const scheduler = options.scheduler || new Scheduler({
    scheduleStore: schedules,
    flowStore: store,
    runner,
    crawlerStore,
    crawlerEngine
  });
  if (typeof runner.setRunFinishedListener === "function") {
    runner.setRunFinishedListener((run) => notifier.notifyRunFinished(run));
  }
  if (typeof client.setCrashListener === "function") {
    client.setCrashListener((event) => notifier.notifyCrash(event));
  }
  return {
    dataDir, db, filesRoot, vault, settings, client, store, proxies, proxyManager,
    storage, logs, schedules, extensions, webhookStore, runner, scheduler, notifier, crawlerStore, crawlerEngine
  };
}

function createServer(options = {}) {
  const ctx = createAppContext(options);
  const {
    vault, settings, client, store, proxies, proxyManager, storage, logs,
    schedules, extensions, webhookStore, runner, scheduler, notifier,
    crawlerStore, crawlerEngine, dataDir, db, filesRoot
  } = ctx;
  if (options.autoScheduler !== false) scheduler.start();
  const developerApi = options.developerApi || createDeveloperApi({ client, store, runner, dataDir, db, vault });
  const recordingSessions = new Map();
  ctx.developerApi = developerApi;

  if (typeof scheduler.setSocialGuard === "function") {
    scheduler.setSocialGuard((flow, profiles) => assertFlowSocialReady(flow, profiles, developerApi.meta));
  }
  if (typeof runner.setSocialProvider === "function") {
    runner.setSocialProvider((profileName) => {
      if (!developerApi.meta?.getSocialBundle) return { common: {}, social: {} };
      const { common, accounts } = developerApi.meta.getSocialBundle(profileName);
      return { common, accounts, social: socialAccountsForContext(common, accounts) };
    });
  }

  const apiToken = options.apiToken ?? process.env.AUTOFLOW_API_TOKEN ?? "";

  const server = http.createServer(async (req, res) => {
    const host = req.headers.host || `127.0.0.1:${appVersion.inforApp.port}`;
    const url = new URL(req.url, `http://${host}`);
    const pathname = url.pathname;

    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization, X-AutoFlow-Secret, X-AutoFlow-Signature",
        "Access-Control-Max-Age": "86400"
      });
      return res.end();
    }

    // --- Public Inbound Webhook Triggers (per-hook Secret / HMAC-SHA256 auth) ---
    const hookMatch = pathname.match(/^\/api\/hooks\/([^/]+)$/);
    if (hookMatch && (req.method === "POST" || req.method === "GET")) {
      try {
        const slug = decodeURIComponent(hookMatch[1]);
        const webhook = webhookStore.getBySlug(slug);
        if (!webhook) return json(res, 404, { ok: false, error: `Không tìm thấy webhook "${slug}"` });
        const rawBuf = req.method === "POST" ? await readRawBuffer(req, 10_000_000) : Buffer.alloc(0);
        const rawBody = rawBuf.toString("utf8");
        let parsedBody = {};
        if (rawBody.trim()) {
          try { parsedBody = JSON.parse(rawBody); } catch { parsedBody = { raw: rawBody }; }
        }
        const out = await executeWebhookTrigger({
          webhook, rawBody, parsedBody, req, url,
          store, runner, crawlerStore, crawlerEngine, meta: developerApi.meta, webhookStore
        });
        return json(res, out.status, out.body);
      } catch (err) {
        return json(res, err.status || 400, { ok: false, error: err.message });
      }
    }

    if (apiToken && pathname.startsWith("/api/") && pathname !== "/api/health" && pathname !== "/api/status") {
      const auth = String(req.headers.authorization || "");
      if (auth !== `Bearer ${apiToken}`) {
        return json(res, 401, { ok: false, error: "Unauthorized" });
      }
    }

    try {
      // --- Developer API v2 + OpenAPI + Legacy v1 ---
      if (await developerApi.handle(req, res, { pathname, method: req.method, url, readJson, json })) {
        return;
      }

      // --- Legacy AutoFlow v1 Status & Echo ---
      if (pathname === "/api/status" && req.method === "GET") {
        return json(res, 200, { success: true, ok: true, message: "OK", version: appVersion.version, port: appVersion.inforApp.port });
      }
      if (pathname === "/api/test/echo" && ["GET", "POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
        const body = req.method === "GET" ? null : await readJson(req);
        return json(res, 200, { ok: true, method: req.method, body });
      }

      // --- Engine Health ---
      if (pathname === "/api/health" && req.method === "GET") {
        const info = typeof client.health === "function" ? await client.health() : { ok: true, engine: "local-chrome" };
        return json(res, 200, { connected: true, engine: info, version: appVersion.version });
      }

      // --- Settings ---
      if (pathname === "/api/settings") {
        if (req.method === "GET") return json(res, 200, settings.get());
        if (req.method === "PUT") {
          const updated = settings.update(await readJson(req));
          runner.concurrency = updated.concurrency;
          return json(res, 200, updated);
        }
      }

      // --- Legacy AutoFlow v1 /api/browser/* ---
      if (pathname === "/api/browser/launch" && req.method === "POST") {
        return json(res, 200, await browserAdapter.launchBrowser(await readJson(req)));
      }
      if (pathname === "/api/browser/close" && req.method === "POST") {
        return json(res, 200, await browserAdapter.closeBrowser(await readJson(req)));
      }
      if (pathname === "/api/browser/status" && req.method === "GET") {
        return json(res, 200, browserAdapter.status({ profile: url.searchParams.get("profile") || "default" }));
      }
      if (pathname === "/api/browser/context" && req.method === "POST") {
        const { contextId = "default", ...opts } = await readJson(req);
        return json(res, 200, await browserAdapter.createContext(contextId, opts));
      }
      if (pathname === "/api/browser/page" && req.method === "POST") {
        const { pageId, contextId = "default", profile } = await readJson(req);
        return json(res, 200, await browserAdapter.newPage(pageId, contextId, { profile }));
      }
      if (pathname === "/api/browser/navigate" && req.method === "POST") {
        const { pageId, url: targetUrl, profile } = await readJson(req);
        if (!targetUrl) return json(res, 400, { ok: false, error: "Thiếu url" });
        return json(res, 200, await browserAdapter.navigate(pageId, targetUrl, { profile }));
      }
      if (pathname === "/api/browser/click" && req.method === "POST") {
        const { pageId, xpath, selector, index, ...opts } = await readJson(req);
        const target = xpath != null ? xpath : selector;
        if (!target) return json(res, 400, { ok: false, error: "Thiếu xpath/selector" });
        if (xpath != null) opts.xpath = true;
        if (index != null) opts.index = index;
        return json(res, 200, await browserAdapter.click(pageId, target, opts));
      }
      if (pathname === "/api/browser/type" && req.method === "POST") {
        const { pageId, xpath, selector, text, index, ...opts } = await readJson(req);
        const target = xpath != null ? xpath : selector;
        if (!target || text === undefined) return json(res, 400, { ok: false, error: "Thiếu xpath/selector hoặc text" });
        if (xpath != null) opts.xpath = true;
        if (index != null) opts.index = index;
        return json(res, 200, await browserAdapter.type(pageId, target, String(text), opts));
      }
      if (pathname === "/api/browser/scroll" && req.method === "POST") {
        const { pageId, xpath, index, profile } = await readJson(req);
        if (!xpath) return json(res, 400, { ok: false, error: "Thiếu xpath" });
        return json(res, 200, await browserAdapter.scrollIntoView(pageId, xpath, index ?? 0, { profile }));
      }
      if (pathname === "/api/browser/screenshot" && req.method === "POST") {
        const { pageId, fullPage, profile } = await readJson(req);
        return json(res, 200, await browserAdapter.screenshot(pageId, { fullPage, profile }));
      }
      if (pathname === "/api/browser/content" && req.method === "POST") {
        const { pageId, profile } = await readJson(req);
        return json(res, 200, await browserAdapter.getContent(pageId, { profile }));
      }
      if (pathname === "/api/browser/elements" && req.method === "POST") {
        const { pageId, xpath, type, profile } = await readJson(req);
        return json(res, 200, await browserAdapter.getElements(pageId, { xpath, type, profile }));
      }
      if (pathname === "/api/browser/element-html" && req.method === "POST") {
        const { pageId, xpath, index, inner, profile } = await readJson(req);
        if (!xpath) return json(res, 400, { ok: false, error: "Thiếu xpath" });
        return json(res, 200, await browserAdapter.getElementHtml(pageId, xpath, index, { inner: inner === true, profile }));
      }
      if (pathname === "/api/browser/click-index" && req.method === "POST") {
        const { pageId, xpath, index, ...opts } = await readJson(req);
        if (xpath === undefined || index === undefined) return json(res, 400, { ok: false, error: "Thiếu xpath hoặc index" });
        return json(res, 200, await browserAdapter.clickByIndex(pageId, xpath, index, opts));
      }
      if (pathname === "/api/browser/page/close" && req.method === "POST") {
        const { pageId, profile } = await readJson(req);
        if (!pageId) return json(res, 400, { ok: false, error: "Thiếu pageId" });
        return json(res, 200, await browserAdapter.closePage(pageId, { profile }));
      }
      if (pathname === "/api/browser/pages" && req.method === "GET") {
        return json(res, 200, browserAdapter.listPages({ profile: url.searchParams.get("profile") || "default" }));
      }

      // --- Legacy AutoFlow v1 /api/flow/run ---
      if (pathname === "/api/flow/run" && req.method === "POST") {
        const { flowName, flowId, params = {}, profile = "default" } = await readJson(req);
        const flow = (flowId && store.get(flowId)) || (flowName && store.all().find((f) => f.name === flowName));
        if (!flow) return json(res, 404, { ok: false, error: "Không tìm thấy flow" });
        const run = runner.start(flow, profile, { variables: params });
        return json(res, 202, { ok: true, run });
      }

      // --- Analytics & Notifications ---
      if (pathname === "/api/analytics/summary" && req.method === "GET") {
        return json(res, 200, buildAnalyticsSummary({ db, client, store, schedules, crawlerStore }));
      }
      if (pathname === "/api/notifications/test" && req.method === "POST") {
        return json(res, 200, await notifier.sendTest());
      }

      // --- Security Vault (AES-256-GCM) ---
      if (pathname === "/api/security/vault-status" && req.method === "GET") {
        return json(res, 200, vault.inspectDatabase(db));
      }
      if (pathname === "/api/security/encrypt-existing" && req.method === "POST") {
        return json(res, 200, vault.encryptExistingDatabase(db));
      }

      // --- Workspace Backup & Restore (.zip) ---
      if (pathname === "/api/backup/export" && req.method === "GET") {
        const includeFiles = url.searchParams.get("includeFiles") !== "0";
        const includeProfileMeta = url.searchParams.get("includeProfileMeta") !== "0";
        const includeKey = url.searchParams.get("includeKey") === "1";
        const exported = await exportWorkspaceBackup({
          db, dataDir, filesRoot, appVersion: appVersion.version,
          includeFiles, includeProfileMeta, includeKey
        });
        res.writeHead(200, {
          "Content-Type": "application/zip",
          "Content-Length": exported.buffer.length,
          "Content-Disposition": `attachment; filename="${exported.filename}"`,
          "Cache-Control": "no-store"
        });
        return res.end(exported.buffer);
      }
      if (pathname === "/api/backup/restore" && req.method === "POST") {
        const ct = String(req.headers["content-type"] || "").toLowerCase();
        let zipBuffer;
        let restoreFiles = url.searchParams.get("restoreFiles") !== "0";
        let restoreProfileMeta = url.searchParams.get("restoreProfileMeta") !== "0";
        if (ct.includes("application/json")) {
          const body = await readJson(req);
          if (!body.contentBase64) return json(res, 400, { ok: false, error: "Thiếu contentBase64" });
          zipBuffer = Buffer.from(String(body.contentBase64), "base64");
          if (body.restoreFiles !== undefined) restoreFiles = body.restoreFiles !== false;
          if (body.restoreProfileMeta !== undefined) restoreProfileMeta = body.restoreProfileMeta !== false;
        } else {
          zipBuffer = await readRawBuffer(req, 80_000_000);
        }
        const restored = await restoreWorkspaceBackup({
          buffer: zipBuffer,
          db,
          dataDir,
          filesRoot,
          client,
          developerMeta: developerApi.meta,
          restoreFiles,
          restoreProfileMeta
        });
        return json(res, 200, restored);
      }

      // --- Cron Validator ---
      if (pathname === "/api/cron/validate" && req.method === "POST") {
        const body = await readJson(req);
        return json(res, 200, validateCron(body.cron || ""));
      }

      // --- Inbound Webhook Triggers CRUD ---
      if (pathname === "/api/webhooks") {
        if (req.method === "GET") return json(res, 200, { webhooks: webhookStore.list() });
        if (req.method === "POST") return json(res, 201, webhookStore.save(await readJson(req)));
      }
      const whRotate = pathname.match(/^\/api\/webhooks\/([a-zA-Z0-9-]+)\/rotate-secret$/);
      if (whRotate && req.method === "POST") {
        const updated = webhookStore.rotateSecret(whRotate[1]);
        return updated ? json(res, 200, updated) : json(res, 404, { error: "Không tìm thấy webhook" });
      }
      const whLogs = pathname.match(/^\/api\/webhooks\/([a-zA-Z0-9-]+)\/logs$/);
      if (whLogs && req.method === "GET") {
        const existing = webhookStore.get(whLogs[1]);
        if (!existing) return json(res, 404, { error: "Không tìm thấy webhook" });
        return json(res, 200, { webhook: existing, logs: webhookStore.listLogs(whLogs[1], Number(url.searchParams.get("limit")) || 50) });
      }
      const whMatch = pathname.match(/^\/api\/webhooks\/([a-zA-Z0-9-]+)$/);
      if (whMatch) {
        const id = whMatch[1];
        if (req.method === "GET") {
          const item = webhookStore.get(id, { includeSecret: url.searchParams.get("reveal") === "1" });
          return item ? json(res, 200, item) : json(res, 404, { error: "Không tìm thấy webhook" });
        }
        if (req.method === "PUT") {
          const updated = webhookStore.save(await readJson(req), id);
          return updated ? json(res, 200, updated) : json(res, 404, { error: "Không tìm thấy webhook" });
        }
        if (req.method === "DELETE") {
          return webhookStore.delete(id) ? json(res, 200, { ok: true }) : json(res, 404, { error: "Không tìm thấy webhook" });
        }
      }

      // --- Visual Element Picker ---
      if (pathname === "/api/picker/start" && req.method === "POST") {
        const body = await readJson(req);
        if (!body.profile) return json(res, 400, { error: "Thiếu profile" });
        return json(res, 200, await startPicker(client, body.profile));
      }
      if (pathname === "/api/picker/result" && req.method === "GET") {
        const profile = url.searchParams.get("profile");
        if (!profile) return json(res, 400, { error: "Thiếu profile" });
        return json(res, 200, await pollPicker(client, profile));
      }
      if (pathname === "/api/picker/stop" && req.method === "POST") {
        const body = await readJson(req);
        if (!body.profile) return json(res, 400, { error: "Thiếu profile" });
        return json(res, 200, await stopPicker(client, body.profile));
      }

      // --- Workflow Templates & Direct Test Step ---
      if (pathname === "/api/templates" && req.method === "GET") {
        return json(res, 200, { templates: listTemplates() });
      }
      const tplUse = pathname.match(/^\/api\/templates\/([^/]+)\/use$/);
      if (tplUse && req.method === "POST") {
        const tpl = getTemplate(decodeURIComponent(tplUse[1]));
        if (!tpl) return json(res, 404, { error: "Không tìm thấy mẫu workflow" });
        const body = await readJson(req).catch(() => ({}));
        const created = store.put({
          name: body.name || tpl.name,
          description: tpl.description,
          variables: tpl.variables || {},
          steps: tpl.steps,
          edges: tpl.edges
        });
        return json(res, 201, created);
      }
      if (pathname === "/api/flows/test-step" && req.method === "POST") {
        const body = await readJson(req);
        const result = await runner.runStepDirect(body.profile, body.step, { variables: body.variables || {} });
        return json(res, 200, result);
      }

      // --- Visual Crawler Studio ---
      if (pathname === "/api/crawlers") {
        if (req.method === "GET") return json(res, 200, { crawlers: crawlerStore.list() });
        if (req.method === "POST") return json(res, 201, crawlerStore.save(await readJson(req)));
      }
      const crawlerRunMatch = pathname.match(/^\/api\/crawlers\/([^/]+)\/run$/);
      if (crawlerRunMatch && req.method === "POST") {
        return json(res, 202, crawlerEngine.start(decodeURIComponent(crawlerRunMatch[1])));
      }
      const crawlerSeenMatch = pathname.match(/^\/api\/crawlers\/([^/]+)\/seen$/);
      if (crawlerSeenMatch && req.method === "DELETE") {
        const id = decodeURIComponent(crawlerSeenMatch[1]);
        if (!crawlerStore.get(id)) return json(res, 404, { error: "Không tìm thấy crawler" });
        return json(res, 200, { ok: true, cleared: crawlerStore.clearSeen(id) });
      }
      const crawlerMatch = pathname.match(/^\/api\/crawlers\/([^/]+)$/);
      if (crawlerMatch) {
        const id = decodeURIComponent(crawlerMatch[1]);
        if (req.method === "GET") {
          const item = crawlerStore.get(id);
          return item ? json(res, 200, item) : json(res, 404, { error: "Không tìm thấy crawler" });
        }
        if (req.method === "PUT") {
          const body = await readJson(req);
          return json(res, 200, crawlerStore.save({ ...body, id }));
        }
        if (req.method === "DELETE") {
          return crawlerStore.delete(id) ? json(res, 200, { ok: true }) : json(res, 404, { error: "Không tìm thấy crawler" });
        }
      }
      if (pathname === "/api/crawler-runs" && req.method === "GET") {
        return json(res, 200, { runs: crawlerStore.listRuns(Number(url.searchParams.get("limit")) || 50) });
      }
      const crawlerRunStop = pathname.match(/^\/api\/crawler-runs\/([^/]+)\/stop$/);
      if (crawlerRunStop && req.method === "POST") {
        return json(res, 200, { ok: crawlerEngine.stop(decodeURIComponent(crawlerRunStop[1])) });
      }
      const crawlerRunExport = pathname.match(/^\/api\/crawler-runs\/([^/]+)\/export$/);
      if (crawlerRunExport && req.method === "GET") {
        const run = crawlerStore.getRun(decodeURIComponent(crawlerRunExport[1]));
        if (!run) return json(res, 404, { error: "Không tìm thấy lần chạy crawler" });
        const fmt = url.searchParams.get("format") || "csv";
        const file = exportCrawlerItems(run.items || [], fmt);
        res.writeHead(200, {
          "Content-Type": file.contentType,
          "Content-Length": file.buffer.length,
          "Content-Disposition": `attachment; filename="crawler-${run.id.slice(0, 8)}.${file.ext}"`
        });
        return res.end(file.buffer);
      }
      const crawlerRunGet = pathname.match(/^\/api\/crawler-runs\/([^/]+)$/);
      if (crawlerRunGet && req.method === "GET") {
        const run = crawlerStore.getRun(decodeURIComponent(crawlerRunGet[1]));
        return run ? json(res, 200, run) : json(res, 404, { error: "Không tìm thấy lần chạy crawler" });
      }

      // --- Profiles ---
      if (pathname === "/api/profiles" && req.method === "GET") {
        const data = await client.profiles();
        const profiles = Array.isArray(data?.profiles) ? data.profiles : (Array.isArray(data) ? data : []);
        const enriched = profiles.map((profile) => {
          const meta = developerApi.meta?.getMeta?.(profile.name) || {};
          const socialEnabled = normalizeSocialEnabled(meta.socialEnabled);
          const bundle = socialEnabled ? (developerApi.meta?.getSocialBundle?.(profile.name) || null) : null;
          return {
            ...profile,
            createdAt: meta.createdAt || profile.created_at || null,
            socialEnabled,
            socialCommon: bundle?.common || null,
            socialAccounts: bundle?.accounts || null
          };
        });
        return json(res, 200, { ...data, profiles: enriched, total: enriched.length });
      }
      if (pathname === "/api/profiles" && req.method === "POST") {
        const body = await readJson(req);
        const socialEnabled = normalizeSocialEnabled(body.socialEnabled !== undefined ? body.socialEnabled : body.social_enabled);
        const { socialEnabled: _se, social_enabled: _se2, ...createBody } = body;
        const created = await client.createProfile(createBody);
        const name = created?.name || body.name;
        if (name && developerApi.meta?.setMeta) {
          developerApi.meta.setMeta(name, { createdAt: created.created_at || new Date().toISOString(), socialEnabled });
        }
        return json(res, 201, { ...created, createdAt: created.created_at || new Date().toISOString(), socialEnabled });
      }
      if (pathname === "/api/profiles/tile" && req.method === "POST") {
        const body = await readJson(req).catch(() => ({}));
        return json(res, 200, await client.tileWindows(body || {}));
      }
      if (pathname === "/api/profiles/export" && req.method === "GET") {
        const data = await client.profiles();
        const list = (data.profiles || []).map((p) => ({
          name: p.name, proxy: p.proxy || "", os_type: p.os_type || "windows",
          timezone: p.timezone || "", locale: p.locale || "", tags: p.tags || [],
          headless: Boolean(p.headless), turnstile: Boolean(p.turnstile)
        }));
        return json(res, 200, { profiles: list, total: list.length });
      }
      if (pathname === "/api/profiles/import" && req.method === "POST") {
        const body = await readJson(req);
        const items = Array.isArray(body.profiles) ? body.profiles : [];
        const created = [];
        const skipped = [];
        for (const item of items) {
          try {
            const p = await client.createProfile(item);
            created.push(p.name);
          } catch (err) {
            skipped.push({ name: item?.name || "", error: err.message });
          }
        }
        return json(res, 200, { ok: true, created, skipped });
      }
      if (pathname === "/api/profiles/bulk-assign-proxy" && req.method === "POST") {
        const body = await readJson(req);
        const names = Array.isArray(body.profiles) ? body.profiles : [];
        if (!names.length) return json(res, 400, { error: "Chọn ít nhất một profile" });
        const pool = proxies.all().map((p) => p.value).filter(Boolean);
        if (!pool.length) return json(res, 400, { error: "Kho Proxies đang trống — hãy thêm proxy trước" });
        const strategy = body.strategy || "round-robin";
        const allExisting = (await client.profiles()).profiles || [];
        const used = new Set(allExisting.map((p) => p.proxy).filter(Boolean));
        let orderedPool = [...pool];
        if (strategy === "unused-first") {
          orderedPool = [...pool.filter((v) => !used.has(v)), ...pool.filter((v) => used.has(v))];
        }
        const updated = [];
        for (let i = 0; i < names.length; i++) {
          const proxyVal = strategy === "random"
            ? orderedPool[Math.floor(Math.random() * orderedPool.length)]
            : orderedPool[i % orderedPool.length];
          await client.updateProfile(names[i], { proxy: proxyVal });
          updated.push({ name: names[i], proxy: proxyVal });
        }
        return json(res, 200, { ok: true, count: updated.length, updated });
      }
      if (pathname === "/api/profiles/bulk-tags" && req.method === "POST") {
        const body = await readJson(req);
        const names = Array.isArray(body.profiles) ? body.profiles : [];
        if (!names.length) return json(res, 400, { error: "Chọn ít nhất một profile" });
        const mode = body.mode || "add";
        const incoming = Array.isArray(body.tags) ? body.tags : String(body.tags || "").split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
        for (const name of names) {
          const cur = await client.getProfile(name);
          const curTags = Array.isArray(cur.tags) ? cur.tags : [];
          let next;
          if (mode === "set") next = incoming;
          else if (mode === "remove") {
            const rm = new Set(incoming.map((t) => t.toLowerCase()));
            next = curTags.filter((t) => !rm.has(t.toLowerCase()));
          } else {
            next = [...curTags, ...incoming];
          }
          await client.updateProfile(name, { tags: next });
        }
        return json(res, 200, { ok: true, count: names.length });
      }
      if (pathname === "/api/profiles/bulk-ip-check" && req.method === "POST") {
        const body = await readJson(req);
        const names = Array.isArray(body.profiles) ? body.profiles : [];
        if (!names.length) return json(res, 400, { error: "Chọn ít nhất một profile" });
        const results = [];
        const queue = [...names];
        const workers = Array.from({ length: Math.min(4, queue.length) }, async () => {
          while (queue.length) {
            const name = queue.shift();
            try {
              results.push({ ok: true, ...(await client.ipCheck(name)) });
            } catch (err) {
              results.push({ ok: false, name, error: err.message });
            }
          }
        });
        await Promise.all(workers);
        return json(res, 200, { ok: true, results });
      }
      const profileMatch = pathname.match(/^\/api\/profiles\/([^/]+)$/);
      if (profileMatch) {
        const name = decodeURIComponent(profileMatch[1]);
        if (req.method === "GET") {
          const profile = await client.getProfile(name);
          const meta = developerApi.meta?.getMeta?.(name) || {};
          return json(res, 200, { ...profile, socialEnabled: normalizeSocialEnabled(meta.socialEnabled) });
        }
        if (req.method === "PATCH") {
          const body = await readJson(req);
          const hasSocialFlag = body.socialEnabled !== undefined || body.social_enabled !== undefined;
          const socialEnabled = hasSocialFlag ? normalizeSocialEnabled(body.socialEnabled !== undefined ? body.socialEnabled : body.social_enabled) : undefined;
          const { socialEnabled: _se, social_enabled: _se2, ...patchBody } = body;
          const updated = Object.keys(patchBody).length ? await client.updateProfile(name, patchBody) : await client.getProfile(name);
          if (hasSocialFlag && developerApi.meta?.setSocialEnabled) developerApi.meta.setSocialEnabled(updated.name || name, socialEnabled);
          const meta = developerApi.meta?.getMeta?.(updated.name || name) || {};
          return json(res, 200, { ...updated, socialEnabled: normalizeSocialEnabled(hasSocialFlag ? socialEnabled : meta.socialEnabled) });
        }
        if (req.method === "DELETE") {
          runner.cancelByProfile(name);
          const result = await client.deleteProfile(name);
          developerApi.meta?.deleteMeta?.(name);
          return json(res, 200, result);
        }
      }

      // --- Social accounts per profile ---
      const profileSocial = pathname.match(/^\/api\/profiles\/([^/]+)\/social-accounts(?:\/([^/]+))?$/);
      if (profileSocial) {
        const name = decodeURIComponent(profileSocial[1]);
        const typePart = profileSocial[2] ? decodeURIComponent(profileSocial[2]) : null;
        const meta = developerApi.meta;
        if (!meta.isSocialEnabled(name)) return json(res, 403, { error: "Profile không bật Social — bật trong Sửa profile" });
        if (!typePart) {
          if (req.method === "GET") {
            const { common, accounts } = meta.getSocialBundle(name);
            return json(res, 200, { profile: name, common, accounts, list: Object.values(accounts), types: SOCIAL_TYPES, statuses: SOCIAL_STATUSES });
          }
          if (req.method === "PUT") {
            const body = await readJson(req);
            const saved = meta.setSocialBundle(name, { common: body.common ?? body.socialCommon, accounts: body.accounts || body.socialAccounts || body.social });
            return json(res, 200, { profile: name, common: saved.common, accounts: saved.accounts, list: Object.values(saved.accounts) });
          }
          if (req.method === "PATCH") {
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
            return json(res, 200, { profile: name, common: saved.common, accounts: saved.accounts, list: Object.values(saved.accounts) });
          }
          return json(res, 405, { error: "Method không hỗ trợ" });
        }
        if (typePart === "common") {
          if (req.method === "GET") return json(res, 200, meta.getSocialCommon(name));
          if (req.method === "PUT") return json(res, 200, meta.setSocialCommon(name, normalizeCommon(await readJson(req))));
          if (req.method === "PATCH") return json(res, 200, meta.setSocialCommon(name, { ...meta.getSocialCommon(name), ...(await readJson(req)) }));
          return json(res, 405, { error: "Method không hỗ trợ" });
        }
        const tid = normalizeType(typePart);
        if (!tid) return json(res, 400, { error: `Loại tài khoản không hợp lệ: ${typePart}` });
        if (req.method === "GET") {
          const { common, accounts } = meta.getSocialBundle(name);
          return json(res, 200, { account: accounts[tid], common, merged: mergeAccountForContext(common, accounts[tid]) });
        }
        if (req.method === "PUT") return json(res, 200, meta.patchSocialAccount(name, tid, normalizeAccount(tid, { ...(await readJson(req)), type: tid })));
        if (req.method === "PATCH") return json(res, 200, meta.patchSocialAccount(name, tid, await readJson(req)));
        return json(res, 405, { error: "Method không hỗ trợ" });
      }

      // --- Profile Actions (launch / stop / fingerprint / cookies / page) ---
      const ipCheckMatch = pathname.match(/^\/api\/profiles\/([^/]+)\/ip-check$/);
      if (ipCheckMatch && req.method === "GET") {
        return json(res, 200, await client.ipCheck(decodeURIComponent(ipCheckMatch[1])));
      }
      const rotateProxyMatch = pathname.match(/^\/api\/profiles\/([^/]+)\/rotate-proxy$/);
      if (rotateProxyMatch && req.method === "POST") {
        const body = await readJson(req).catch(() => ({}));
        return json(res, 200, await client.rotateProxy(decodeURIComponent(rotateProxyMatch[1]), body || {}));
      }
      const profileAction = pathname.match(/^\/api\/profiles\/([^/]+)\/(launch|stop|fingerprint|cookies)$/);
      if (profileAction) {
        const name = decodeURIComponent(profileAction[1]);
        const action = profileAction[2];
        if (action === "launch" && req.method === "POST") return json(res, 200, await client.launch(name));
        if (action === "stop" && req.method === "POST") {
          const cancelledRuns = runner.cancelByProfile(name);
          const result = await client.stop(name);
          return json(res, 200, { ...result, cancelledRuns });
        }
        if (action === "fingerprint" && req.method === "GET") return json(res, 200, await client.fingerprint(name));
        if (action === "fingerprint" && req.method === "DELETE") return json(res, 200, await client.regenerateFingerprint(name));
        if (action === "cookies" && req.method === "GET") {
          const format = url.searchParams.get("format") || "json";
          const data = await client.exportCookies(name, format);
          return json(res, 200, typeof data === "string" ? { content: data } : data);
        }
        if (action === "cookies" && req.method === "POST") {
          const body = await readJson(req);
          return json(res, 200, await client.importCookies(name, body.content || ""));
        }
      }
      const profilePage = pathname.match(/^\/api\/profiles\/([^/]+)\/page(\/.*)$/);
      if (profilePage) {
        const name = decodeURIComponent(profilePage[1]);
        const subRoute = `${profilePage[2]}${url.search}`;
        const body = ["POST", "PUT", "PATCH"].includes(req.method) ? await readJson(req) : undefined;
        return json(res, 200, await client.page(name, req.method, subRoute, body));
      }
      const shotMatch = pathname.match(/^\/api\/profiles\/([^/]+)\/screenshot$/);
      if (shotMatch && req.method === "GET") {
        const response = await client.screenshot(decodeURIComponent(shotMatch[1]));
        const bytes = Buffer.from(await response.arrayBuffer());
        res.writeHead(200, { "Content-Type": "image/png", "Content-Length": bytes.length, "Cache-Control": "no-store" });
        return res.end(bytes);
      }

      if (pathname === "/api/profiles/bulk" && req.method === "POST") {
        const body = await readJson(req);
        const names = Array.isArray(body.names) ? body.names : [];
        const action = body.action;
        const results = [];
        for (const name of names) {
          try {
            if (action === "launch") results.push({ name, result: await client.launch(name) });
            else if (action === "stop") {
              const cancelledRuns = runner.cancelByProfile(name);
              results.push({ name, result: { ...(await client.stop(name)), cancelledRuns } });
            } else if (action === "delete") {
              runner.cancelByProfile(name);
              results.push({ name, result: await client.deleteProfile(name) });
            } else throw new Error("action không hợp lệ");
          } catch (error) {
            results.push({ name, error: error.message });
          }
        }
        return json(res, 200, { results });
      }

      // --- Proxies ---
      if (pathname === "/api/proxies") {
        if (req.method === "GET") return json(res, 200, { proxies: proxies.all() });
        if (req.method === "POST") return json(res, 201, proxies.put(await readJson(req)));
      }
      const proxyMatch = pathname.match(/^\/api\/proxies\/([a-zA-Z0-9-]+)$/);
      if (proxyMatch) {
        const id = proxyMatch[1];
        if (req.method === "PUT") {
          const result = proxies.put(await readJson(req), id);
          return result ? json(res, 200, result) : json(res, 404, { error: "Không tìm thấy proxy" });
        }
        if (req.method === "DELETE") return json(res, proxies.delete(id) ? 200 : 404, { success: true });
      }
      if (pathname === "/api/proxies/check-all" && req.method === "POST") {
        const body = await readJson(req).catch(() => ({}));
        return json(res, 200, await proxyManager.checkAll({ concurrency: body?.concurrency || 5 }));
      }
      if (pathname === "/api/proxies/check" && req.method === "POST") {
        const body = await readJson(req);
        const value = body.value || body.proxy;
        const check = await client.checkProxy(value);
        let geo = null;
        if (check.ok) {
          geo = { ip: check.ip, country: check.country, country_code: check.country_code, city: check.city, timezone: check.timezone, isp: check.isp };
        }
        if (body.id) {
          if (check.ok) proxyManager.reportSuccess(body.id, check.latency_ms, geo);
          else proxyManager.reportFailure(body.id, check.error || "Proxy lỗi");
        }
        return json(res, 200, { check, geo });
      }

      // --- Files ---
      if (pathname === "/api/files" && req.method === "GET") {
        return json(res, 200, listUnderRoot(filesRoot, url.searchParams.get("path") || ""));
      }

      // --- Flows ---
      if (pathname === "/api/flows") {
        if (req.method === "GET") return json(res, 200, { flows: store.all() });
        if (req.method === "POST") return json(res, 201, store.put(await readJson(req)));
      }
      if (pathname === "/api/flows/import" && req.method === "POST") {
        const body = await readJson(req);
        const wrapped = body && typeof body === "object" && !Array.isArray(body) && body.payload !== undefined;
        const source = wrapped ? body.payload : body;
        const rename = wrapped && typeof body.name === "string" ? body.name : (typeof body?.as === "string" ? body.as : undefined);
        let draft;
        try { draft = parseFlowImport(source, { name: rename }); } catch (error) {
          return json(res, 400, { error: error.message });
        }
        draft.name = uniqueFlowName(store.all().map((flow) => flow.name), draft.name);
        return json(res, 201, store.put(draft));
      }
      const exportMatch = pathname.match(/^\/api\/flows\/([a-zA-Z0-9_-]+)\/export$/);
      if (exportMatch && req.method === "GET") {
        const flow = store.get(exportMatch[1]);
        return flow ? json(res, 200, exportFlowPackage(flow)) : json(res, 404, { error: "Không tìm thấy flow" });
      }
      const flowMatch = pathname.match(/^\/api\/flows\/([a-zA-Z0-9_-]+)$/);
      if (flowMatch) {
        const id = flowMatch[1];
        if (req.method === "GET") return store.get(id) ? json(res, 200, store.get(id)) : json(res, 404, { error: "Không tìm thấy flow" });
        if (req.method === "PUT") {
          const result = store.put(await readJson(req), id);
          return result ? json(res, 200, result) : json(res, 404, { error: "Không tìm thấy flow" });
        }
        if (req.method === "DELETE") return json(res, store.delete(id) ? 200 : 404, { success: true });
      }
      const runFlowMatch = pathname.match(/^\/api\/flows\/([a-zA-Z0-9_-]+)\/run$/);
      if (runFlowMatch && req.method === "POST") {
        const flow = store.get(runFlowMatch[1]);
        if (!flow) return json(res, 404, { error: "Không tìm thấy flow" });
        const body = await readJson(req);
        const closeProfileAfter = body.closeProfileAfter === true;
        if (Array.isArray(body.profiles) && body.profiles.length) {
          assertFlowSocialReady(flow, body.profiles, developerApi.meta);
          const batchDelayMs = body.batchDelayMs != null ? Number(body.batchDelayMs) : (body.batchDelaySeconds != null ? Number(body.batchDelaySeconds) * 1000 : 0);
          return json(res, 202, runner.startBatch(flow, body.profiles, { concurrency: body.concurrency, batchDelayMs, closeProfileAfter, variables: body.variables || {} }));
        }
        assertFlowSocialReady(flow, [body.profile], developerApi.meta);
        return json(res, 202, runner.start(flow, body.profile, { variables: body.variables || {}, closeProfileAfter }));
      }
      const debugStep = pathname.match(/^\/api\/flows\/([a-zA-Z0-9_-]+)\/debug\/step$/);
      if (debugStep && req.method === "POST") {
        const flow = store.get(debugStep[1]);
        if (!flow) return json(res, 404, { error: "Không tìm thấy flow" });
        const body = await readJson(req);
        return json(res, 200, await runner.debugStep(flow, body.profile, body.stepId, { variables: body.variables || {} }));
      }

      // --- Runs / Batches / Logs ---
      if (pathname === "/api/runs" && req.method === "GET") return json(res, 200, { runs: runner.list() });
      const runMatch = pathname.match(/^\/api\/runs\/([a-zA-Z0-9-]+)$/);
      if (runMatch && req.method === "GET") {
        const found = runner.get(runMatch[1]) || logs.get(runMatch[1]);
        return found ? json(res, 200, found) : json(res, 404, { error: "Không tìm thấy lần chạy" });
      }
      const cancelMatch = pathname.match(/^\/api\/runs\/([a-zA-Z0-9-]+)\/cancel$/);
      if (cancelMatch && req.method === "POST") return json(res, runner.cancel(cancelMatch[1]) ? 200 : 409, { success: true });
      const resumeMatch = pathname.match(/^\/api\/runs\/([a-zA-Z0-9-]+)\/(resume|step)$/);
      if (resumeMatch && req.method === "POST") return json(res, runner.resume(resumeMatch[1], { step: resumeMatch[2] === "step" }) ? 200 : 409, { success: true });
      if (pathname === "/api/batches" && req.method === "GET") return json(res, 200, { batches: runner.listBatches() });
      const batchMatch = pathname.match(/^\/api\/batches\/([a-zA-Z0-9-]+)$/);
      if (batchMatch && req.method === "GET") return runner.getBatch(batchMatch[1]) ? json(res, 200, runner.getBatch(batchMatch[1])) : json(res, 404, { error: "Không tìm thấy batch" });
      const batchCancel = pathname.match(/^\/api\/batches\/([a-zA-Z0-9-]+)\/cancel$/);
      if (batchCancel && req.method === "POST") return json(res, runner.cancelBatch(batchCancel[1]) ? 200 : 409, { success: true });

      if (pathname === "/api/logs" && req.method === "GET") return json(res, 200, { runs: logs.all() });
      if (pathname === "/api/logs" && req.method === "DELETE") { logs.clear(); return json(res, 200, { success: true }); }

      // --- Storage ---
      if (pathname === "/api/storage") {
        if (req.method === "GET") return json(res, 200, { tables: storage.all() });
        if (req.method === "POST") return json(res, 201, storage.put(await readJson(req)));
      }
      const tableMatch = pathname.match(/^\/api\/storage\/([a-zA-Z0-9-]+)$/);
      if (tableMatch) {
        const id = tableMatch[1];
        if (req.method === "GET") return storage.get(id) ? json(res, 200, storage.get(id)) : json(res, 404, { error: "Không tìm thấy bảng" });
        if (req.method === "PUT") {
          const result = storage.put(await readJson(req), id);
          return result ? json(res, 200, result) : json(res, 404, { error: "Không tìm thấy bảng" });
        }
        if (req.method === "DELETE") return json(res, storage.delete(id) ? 200 : 404, { success: true });
      }

      // --- Schedules ---
      if (pathname === "/api/schedules") {
        if (req.method === "GET") return json(res, 200, { schedules: schedules.all() });
        if (req.method === "POST") {
          const body = await readJson(req);
          if (body.targetType === "crawler") {
            const crawler = crawlerStore.get(body.crawlerId);
            if (!crawler) return json(res, 400, { error: "Không tìm thấy crawler cho lịch" });
          } else {
            const flow = store.get(body.flowId);
            if (!flow) return json(res, 400, { error: "Không tìm thấy flow cho lịch" });
            if (body.enabled !== false) assertFlowSocialReady(flow, body.profiles, developerApi.meta);
          }
          return json(res, 201, schedules.put(body));
        }
      }
      const scheduleMatch = pathname.match(/^\/api\/schedules\/([a-zA-Z0-9-]+)$/);
      if (scheduleMatch) {
        const id = scheduleMatch[1];
        if (req.method === "PUT") {
          const body = await readJson(req);
          if (body.targetType === "crawler") {
            const crawler = crawlerStore.get(body.crawlerId);
            if (!crawler) return json(res, 400, { error: "Không tìm thấy crawler cho lịch" });
          } else {
            const flow = store.get(body.flowId);
            if (!flow) return json(res, 400, { error: "Không tìm thấy flow cho lịch" });
            if (body.enabled !== false) assertFlowSocialReady(flow, body.profiles, developerApi.meta);
          }
          const result = schedules.put(body, id);
          return result ? json(res, 200, result) : json(res, 404, { error: "Không tìm thấy lịch" });
        }
        if (req.method === "DELETE") return json(res, schedules.delete(id) ? 200 : 404, { success: true });
      }
      const scheduleRun = pathname.match(/^\/api\/schedules\/([a-zA-Z0-9-]+)\/run$/);
      if (scheduleRun && req.method === "POST") return json(res, 202, scheduler.runNow(scheduleRun[1]));
      const scheduleHistory = pathname.match(/^\/api\/schedules\/([a-zA-Z0-9-]+)\/history$/);
      if (scheduleHistory && req.method === "GET") {
        const data = scheduler.history(scheduleHistory[1], { limit: Number(url.searchParams.get("limit") || 50) });
        return data ? json(res, 200, data) : json(res, 404, { error: "Không tìm thấy lịch" });
      }

      // --- Extensions ---
      if (pathname === "/api/extensions") {
        if (req.method === "GET") return json(res, 200, { extensions: extensions.all(), assignments: extensions.assignments() });
        if (req.method === "POST") return json(res, 201, extensions.put(await readJson(req)));
      }
      if (pathname === "/api/extensions/assign" && req.method === "POST") {
        const body = await readJson(req);
        return json(res, 200, extensions.assign(body.profile, body.extensionIds || []));
      }
      const extProfile = pathname.match(/^\/api\/extensions\/profile\/([^/]+)$/);
      if (extProfile && req.method === "GET") return json(res, 200, extensions.forProfile(decodeURIComponent(extProfile[1])));
      const extMatch = pathname.match(/^\/api\/extensions\/([a-zA-Z0-9-]+)$/);
      if (extMatch) {
        if (req.method === "PUT") {
          const result = extensions.put(await readJson(req), extMatch[1]);
          return result ? json(res, 200, result) : json(res, 404, { error: "Không tìm thấy extension" });
        }
        if (req.method === "DELETE") return json(res, extensions.delete(extMatch[1]) ? 200 : 404, { success: true });
      }

      // --- Recording ---
      if (pathname === "/api/recording/snapshot" && req.method === "POST") {
        const body = await readJson(req);
        if (!body.profile) throw Object.assign(new Error("Chọn profile"), { status: 400 });
        const snap = await client.page(body.profile, "GET", "/snapshot", undefined);
        let pageInfo = null;
        try {
          pageInfo = await client.page(body.profile, "POST", "/evaluate", { script: "({ url: location.href, title: document.title })" });
        } catch {}
        return json(res, 200, { snapshot: snap, page: pageInfo?.result || pageInfo, candidates: parseSnapshotCandidates(snap) });
      }
      if (pathname === "/api/recording/suggest" && req.method === "POST") {
        return json(res, 200, { steps: suggestSteps(await readJson(req)) });
      }
      if (pathname === "/api/recording/start" && req.method === "POST") {
        const body = await readJson(req);
        if (!body.profile) throw Object.assign(new Error("Chọn profile"), { status: 400 });
        const installed = await client.page(body.profile, "POST", "/evaluate", { script: recorderInstallScript() });
        const info = installed?.result || installed || {};
        recordingSessions.set(body.profile, { profile: body.profile, events: [], lastUrl: info.url || null, startedAt: new Date().toISOString() });
        return json(res, 200, { active: true, profile: body.profile, page: info, events: [], steps: [] });
      }
      if (pathname === "/api/recording/events" && req.method === "POST") {
        const body = await readJson(req);
        const session = recordingSessions.get(body.profile);
        if (!session) return json(res, 409, { error: "Recorder chưa được bắt đầu" });
        let drained = await client.page(body.profile, "POST", "/evaluate", { script: recorderDrainScript() });
        drained = drained?.result || drained || {};
        if (drained.url && session.lastUrl && drained.url !== session.lastUrl) {
          session.events.push({ action: "navigate", url: drained.url, at: new Date().toISOString() });
        }
        session.lastUrl = drained.url || session.lastUrl;
        session.events.push(...(Array.isArray(drained.events) ? drained.events : []));
        if (!drained.active) {
          await client.page(body.profile, "POST", "/evaluate", { script: recorderInstallScript() });
        }
        return json(res, 200, { active: true, profile: body.profile, page: drained, events: session.events, steps: recordedEventsToSteps(session.events) });
      }
      if (pathname === "/api/recording/stop" && req.method === "POST") {
        const body = await readJson(req);
        const session = recordingSessions.get(body.profile);
        if (!session) return json(res, 409, { error: "Recorder chưa được bắt đầu" });
        let drained = await client.page(body.profile, "POST", "/evaluate", { script: recorderDrainScript({ stop: true }) });
        drained = drained?.result || drained || {};
        session.events.push(...(Array.isArray(drained.events) ? drained.events : []));
        recordingSessions.delete(body.profile);
        return json(res, 200, { active: false, profile: body.profile, events: session.events, steps: recordedEventsToSteps(session.events) });
      }

      // --- Static Web SPA ---
      if (req.method === "GET" || req.method === "HEAD") {
        if (pathname.includes("..")) return json(res, 400, { error: "Đường dẫn không hợp lệ" });
        const staticPath = pathname === "/" ? "/index.html" : pathname;
        const file = path.resolve(publicDir, `.${staticPath}`);
        if (file.startsWith(`${publicDir}${path.sep}`) && fs.existsSync(file) && fs.statSync(file).isFile()) {
          return sendFile(res, file, req.method);
        }
        if (!pathname.startsWith("/api/") && fs.existsSync(path.join(publicDir, "index.html"))) {
          return sendFile(res, path.join(publicDir, "index.html"), req.method);
        }
      }

      return json(res, 404, { error: "Không tìm thấy" });
    } catch (error) {
      const status = error.status >= 400 && error.status < 600 ? error.status
        : /không hợp lệ|không được|phải|tối đa|chưa có|Chọn profile|đang chạy|bị trùng|danh sách|Hết thời gian|bắt buộc|Cần ít nhất|nhãn|Social|block/i.test(error.message) ? 400 : 500;
      const payload = { ok: false, error: error.message };
      if (error.code) payload.code = error.code;
      if (Array.isArray(error.issues)) payload.issues = error.issues;
      return json(res, status, payload);
    }
  });

  server.autoflow = ctx;
  return server;
}

function runServer(options = {}) {
  const port = Number(options.port || appVersion.inforApp.port) || 3750;
  const host = options.host || appVersion.inforApp.host || "127.0.0.1";
  const server = createServer(options);
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      const addr = server.address();
      const actualPort = typeof addr === "object" && addr ? addr.port : port;
      console.log(`[AutoFlow] Server listening on http://${host}:${actualPort}`);
      resolve({ port: actualPort, host, server, ctx: server.autoflow });
    });
  });
}

module.exports = { createServer, createAppContext, runServer };
