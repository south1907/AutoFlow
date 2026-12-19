"use strict";

const { describe, it, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");

const { parseProxy, maskProxy } = require("../src/engine/proxy");
const { ProxyBridge } = require("../src/engine/proxy-bridge");
const { validateProfileName, generateFingerprint, loadOrCreateFingerprint, resetFingerprint } = require("../src/engine/fingerprint");
const { parseSelector } = require("../src/engine/selector");
const { openDatabase } = require("../src/core/db");
const { LocalBrowserEngine, cookiesToNetscape, parseCookiesInput } = require("../src/engine/local-browser-engine");

describe("Proxy parser", () => {
  it("parses all standard formats", () => {
    const a = parseProxy("http://alice:s3cr3t@198.51.100.10:8080");
    assert.equal(a.scheme, "http");
    assert.equal(a.host, "198.51.100.10");
    assert.equal(a.port, 8080);
    assert.equal(a.username, "alice");
    assert.equal(a.password, "s3cr3t");
    assert.equal(a.hasAuth, true);
    assert.equal(maskProxy(a.raw), "http://alice:***@198.51.100.10:8080");

    const b = parseProxy("203.0.113.5:3128:bob:pass:word");
    assert.equal(b.scheme, "http");
    assert.equal(b.host, "203.0.113.5");
    assert.equal(b.port, 3128);
    assert.equal(b.username, "bob");
    assert.equal(b.password, "pass:word");

    const c = parseProxy("socks5://user:pw@192.0.2.1:1080");
    assert.equal(c.scheme, "socks5");
    assert.equal(c.port, 1080);
    assert.equal(c.username, "user");

    const d = parseProxy("192.0.2.5:8888");
    assert.equal(d.hasAuth, false);
    assert.equal(d.port, 8888);
  });

  it("rejects malformed proxy", () => {
    assert.throws(() => parseProxy("not-a-proxy"));
    assert.throws(() => parseProxy("ftp://127.0.0.1:21"));
    assert.throws(() => parseProxy("127.0.0.1:99999"));
  });
});

describe("ProxyBridge", () => {
  it("forwards HTTP requests injecting Proxy-Authorization", async () => {
    let seenAuth = "";
    const upstreamProxy = http.createServer((req, res) => {
      seenAuth = req.headers["proxy-authorization"] || "";
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ proxied: true, url: req.url }));
    });
    await new Promise((r) => upstreamProxy.listen(0, "127.0.0.1", r));
    const upPort = upstreamProxy.address().port;

    const bridge = new ProxyBridge(`http://testuser:testpass@127.0.0.1:${upPort}`);
    const local = await bridge.start();
    try {
      const body = await new Promise((resolve, reject) => {
        const req = http.request({
          host: local.host,
          port: local.port,
          method: "GET",
          path: "http://example.test/hello"
        }, (res) => {
          let buf = "";
          res.on("data", (c) => { buf += c; });
          res.on("end", () => resolve(buf));
        });
        req.on("error", reject);
        req.end();
      });
      const parsed = JSON.parse(body);
      assert.equal(parsed.proxied, true);
      assert.equal(parsed.url, "http://example.test/hello");
      assert.equal(seenAuth, `Basic ${Buffer.from("testuser:testpass").toString("base64")}`);
    } finally {
      await bridge.close();
      await new Promise((r) => upstreamProxy.close(r));
    }
  });
});

