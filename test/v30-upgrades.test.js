"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");

const { openDatabase } = require("../src/core/db");
const { CryptoVault } = require("../src/core/crypto-vault");
const { parseCron, cronMatches, nextCronRun, validateCron, cronWasDueSince } = require("../src/core/cron");
const { createZipBuffer, extractZipBuffer } = require("../src/core/zip-codec");
const { exportWorkspaceBackup, restoreWorkspaceBackup } = require("../src/core/backup");
const {
  pickBoxPoint, generateBezierPath, planHumanTyping, planHumanScroll
} = require("../src/engine/human-behavior");
const { ProxyManager } = require("../src/engine/proxy-manager");
const { ProxyBridge } = require("../src/engine/proxy-bridge");
const { PageController, matchUrlPattern } = require("../src/engine/page-controller");
const { ProxyStore, SettingsStore, ScheduleStore } = require("../src/core/app-data");
const { validateFlow } = require("../src/core/flow");
const { FlowRunner } = require("../src/core/runner");
const { FlowStore } = require("../src/core/store");
const { CrawlerStore, CrawlerEngine } = require("../src/core/crawler");
const { Scheduler } = require("../src/core/scheduler");
const { createServer, createAppContext } = require("../src/main/apiServer/server");

function tmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeMockPage() {
  const emitter = new EventEmitter();
  let closed = false;
  let interception = false;
  const mouseMoves = [];
  const clicks = [];
  const typed = [];
  const pressed = [];
  const wheels = [];

  const page = {
    isClosed: () => closed,
    url: () => "https://example.test/shop",
    title: async () => "Shop Test",
    goto: async () => {},
    close: async () => { closed = true; emitter.emit("close"); },
    on: (ev, fn) => emitter.on(ev, fn),
    once: (ev, fn) => emitter.once(ev, fn),
    off: (ev, fn) => emitter.off(ev, fn),
    emit: (ev, ...args) => emitter.emit(ev, ...args),
    setRequestInterception: async (val) => { interception = Boolean(val); },
    _getInterception: () => interception,
    evaluateOnNewDocument: async () => {},
    setUserAgent: async () => {},
    createCDPSession: async () => ({
      send: async () => ({ cookies: [] }),
      detach: async () => {}
    }),
    mouse: {
      move: async (x, y) => { mouseMoves.push({ x, y }); },
      click: async (x, y, opts) => { clicks.push({ x, y, opts }); },
      wheel: async (delta) => { wheels.push(delta); }
    },
    keyboard: {
      type: async (ch) => { typed.push(ch); },
      press: async (k) => { pressed.push(k); },
      down: async () => {},
      up: async () => {}
    },
    evaluate: async (fnOrStr, arg) => {
      const s = String(arg !== undefined ? arg : fnOrStr);
      if (s.includes("containerSelector")) {
        return [
          { _url: "https://example.test/shop", sku: "SKU-1", title: "Item A", price: "$10" },
          { _url: "https://example.test/shop", sku: "SKU-1", title: "Item A", price: "$10" },
          { _url: "https://example.test/shop", sku: "SKU-2", title: "Item B", price: "$20" }
        ];
      }
      return "ok";
    },
    _recorded: { mouseMoves, clicks, typed, pressed, wheels }
  };
  return page;
}

