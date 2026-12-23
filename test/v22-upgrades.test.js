"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");

const { createServer } = require("../src/main/apiServer/server");
const { exportCrawlerItems } = require("../src/core/crawler");
const { listTemplates } = require("../src/core/templates");

function tmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe("AutoFlow v2.2 Upgrades (All 4 Pillars)", () => {
  const dir = tmpDir("autoflow-v22-");
  let server;
  let baseUrl;
  let webhookServer;
  const webhookHits = [];
  const tileBounds = [];

  async function req(method, p, body) {
    const res = await fetch(`${baseUrl}${p}`, {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, text, headers: res.headers };
  }

  before(async () => {
    webhookServer = http.createServer(async (r, res) => {
      let raw = "";
      for await (const c of r) raw += c;
      webhookHits.push(JSON.parse(raw || "{}"));
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end('{"ok":true}');
    });
    await new Promise((r) => webhookServer.listen(0, "127.0.0.1", r));

    let evalCount = 0;
    const connector = async () => {
      let closed = false;
      const listeners = new Map();
      const page = {
        isClosed: () => closed,
        url: () => "https://books.toscrape.com/",
        title: async () => "Books",
        goto: async () => {},
        close: async () => { closed = true; },
        evaluateOnNewDocument: async () => {},
        setUserAgent: async () => {},
        once: () => {},
        off: () => {},
        createCDPSession: async () => ({
          send: async (method, params) => {
            if (method === "Browser.getWindowForTarget") return { windowId: 42 };
            if (method === "Browser.setWindowBounds") { tileBounds.push(params); return {}; }
            return { cookies: [] };
          },
          detach: async () => {}
        }),
        evaluate: async (fnOrStr, arg) => {
          const s = String(arg !== undefined ? arg : fnOrStr);
          if (s.includes("window.__afPicker")) {
            if (s.includes("AutoFlow Picker")) return { ok: true };
            return { active: false, picked: { css: "h1.title", xpath: "/html[1]/body[1]/h1[1]", tag: "h1", text: "Hello" }, cancelled: false };
          }
          if (s.includes("containerSelector")) {
            evalCount++;
            return [{ _url: "https://books.toscrape.com/", title: `Book ${evalCount}`, price: "$10" }];
          }
          return "ok";
        }
      };
      return {
        page,
        browser: {
          userAgent: async () => "Mozilla/5.0 Chrome/142.0.0.0 Safari/537.36",
          pages: async () => (closed ? [] : [page]),
          newPage: async () => page,
          on: (ev, cb) => listeners.set(ev, cb),
          close: async () => { closed = true; listeners.get("disconnected")?.(); }
        }
      };
    };

    server = createServer({
      dataDir: dir,
      autoScheduler: false,
      connector,
      geoLookup: async () => ({ ip: "198.51.100.2", country_code: "US", country: "USA", timezone: "America/New_York" })
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await server.autoflow.client.stopAll().catch(() => {});
    await new Promise((r) => server.close(r));
    await new Promise((r) => webhookServer.close(r));
    server.autoflow.db.close();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });

  it("Pillar 1: Profile tags, import/export, bulk proxy pool, bulk IP check, and window tiling", async () => {
    // Add proxies to pool
    await req("POST", "/api/proxies", { name: "PX1", value: "http://198.51.100.10:8080" });
    await req("POST", "/api/proxies", { name: "PX2", value: "http://198.51.100.11:8080" });

    // Bulk import profiles with tags
    const imp = await req("POST", "/api/profiles/import", {
      profiles: [
        { name: "acc_a", tags: "team-1, vip" },
        { name: "acc_b", tags: ["team-2"] }
      ]
    });
    assert.equal(imp.status, 200);
    assert.deepEqual(imp.json.created.sort(), ["acc_a", "acc_b"]);

    // Bulk assign proxy pool
    const assigned = await req("POST", "/api/profiles/bulk-assign-proxy", {
      profiles: ["acc_a", "acc_b"],
      strategy: "unused-first"
    });
    assert.equal(assigned.status, 200);
    assert.equal(assigned.json.count, 2);

    // Bulk tags add
    const tagged = await req("POST", "/api/profiles/bulk-tags", {
      profiles: ["acc_a", "acc_b"],
      mode: "add",
      tags: "batch-x"
    });
    assert.equal(tagged.status, 200);

    // Export profiles
    const exp = await req("GET", "/api/profiles/export");
    const accA = exp.json.profiles.find((p) => p.name === "acc_a");
    assert.ok(accA.tags.includes("batch-x"));
    assert.ok(accA.proxy.includes("198.51.100."));

    // Bulk IP check
    const ipRes = await req("POST", "/api/profiles/bulk-ip-check", { profiles: ["acc_a", "acc_b"] });
    assert.equal(ipRes.status, 200);
    assert.equal(ipRes.json.results.length, 2);
    assert.equal(ipRes.json.results[0].effective_timezone, "America/New_York");

    // Launch + Tile windows
    await req("POST", "/api/profiles/acc_a/launch", {});
    const tiled = await req("POST", "/api/profiles/tile", { screenWidth: 1600, screenHeight: 900 });
    assert.equal(tiled.status, 200);
    assert.equal(tiled.json.count, 1);
    assert.ok(tileBounds.length >= 1);
  });

  it("Pillar 2: Workflow templates, direct step test, per-node retry & continueOnError, and Visual Picker", async () => {
    const tpls = await req("GET", "/api/templates");
    assert.equal(tpls.status, 200);
    assert.equal(tpls.json.templates.length, listTemplates().length);

    const used = await req("POST", `/api/templates/${tpls.json.templates[0].id}/use`, { name: "From Template" });
    assert.equal(used.status, 201);
    assert.equal(used.json.name, "From Template");
    assert.ok(used.json.steps.length >= 3);

    // Direct test step (js_code)
    const tested = await req("POST", "/api/flows/test-step", {
      profile: "acc_a",
      step: { type: "js_code", code: "SetVariable('x', 42); return 42;" }
    });
    assert.equal(tested.status, 200);
    assert.equal(tested.json.ok, true);
    assert.equal(tested.json.variables.x, 42);

    // Per-node retry + continueOnError in a flow
    const saved = await req("POST", "/api/flows", {
      name: "Retry Test",
      steps: [
        { id: "s1", type: "js_code", code: "throw new Error('boom');", stepRetryCount: 1, stepRetryDelayMs: 10, continueOnError: true },
        { id: "s2", type: "set_variable", variableName: "afterErr", value: "ok" }
      ],
      edges: [
        { id: "e0", from: "start", fromPort: "out", to: "s1" },
        { id: "e1", from: "s1", fromPort: "out", to: "s2" }
      ]
    });
    assert.equal(saved.status, 201);
    const runStart = await req("POST", `/api/flows/${saved.json.id}/run`, { profile: "acc_a" });
    assert.equal(runStart.status, 202);
    let runState;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 40));
      runState = (await req("GET", `/api/runs/${runStart.json.id}`)).json;
      if (runState.status !== "running") break;
    }
    assert.equal(runState.status, "success");
    assert.equal(runState.entries[0].continuedOnError, true);
    assert.equal(runState.entries[0].retries, 1);
    assert.equal(runState.variables.afterErr, "ok");

    // Visual Element Picker
    const ps = await req("POST", "/api/picker/start", { profile: "acc_a" });
    assert.equal(ps.status, 200);
    const pr = await req("GET", "/api/picker/result?profile=acc_a");
    assert.equal(pr.status, 200);
    assert.equal(pr.json.picked.css, "h1.title");
  });

  it("Pillar 3: Visual Crawler Studio (save, run, storage save, CSV/JSON/XLSX export)", async () => {
    const created = await req("POST", "/api/crawlers", {
      name: "Books Crawl",
      config: {
        startUrls: ["https://books.toscrape.com/"],
        storageTable: "CrawledBooks",
        extractor: {
          containerSelector: "article.product_pod",
          fields: [{ name: "title", selector: "h3 a", type: "text" }]
        },
        pagination: { mode: "url_param", paramName: "page", maxPages: 2, delayMs: 10 },
        pool: { profiles: ["acc_a"], concurrency: 1 },
        rateLimit: { delayMs: 10 }
      }
    });
    assert.equal(created.status, 201);
    const started = await req("POST", `/api/crawlers/${created.json.id}/run`, {});
    assert.equal(started.status, 202);

    let run;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 50));
      run = (await req("GET", `/api/crawler-runs/${started.json.id}`)).json;
      if (run.status !== "running") break;
    }
    assert.equal(run.status, "success");
    assert.equal(run.pagesCrawled, 2);
    assert.equal(run.itemsCount, 2);

    const csv = await req("GET", `/api/crawler-runs/${run.id}/export?format=csv`);
    assert.equal(csv.status, 200);
    assert.ok(csv.text.includes("Book 1"));

    const xlsx = exportCrawlerItems(run.items, "xlsx");
    assert.ok(Buffer.isBuffer(xlsx.buffer) && xlsx.buffer.length > 50);
  });

  it("Pillar 4: Dashboard Analytics summary & Webhook Notifications", async () => {
    const summary = await req("GET", "/api/analytics/summary");
    assert.equal(summary.status, 200);
    assert.ok(summary.json.kpis.profilesTotal >= 2);
    assert.ok(summary.json.kpis.crawlersTotal >= 1);
    assert.equal(summary.json.daily.length, 7);

    // Configure generic webhook and test
    const whUrl = `http://127.0.0.1:${webhookServer.address().port}/hook`;
    const putSet = await req("PUT", "/api/settings", {
      webhookUrl: whUrl,
      autoRecoverCrash: true,
      notifyOnSuccess: true
    });
    assert.equal(putSet.status, 200);
    assert.equal(putSet.json.autoRecoverCrash, true);

    const testNotif = await req("POST", "/api/notifications/test", {});
    assert.equal(testNotif.status, 200);
    assert.equal(testNotif.json.ok, true);
    assert.ok(webhookHits.length >= 1);
    assert.equal(webhookHits[0].source, "AutoFlow");
  });
});