describe("Fingerprint & Profile validation", () => {
  it("validates profile names safely", () => {
    assert.equal(validateProfileName("Work_01"), "Work_01");
    assert.throws(() => validateProfileName(""));
    assert.throws(() => validateProfileName("../escape"));
    assert.throws(() => validateProfileName("a/b"));
  });

  it("persists and regenerates consistent device fingerprint", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "autoflow-fp-"));
    try {
      const fp1 = loadOrCreateFingerprint(dir, { os_type: "macos", locale: "en-US", timezone: "America/New_York" });
      assert.equal(fp1.os_type, "macos");
      assert.equal(fp1.platform, "MacIntel");
      assert.equal(fp1.timezone, "America/New_York");
      const fp2 = loadOrCreateFingerprint(dir, { os_type: "macos" });
      assert.equal(fp2.seed, fp1.seed);
      const fp3 = resetFingerprint(dir, { os_type: "windows", locale: "vi-VN", timezone: "Asia/Ho_Chi_Minh" });
      assert.notEqual(fp3.seed, fp1.seed);
      assert.equal(fp3.platform, "Win32");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("Selector parser", () => {
  it("parses css, xpath, text, role and nth chains", () => {
    assert.deepEqual(parseSelector("#submit"), { kind: "css", query: "#submit", nth: null, exact: false });
    assert.deepEqual(parseSelector("xpath=//button[@id='ok']"), { kind: "xpath", query: "//button[@id='ok']", nth: null, exact: false });
    assert.deepEqual(parseSelector("(//a[@href])[1]"), { kind: "xpath", query: "(//a[@href])[1]", nth: null, exact: false });
    assert.deepEqual(parseSelector('text="Sign in"'), { kind: "text", query: "Sign in", nth: null, exact: true });
    const roleSpec = parseSelector('role=button[name="Continue"] >> nth=2');
    assert.equal(roleSpec.kind, "role");
    assert.equal(roleSpec.role, "button");
    assert.equal(roleSpec.name, "Continue");
    assert.equal(roleSpec.nth, 2);
  });
});

describe("LocalBrowserEngine (mocked Chrome connector)", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "autoflow-engine-"));
  const db = openDatabase(tmpDir);

  after(() => {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function createMockConnector() {
    return async (opts) => {
      const listeners = new Map();
      let closed = false;
      const mockPage = {
        _url: "about:blank",
        isClosed: () => closed,
        url: () => mockPage._url,
        title: async () => "Mock Title",
        goto: async (u) => { mockPage._url = u; },
        close: async () => { closed = true; },
        evaluateOnNewDocument: async () => {},
        setUserAgent: async () => {},
        createCDPSession: async () => ({
          send: async (cmd) => (cmd === "Network.getAllCookies" ? { cookies: [{ name: "sid", value: "abc", domain: ".example.com", path: "/" }] } : {}),
          detach: async () => {}
        }),
        evaluate: async (fn, ...args) => (typeof fn === "function" ? fn(...args) : null),
        screenshot: async () => Buffer.from("PNGDATA"),
        once: () => {},
        off: () => {}
      };
      const browser = {
        pages: async () => (closed ? [] : [mockPage]),
        newPage: async () => mockPage,
        on: (ev, cb) => listeners.set(ev, cb),
        close: async () => {
          closed = true;
          const fn = listeners.get("disconnected");
          if (fn) fn();
        },
        _launchOpts: opts
      };
      return { browser, page: mockPage };
    };
  }

  it("handles profile CRUD, cookies, fingerprint, launch/stop lifecycle", async () => {
    const engine = new LocalBrowserEngine({ db, dataDir: tmpDir, connector: createMockConnector() });
    const created = await engine.createProfile({ name: "Shopee_1", os_type: "windows", locale: "vi-VN", timezone: "Asia/Ho_Chi_Minh" });
    assert.equal(created.name, "Shopee_1");
    assert.equal(created.is_running, false);

    // Import cookies while stopped -> queued
    const netscape = cookiesToNetscape([{ domain: ".example.com", path: "/", secure: true, expires: 1999999999, name: "tok", value: "xyz" }]);
    const parsed = parseCookiesInput(netscape);
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].name, "tok");

    const imp = await engine.importCookies("Shopee_1", netscape);
    assert.equal(imp.applied, "queued_for_next_launch");

    const launchRes = await engine.launch("Shopee_1");
    assert.equal(launchRes.success, true);

    const st = await engine.status("Shopee_1");
    assert.equal(st.is_running, true);

    const nav = await engine.page("Shopee_1", "POST", "/navigate", { url: "https://example.com" });
    assert.equal(nav.url, "https://example.com");

    const exported = await engine.exportCookies("Shopee_1", "json");
    assert.equal(exported.count, 1);
    assert.equal(exported.cookies[0].name, "sid");

    await engine.stop("Shopee_1");
    assert.equal((await engine.status("Shopee_1")).is_running, false);

    const fp = await engine.regenerateFingerprint("Shopee_1");
    assert.ok(fp.userAgent.includes("Chrome/"));

    await engine.deleteProfile("Shopee_1");
    await assert.rejects(() => engine.getProfile("Shopee_1"));
  });
});
