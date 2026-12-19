"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { createServer } = require("../src/main/apiServer/server");

function createMockConnector() {
  return async () => {
    const listeners = new Map();
    let closed = false;
    const mockPage = {
      _url: "about:blank",
      isClosed: () => closed,
      url: () => mockPage._url,
      title: async () => "AutoFlow Mock Page",
      goto: async (u) => { mockPage._url = u; },
      close: async () => { closed = true; },
      evaluateOnNewDocument: async () => {},
      setUserAgent: async () => {},
      createCDPSession: async () => ({
        send: async () => ({ cookies: [] }),
        detach: async () => {}
      }),
      evaluate: async () => ({ ok: true }),
      screenshot: async () => Buffer.from("PNG"),
      once: () => {},
      off: () => {}
    };
    const browser = {
      pages: async () => (closed ? [] : [mockPage]),
      newPage: async () => mockPage,
      on: (ev, cb) => listeners.set(ev, cb),
      close: async () => { closed = true; const fn = listeners.get("disconnected"); if (fn) fn(); }
    };
    return { browser, page: mockPage };
  };
}

describe("AutoFlow Unified HTTP Server (Studio + Developer v2 + Legacy v1)", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "autoflow-http-"));
  let server;
  let baseUrl;

  before(async () => {
    server = createServer({
      dataDir: tmpDir,
      autoScheduler: false,
      connector: createMockConnector()
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await server.autoflow.client.stopAll();
    await new Promise((resolve) => server.close(resolve));
    server.autoflow.db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  async function req(p, method = "GET", body) {
    const res = await fetch(`${baseUrl}${p}`, {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let data = text;
    try { data = JSON.parse(text); } catch {}
    return { status: res.status, data, contentType: res.headers.get("content-type") || "" };
  }

  it("serves SPA routes and health/legacy status", async () => {
    const h = await req("/api/health");
    assert.equal(h.status, 200);
    assert.equal(h.data.connected, true);
    assert.equal(h.data.engine.engine, "local-chrome");

    const st = await req("/api/status");
    assert.equal(st.status, 200);
    assert.equal(st.data.success, true);

    const spa = await req("/profiles");
    assert.equal(spa.status, 200);
    assert.ok(spa.data.includes("AutoFlow"));

    const docs = await req("/api-docs");
    assert.equal(docs.status, 200);
    assert.ok(docs.data.includes("AutoFlow Local Developer API"));
  });

  it("manages profiles, social accounts, proxies, storage, extensions & social guard", async () => {
    const created = await req("/api/profiles", "POST", { name: "FB_01", os_type: "windows", locale: "vi-VN", socialEnabled: true });
    assert.equal(created.status, 201);
    assert.equal(created.data.name, "FB_01");

    const socialUpdate = await req("/api/profiles/FB_01/social-accounts", "PUT", {
      common: { email: "fb01@example.com", full_name: "Nguyen A" },
      accounts: { facebook: { status: "created", username: "fb.01" } }
    });
    assert.equal(socialUpdate.status, 200);
    assert.equal(socialUpdate.data.accounts.facebook.status, "created");

    const flowRes = await req("/api/flows", "POST", {
      name: "FB Poster",
      socialLabels: ["facebook"],
      steps: [{ id: "l1", type: "log", message: "{{social.facebook.username}} / {{common.email}}" }]
    });
    assert.equal(flowRes.status, 201);

    // Profile with facebook=not_created must be rejected by social guard
    await req("/api/profiles", "POST", { name: "FB_Unready", socialEnabled: true });
    const blocked = await req(`/api/flows/${flowRes.data.id}/run`, "POST", { profile: "FB_Unready" });
    assert.equal(blocked.status, 400);
    assert.equal(blocked.data.code, "social_label_mismatch");

    // Ready profile runs and succeeds
    const started = await req(`/api/flows/${flowRes.data.id}/run`, "POST", { profile: "FB_01" });
    assert.equal(started.status, 202);
    await new Promise((r) => setTimeout(r, 150));
    const runInfo = await req(`/api/runs/${started.data.id}`);
    assert.equal(runInfo.data.status, "success");
    assert.equal(runInfo.data.entries[0].result.message, "fb.01 / fb01@example.com");

    // Proxy, Storage, Extension CRUD
    const px = await req("/api/proxies", "POST", { name: "VN Proxy", value: "http://198.51.100.2:8080" });
    assert.equal(px.status, 201);
    const tbl = await req("/api/storage", "POST", { name: "Urls", rows: [{ url: "https://example.com" }] });
    assert.equal(tbl.status, 201);
    const ext = await req("/api/extensions", "POST", { name: "TestExt", path: "/tmp/ext" });
    assert.equal(ext.status, 201);
    const assigned = await req("/api/extensions/assign", "POST", { profile: "FB_01", extensionIds: [ext.data.id] });
    assert.equal(assigned.data.extensions.length, 1);
  });

  it("supports Developer API v2 and AutoFlow v1 backward compatibility", async () => {
    const v2 = await req("/api/v2/status");
    assert.equal(v2.status, 200);
    assert.equal(v2.data.service, "autoflow");

    const v2p = await req("/api/v2/profiles");
    assert.equal(v2p.status, 200);
    assert.ok(v2p.data.data.some((p) => p.name === "default"));

    // Legacy /api/browser/* works on default profile
    const launch = await req("/api/browser/launch", "POST", { headless: true });
    assert.equal(launch.status, 200);
    assert.equal(launch.data.ok, true);

    const status = await req("/api/browser/status");
    assert.equal(status.data.browserRunning, true);

    const close = await req("/api/browser/close", "POST", {});
    assert.equal(close.data.ok, true);

    // Stored flows appear in /api/v2/scripts and webhook /api/scripts/execute/:flowId works!
    const simple = await req("/api/flows", "POST", {
      name: "Webhook Test",
      steps: [{ id: "w1", type: "log", message: "req={{variables.request_id}}" }]
    });
    const scripts = await req("/api/v2/scripts");
    assert.ok(scripts.data.data.some((s) => s.id === simple.data.id));

    const exec = await req(`/api/scripts/execute/${simple.data.id}`, "POST", {
      closeBrowser: true,
      parameters: { request_id: "req-123" }
    });
    assert.equal(exec.status, 200);
    assert.equal(exec.data.ok, true);

    const missing = await req("/api/scripts/execute/nonexistent-flow", "POST", {});
    assert.equal(missing.status, 404);
  });
});