describe("AutoFlow v3.0 Core Modules (Offline Unit Tests)", () => {
  it("Cron Parser v3: ranges, steps, named days/months, Sunday 0/7, macros & nextCronRun", () => {
    assert.equal(validateCron("invalid cron").valid, false);
    assert.equal(validateCron("60 * * * *").valid, false);
    assert.equal(validateCron("*/15 9-17 * * MON-FRI").valid, true);
    assert.equal(validateCron("@daily").normalized, "0 0 * * *");

    // Mon 2026-06-01 09:30 matches */15 9-17 * JUN MON-FRI
    const mon = new Date(2026, 5, 1, 9, 30, 0); // June = 5 (0-indexed), June 1 2026 is Monday
    assert.equal(cronMatches("*/15 9-17 * JUN MON-FRI", mon), true);
    const sun = new Date(2026, 5, 7, 9, 30, 0); // Sunday
    assert.equal(cronMatches("*/15 9-17 * JUN MON-FRI", sun), false);
    assert.equal(cronMatches("30 9 * * 7", sun), true);
    assert.equal(cronMatches("30 9 * * 0", sun), true);

    // Step on range: 9-17/2 => 9,11,13,15,17
    assert.equal(cronMatches("0 11 * * *", new Date(2026, 5, 1, 11, 0, 0)), true);
    assert.equal(cronMatches("0 9-17/2 * * *", new Date(2026, 5, 1, 11, 0, 0)), true);
    assert.equal(cronMatches("0 9-17/2 * * *", new Date(2026, 5, 1, 12, 0, 0)), false);

    // nextCronRun skips accurately
    const next = nextCronRun("0 9-17/2 * * MON-FRI", new Date(2026, 5, 1, 9, 5, 0));
    assert.equal(next.getHours(), 11);
    assert.equal(next.getMinutes(), 0);

    // cronWasDueSince
    assert.equal(
      cronWasDueSince("0 10 * * *", new Date(2026, 5, 1, 9, 50, 0), new Date(2026, 5, 1, 10, 5, 0)),
      true
    );
    assert.equal(
      cronWasDueSince("0 10 * * *", new Date(2026, 5, 1, 10, 1, 0), new Date(2026, 5, 1, 10, 5, 0)),
      false
    );
    assert.ok(parseCron("1,15,30-45/5 * * * *").minute.has(35));
  });

  it("Human Behavior: Bézier trajectory, box random point, typing cadence + typos, inertial scroll", () => {
    // Deterministic PRNG
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const pt = pickBoxPoint({ x: 100, y: 200, width: 120, height: 40 }, { rng });
    assert.ok(pt.x >= 100 && pt.x <= 220);
    assert.ok(pt.y >= 200 && pt.y <= 240);

    const pathPts = generateBezierPath({ x: 10, y: 20 }, { x: 420, y: 310 }, { rng, overshoot: true });
    assert.ok(pathPts.length >= 12);
    const last = pathPts[pathPts.length - 1];
    assert.equal(last.x, 420);
    assert.equal(last.y, 310);

    const typing = planHumanTyping("Hello, AutoFlow!", { baseDelay: 60, typoRate: 0.15, rng });
    assert.ok(typing.some((e) => e.type === "backspace"), "expected at least one simulated typo correction");
    // Reconstruct final typed text to guarantee 100% accuracy despite typos!
    let buf = "";
    for (const ev of typing) {
      if (ev.type === "backspace") buf = buf.slice(0, -1);
      else buf += ev.char;
    }
    assert.equal(buf, "Hello, AutoFlow!");

    const scrollTicks = planHumanScroll(0, 600, { rng });
    assert.ok(scrollTicks.length >= 4);
    const sumY = scrollTicks.reduce((acc, t) => acc + t.deltaY, 0);
    assert.ok(Math.abs(sumY - 600) < 0.2);
  });

  it("ZIP Codec: roundtrips binary/text files, verifies CRC32, rejects path traversal", () => {
    const zip = createZipBuffer([
      { name: "manifest.json", data: JSON.stringify({ ok: true }) },
      { name: "nested/bin.dat", data: Buffer.from([0, 1, 2, 255, 128, 64]) }
    ]);
    const extracted = extractZipBuffer(zip);
    assert.equal(extracted.length, 2);
    assert.equal(extracted[0].name, "manifest.json");
    assert.deepEqual(JSON.parse(extracted[0].data.toString("utf8")), { ok: true });
    assert.deepEqual(extracted[1].data, Buffer.from([0, 1, 2, 255, 128, 64]));

    assert.throws(() => createZipBuffer([{ name: "../evil.txt", data: "x" }]), /path traversal/i);
    assert.throws(() => createZipBuffer([{ name: "/etc/passwd", data: "x" }]), /không an toàn/i);
  });

  it("CryptoVault: AES-256-GCM encrypt/decrypt, keyfile 0600, backward compat & encryptExistingDatabase", () => {
    const dir = tmpDir("autoflow-vault-");
    try {
      const db = openDatabase(dir);
      const vault = new CryptoVault({ dataDir: dir });
      assert.equal(vault.source, "keyfile");
      assert.ok(fs.existsSync(path.join(dir, ".autoflow.key")));

      const ct = vault.encrypt("http://user:s3cr3t@1.2.3.4:8080");
      assert.ok(vault.isEncrypted(ct));
      assert.notEqual(ct, vault.encrypt("http://user:s3cr3t@1.2.3.4:8080")); // random IV
      assert.equal(vault.decrypt(ct), "http://user:s3cr3t@1.2.3.4:8080");
      assert.equal(vault.decrypt("legacy-plaintext"), "legacy-plaintext"); // backward compatible

      // Insert legacy plaintext rows directly into SQLite
      db.prepare("INSERT INTO profiles(name, proxy) VALUES(?, ?)").run("legacy_p", "http://u:p@9.9.9.9:8080");
      db.prepare("INSERT INTO proxies(id, name, value) VALUES(?, ?, ?)").run("px1", "P1", "socks5://a:b@8.8.8.8:1080");
      db.prepare("INSERT INTO settings(key, value) VALUES(?, ?)").run("telegramBotToken", "123456:TOKEN");

      const before = vault.inspectDatabase(db);
      assert.equal(before.totalPlaintext, 3);

      const res = vault.encryptExistingDatabase(db);
      assert.equal(res.migrated, 3);
      assert.equal(res.status.totalPlaintext, 0);
      assert.equal(res.status.totalEncrypted, 3);

      // Stores transparently decrypt values
      const proxyStore = new ProxyStore(db, { vault });
      assert.equal(proxyStore.all()[0].value, "socks5://a:b@8.8.8.8:1080");
      const settingsStore = new SettingsStore(db, { vault });
      assert.equal(settingsStore.raw().telegramBotToken, "123456:TOKEN");
      db.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("ProxyManager & ProxyBridge.setUpstream: health check, circuit breaker cooldown & hot-swap", async () => {
    const dir = tmpDir("autoflow-pxmgr-");
    try {
      const db = openDatabase(dir);
      const store = new ProxyStore(db);
      const p1 = store.put({ name: "Fast", value: "http://198.51.100.1:8080" });
      const p2 = store.put({ name: "Slow", value: "http://198.51.100.2:8080" });
      const p3 = store.put({ name: "Dead", value: "http://198.51.100.3:8080" });

      const mgr = new ProxyManager({
        proxyStore: store,
        failThreshold: 2,
        checker: async (val) => {
          if (val.includes("100.1")) return { ok: true, latency_ms: 90, ip: "198.51.100.1", country_code: "US" };
          if (val.includes("100.2")) return { ok: true, latency_ms: 4200, ip: "198.51.100.2", country_code: "DE" };
          return { ok: false, error: "ETIMEDOUT" };
        }
      });

      const report = await mgr.checkAll();
      assert.equal(report.total, 3);
      assert.equal(report.healthy, 1);
      assert.equal(report.degraded, 2); // p2 slow + p3 1st fail

      // Second failure trips circuit breaker on p3 -> dead + cooldown
      mgr.reportFailure(p3.id, "Connection refused");
      const all = store.all();
      const deadP3 = all.find((x) => x.id === p3.id);
      assert.equal(deadP3.status, "dead");
      assert.ok(deadP3.disabledUntil);

      const best = mgr.pickNext({ strategy: "lowest-latency" });
      assert.equal(best.id, p1.id);
      const next = mgr.pickNext({ excludeValues: [p1.value], strategy: "lowest-latency" });
      assert.equal(next.id, p2.id);

      // ProxyBridge hot-swap upstream without restart
      const bridge = new ProxyBridge("http://u1:p1@198.51.100.1:8080");
      assert.equal(bridge.proxy.host, "198.51.100.1");
      bridge.setUpstream("http://u2:p2@198.51.100.2:8080");
      assert.equal(bridge.proxy.host, "198.51.100.2");
      assert.equal(bridge.rotations, 1);
      db.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("Workflow Engine: Sub-workflow I/O + anti-recursion guard, Catch error branch + throw_error, Network Sniffer & Resource Blocker", async () => {
    const dir = tmpDir("autoflow-wf30-");
    try {
      const db = openDatabase(dir);
      const flowStore = new FlowStore(db);
      const mockPage = makeMockPage();
      const mockBrowser = {
        pages: async () => [mockPage],
        newPage: async () => mockPage,
        userAgent: async () => "Chrome/142"
      };
      const controller = new PageController(mockBrowser, mockPage);
      const fakeClient = {
        status: async () => ({ is_running: true }),
        launch: async () => ({ success: true }),
        stop: async () => ({ success: true }),
        page: async (_prof, method, route, body, signal) => controller.dispatchRoute(method, route, body, signal)
      };

      const runner = new FlowRunner(fakeClient, { filesRoot: dir });
      runner.setFlowResolver((id) => flowStore.get(id));

      // 1. Sub-workflow with inputMapping, isolateVariables & outputMapping
      const childFlow = flowStore.put({
        name: "Child Double",
        steps: [
          { id: "c1", type: "js_code", code: "const n = Number(RefData('variables','num')) || 0; SetVariable('doubled', n * 2); SetVariable('secretLocal', 'keep-isolated');" }
        ]
      });
      const parentFlow = flowStore.put({
        name: "Parent Caller",
        variables: { base: 21, parentOnly: "stay" },
        steps: [
          {
            id: "p1",
            type: "execute_workflow",
            workflowId: childFlow.id,
            isolateVariables: true,
            inputMapping: JSON.stringify({ num: "{{variables.base}}" }),
            outputMapping: JSON.stringify({ doubled: "answer" }),
            assignVariable: true,
            variableName: "childOut"
          }
        ]
      });

      const run1 = runner.start(parentFlow, "default");
      while (run1.status === "running") await new Promise((r) => setTimeout(r, 15));
      assert.equal(run1.status, "success");
      assert.equal(run1.variables.answer, 42);
      assert.equal(run1.variables.parentOnly, "stay");
      assert.equal(run1.variables.secretLocal, undefined);
      assert.equal(run1.variables.childOut.doubled, 42);

      // 2. Anti-recursion guard (A -> B -> A cycle detected immediately)
      const flowA = flowStore.put({ name: "Rec A", steps: [{ id: "a1", type: "log", message: "init" }] });
      const flowB = flowStore.put({ name: "Rec B", steps: [{ id: "b1", type: "execute_workflow", workflowId: flowA.id }] });
      const flowAUpdated = flowStore.put({ name: "Rec A", steps: [{ id: "a1", type: "execute_workflow", workflowId: flowB.id }] }, flowA.id);
      const runRec = runner.start(flowAUpdated, "default");
      while (runRec.status === "running") await new Promise((r) => setTimeout(r, 15));
      assert.equal(runRec.status, "error");
      assert.match(runRec.error, /đệ quy/i);

      // 3. Error Branch (Catch port) + throw_error
      const catchFlow = flowStore.put(validateFlow({
        name: "Try Catch Flow",
        steps: [
          { id: "s1", type: "throw_error", message: "Quota exceeded 429", enableErrorBranch: true, errorVariable: "caughtErr" },
          { id: "s2", type: "set_variable", variableName: "pathTaken", value: "normal" },
          { id: "s3", type: "set_variable", variableName: "pathTaken", value: "recovered: {{variables.$lastError.message}}" }
        ],
        connections: [
          { from: "start", to: "s1", handle: "out" },
          { from: "s1", to: "s2", handle: "out" },
          { from: "s1", to: "s3", handle: "error" },
          { from: "s2", to: "end", handle: "out" },
          { from: "s3", to: "end", handle: "out" }
        ]
      }));
      const runCatch = runner.start(catchFlow, "default");
      while (runCatch.status === "running") await new Promise((r) => setTimeout(r, 15));
      assert.equal(runCatch.status, "success");
      assert.equal(runCatch.variables.pathTaken, "recovered: Quota exceeded 429");
      assert.equal(runCatch.variables.caughtErr.stepId, "s1");

      // 4. Resource Blocker + Network Sniffer + wait_response
      assert.equal(matchUrlPattern("https://shop.test/api/v2/items?p=1", "/api/v2/items"), true);
      assert.equal(matchUrlPattern("https://cdn.test/track.js", "*track*"), true);

      const blk = await controller.setResourceBlock({ enabled: true, resourceTypes: ["image", "font"], urlPatterns: ["*tracker*"] });
      assert.equal(blk.enabled, true);
      assert.equal(mockPage._getInterception(), true);

      let aborted = false;
      let continued = false;
      mockPage.emit("request", {
        resourceType: () => "image",
        url: () => "https://example.test/pic.png",
        abort: async () => { aborted = true; },
        continue: async () => { continued = true; }
      });
      assert.equal(aborted, true);
      assert.equal(continued, false);

      await controller.startNetworkCapture({ urlPattern: "/api/items", resourceTypes: ["xhr", "fetch"], clear: true });
      mockPage.emit("response", {
        url: () => "https://example.test/api/items?page=1",
        status: () => 200,
        headers: () => ({ "content-type": "application/json" }),
        request: () => ({ method: () => "GET", resourceType: () => "fetch" }),
        text: async () => JSON.stringify({ data: { items: [{ id: 1, name: "Phone" }] } })
      });
      await new Promise((r) => setTimeout(r, 20));
      const captured = controller.getNetworkCapture();
      assert.equal(captured.count, 1);
      assert.equal(captured.entries[0].json.data.items[0].name, "Phone");

      // wait_response resolves on matching response
      const waitPromise = controller.waitForResponse({ urlPattern: "/api/order", method: "POST", statusCode: 201, timeout: 2000 });
      setTimeout(() => {
        mockPage.emit("response", {
          url: () => "https://example.test/api/order",
          status: () => 201,
          headers: () => ({ "content-type": "application/json" }),
          request: () => ({ method: () => "POST", resourceType: () => "fetch" }),
          text: async () => JSON.stringify({ orderId: "ORD-99" })
        });
      }, 25);
      const waited = await waitPromise;
      assert.equal(waited.json.orderId, "ORD-99");

      db.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("Crawler Deduplication (across runs + diff), API Capture & Scheduled Crawler", async () => {
    const dir = tmpDir("autoflow-crawl30-");
    try {
      const db = openDatabase(dir);
      const mockPage = makeMockPage();
      const controller = new PageController({ pages: async () => [mockPage], newPage: async () => mockPage }, mockPage);
      const fakeClient = {
        status: async () => ({ is_running: true }),
        launch: async () => ({ success: true }),
        stop: async () => ({ success: true }),
        page: async (_p, m, r, b, s) => controller.dispatchRoute(m, r, b, s)
      };

      const crawlerStore = new CrawlerStore(db);
      const crawlerEngine = new CrawlerEngine({ client: fakeClient, crawlerStore });
      const scheduleStore = new ScheduleStore(db);
      const flowStore = new FlowStore(db);
      const scheduler = new Scheduler({ scheduleStore, flowStore, runner: null, crawlerStore, crawlerEngine });

      const crawler = crawlerStore.save({
        name: "Dedupe Shop",
        config: {
          startUrls: ["https://example.test/shop"],
          extractor: {
            containerSelector: ".card",
            fields: [{ name: "sku", selector: ".sku", type: "text" }, { name: "price", selector: ".price", type: "text" }]
          },
          dedupe: { enabled: true, keyFields: ["sku"], mode: "notify_changes", persistAcrossRuns: true, notifyOnNewItems: true },
          rateLimit: { delayMs: 0 }
        }
      });

      // Run 1: 3 raw rows (SKU-1 duplicated in page + SKU-2) => 2 unique kept, 1 duplicate skipped
      const r1Start = crawlerEngine.start(crawler.id);
      let r1;
      for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 20));
        r1 = crawlerStore.getRun(r1Start.id);
        if (r1.status !== "running") break;
      }
      assert.equal(r1.status, "success");
      assert.equal(r1.itemsCount, 2);
      assert.equal(r1.duplicateCount, 1);
      assert.equal(r1.items[0]._diff, "new");

      // Run 2 via Scheduler (targetType: 'crawler'): same data => 0 new, 3 duplicates skipped!
      const sched = scheduleStore.put({
        name: "Hourly Crawl",
        targetType: "crawler",
        crawlerId: crawler.id,
        kind: "cron",
        cron: "0 * * * *"
      });
      assert.ok(sched.nextRunAt);
      const job = scheduler.runNow(sched.id);
      let r2;
      for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 20));
        r2 = crawlerStore.getRun(job.id);
        if (r2.status !== "running") break;
      }
      scheduler.reconcile();
      assert.equal(r2.status, "success");
      assert.equal(r2.itemsCount, 0);
      assert.equal(r2.duplicateCount, 3);
      assert.equal(scheduleStore.get(sched.id).lastStatus, "success");

      // Clear seen resets dedupe memory
      assert.equal(crawlerStore.clearSeen(crawler.id), 2);
      assert.equal(crawlerStore.countSeen(crawler.id), 0);
      db.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("Workspace Backup & Restore (.zip): full live SQLite + profile meta + files snapshot", async () => {
    const dirA = tmpDir("autoflow-bk-a-");
    const dirB = tmpDir("autoflow-bk-b-");
    try {
      const ctxA = createAppContext({ dataDir: dirA });
      ctxA.store.put({ name: "Backup Flow", steps: [{ id: "s1", type: "log", message: "hello" }] });
      ctxA.proxies.put({ name: "MyProxy", value: "http://u:p@198.51.100.50:8080" });
      fs.writeFileSync(path.join(ctxA.filesRoot, "sample.txt"), "autoflow-v3-data", "utf8");
      const profDir = path.join(dirA, "profiles", "default");
      fs.mkdirSync(profDir, { recursive: true });
      fs.writeFileSync(path.join(profDir, "tabs.json"), JSON.stringify({ urls: ["https://example.com"] }), "utf8");

      const exported = await exportWorkspaceBackup({
        db: ctxA.db,
        dataDir: dirA,
        filesRoot: ctxA.filesRoot,
        includeFiles: true,
        includeProfileMeta: true
      });
      assert.ok(Buffer.isBuffer(exported.buffer) && exported.buffer.length > 200);
      assert.equal(exported.manifest.format, "autoflow-backup");
      assert.equal(exported.manifest.contents.filesCount, 1);

      // Restore into a fresh workspace B (sharing same key or plaintext)
      const ctxB = createAppContext({ dataDir: dirB, vault: ctxA.vault });
      assert.equal(ctxB.store.all().length, 0);
      const restored = await restoreWorkspaceBackup({
        buffer: exported.buffer,
        db: ctxB.db,
        dataDir: dirB,
        filesRoot: ctxB.filesRoot,
        client: ctxB.client
      });
      assert.equal(restored.ok, true);
      assert.ok(fs.existsSync(restored.safetyBackupPath));
      assert.equal(ctxB.store.all().length, 1);
      assert.equal(ctxB.store.all()[0].name, "Backup Flow");
      assert.equal(ctxB.proxies.all()[0].value, "http://u:p@198.51.100.50:8080");
      assert.equal(fs.readFileSync(path.join(ctxB.filesRoot, "sample.txt"), "utf8"), "autoflow-v3-data");
      assert.ok(fs.existsSync(path.join(dirB, "profiles", "default", "tabs.json")));

      ctxA.db.close();
      ctxB.db.close();
    } finally {
      fs.rmSync(dirA, { recursive: true, force: true });
      fs.rmSync(dirB, { recursive: true, force: true });
    }
  });
});

describe("AutoFlow v3.0 HTTP Server Integration (Webhooks, Vault, Backup, Cron, Proxy Rotate)", () => {
  const dir = tmpDir("autoflow-v30-http-");
  let server;
  let baseUrl;

  async function req(method, p, body, extraHeaders = {}) {
    const isBuf = Buffer.isBuffer(body);
    const headers = { ...extraHeaders };
    if (body !== undefined && !isBuf && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    const res = await fetch(`${baseUrl}${p}`, {
      method,
      headers,
      body: body === undefined ? undefined : (isBuf ? body : (typeof body === "string" ? body : JSON.stringify(body)))
    });
    const buf = Buffer.from(await res.arrayBuffer());
    const text = buf.toString("utf8");
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, text, buffer: buf, headers: res.headers };
  }

  before(async () => {
    const connector = async () => {
      const page = makeMockPage();
      return {
        page,
        browser: {
          userAgent: async () => "Mozilla/5.0 Chrome/142.0.0.0 Safari/537.36",
          pages: async () => [page],
          newPage: async () => page,
          on: () => {},
          close: async () => {}
        }
      };
    };

    server = createServer({
      dataDir: dir,
      autoScheduler: false,
      connector,
      geoLookup: async () => ({ ip: "198.51.100.2", country_code: "US", country: "USA", timezone: "America/New_York" }),
      proxyChecker: async (val) => ({ ok: !val.includes("dead"), latency_ms: 85, ip: "198.51.100.9", country_code: "US" })
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await server.autoflow.client.stopAll().catch(() => {});
    await new Promise((r) => server.close(r));
    server.autoflow.db.close();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });

  it("Inbound Webhook Triggers: CRUD, HMAC-SHA256 & Secret auth, 401 reject, sync waitForResult & logs", async () => {
    const flow = await req("POST", "/api/flows", {
      name: "Hook Echo Flow",
      steps: [
        { id: "s1", type: "set_variable", variableName: "echoOrder", value: "{{variables.webhook.body.orderId}}" }
      ]
    });
    assert.equal(flow.status, 201);

    const created = await req("POST", "/api/webhooks", {
      name: "Order Trigger",
      slug: "order-hook",
      targetType: "flow",
      targetId: flow.json.id,
      profiles: ["default"],
      waitForResult: true
    });
    assert.equal(created.status, 201);
    assert.ok(created.json.secret && created.json.secret.startsWith("afh_"));

    // Unauthorized request rejected (401)
    const bad = await req("POST", "/api/hooks/order-hook", { orderId: "NOPE" }, { "X-AutoFlow-Secret": "wrong" });
    assert.equal(bad.status, 401);

    // Valid HMAC-SHA256 signature executes sync and returns variables
    const rawPayload = JSON.stringify({ orderId: "ORD-2026" });
    const sig = crypto.createHmac("sha256", created.json.secret).update(rawPayload, "utf8").digest("hex");
    const good = await req("POST", "/api/hooks/order-hook", rawPayload, {
      "Content-Type": "application/json",
      "X-AutoFlow-Signature": `sha256=${sig}`
    });
    assert.equal(good.status, 200);
    assert.equal(good.json.ok, true);
    assert.equal(good.json.status, "success");
    assert.equal(good.json.variables.echoOrder, "ORD-2026");

    // Check logs & rotate secret
    const logs = await req("GET", `/api/webhooks/${created.json.id}/logs`);
    assert.equal(logs.status, 200);
    assert.ok(logs.json.logs.length >= 2);

    const rotated = await req("POST", `/api/webhooks/${created.json.id}/rotate-secret`);
    assert.equal(rotated.status, 200);
    assert.notEqual(rotated.json.secret, created.json.secret);
  });

  it("Security Vault, Cron Validate, Proxy Check-All, Hot-Rotate & Backup Export/Restore HTTP endpoints", async () => {
    const cronOk = await req("POST", "/api/cron/validate", { cron: "*/10 9-17 * * MON-FRI" });
    assert.equal(cronOk.status, 200);
    assert.equal(cronOk.json.valid, true);
    assert.ok(cronOk.json.nextRunAt);

    await req("POST", "/api/proxies", { name: "Good1", value: "http://u:p@198.51.100.10:8080" });
    await req("POST", "/api/proxies", { name: "Good2", value: "http://u:p@198.51.100.11:8080" });
    const checkAll = await req("POST", "/api/proxies/check-all", {});
    assert.equal(checkAll.status, 200);
    assert.equal(checkAll.json.healthy, 2);

    const rot = await req("POST", "/api/profiles/default/rotate-proxy", {});
    assert.equal(rot.status, 200);
    assert.equal(rot.json.ok, true);

    const vaultSt = await req("GET", "/api/security/vault-status");
    assert.equal(vaultSt.status, 200);
    assert.equal(vaultSt.json.algorithm, "aes-256-gcm");
    assert.equal(vaultSt.json.totalPlaintext, 0);

    const exported = await req("GET", "/api/backup/export?includeFiles=1");
    assert.equal(exported.status, 200);
    assert.equal(exported.headers.get("content-type"), "application/zip");
    assert.ok(exported.buffer.length > 200);

    const restored = await req("POST", "/api/backup/restore", exported.buffer, { "Content-Type": "application/zip" });
    assert.equal(restored.status, 200);
    assert.equal(restored.json.ok, true);
  });
});
