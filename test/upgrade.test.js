"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");

const { resolveEffectiveGeo, localeForCountry, sameTimezone } = require("../src/engine/geo");
const { buildRuntimeFingerprint, computeFingerprintWarnings, generateFingerprint, hostOsType } = require("../src/engine/fingerprint");
const { openDatabase } = require("../src/core/db");
const { SettingsStore } = require("../src/core/app-data");
const { LocalBrowserEngine } = require("../src/engine/local-browser-engine");
const { EngineRouter, parseEngine } = require("../src/engine/engine-router");

function tmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe("Geo: timezone/locale follow proxy IP", () => {
  const dir = tmpDir("autoflow-geo-");
  after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const tokyo = async () => ({ ip: "203.0.113.9", country: "Japan", country_code: "JP", city: "Tokyo", timezone: "Asia/Tokyo" });

  it("maps country to locale and treats tz aliases as equal", () => {
    assert.equal(localeForCountry("vn"), "vi-VN");
    assert.equal(localeForCountry("ZZ"), "en-US");
    assert.equal(sameTimezone("Asia/Saigon", "Asia/Ho_Chi_Minh"), true);
  });

  it("follows the proxy exit IP when not pinned and caches it", async () => {
    const g = await resolveEffectiveGeo({ profile: { proxy: "http://198.51.100.1:8080" }, profileDir: dir, lookup: tokyo });
    assert.equal(g.timezone, "Asia/Tokyo");
    assert.equal(g.locale, "ja-JP");
    assert.deepEqual(g.languages, ["ja-JP", "ja", "en-US", "en"]);
    assert.equal(g.source, "proxy");
    assert.ok(fs.existsSync(path.join(dir, "geo.json")));
  });

  it("falls back to the cached location when the lookup fails", async () => {
    const g = await resolveEffectiveGeo({
      profile: { proxy: "http://198.51.100.1:8080" },
      profileDir: dir,
      lookup: async () => { throw new Error("timeout"); }
    });
    assert.equal(g.timezone, "Asia/Tokyo");
    assert.equal(g.source, "proxy-cache");
    assert.equal(g.warnings[0].code, "geo_lookup_failed");
  });

  it("keeps pinned values and warns when they contradict the IP", async () => {
    const g = await resolveEffectiveGeo({
      profile: { proxy: "http://198.51.100.1:8080", timezone: "Europe/Paris" },
      profileDir: dir,
      lookup: tokyo
    });
    assert.equal(g.timezone, "Europe/Paris");
    assert.equal(g.locale, "ja-JP");
    assert.ok(g.warnings.some((w) => w.code === "timezone_mismatch"));
  });

  it("uses this machine's timezone without a proxy", async () => {
    const g = await resolveEffectiveGeo({ profile: {}, profileDir: null });
    assert.equal(g.timezone, Intl.DateTimeFormat().resolvedOptions().timeZone);
    assert.equal(g.source, "system");
  });
});

describe("Runtime fingerprint", () => {
  const realUa = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/143.0.7499.40 Safari/537.36";
  const realCh = {
    brands: [{ brand: "HeadlessChrome", version: "143" }, { brand: "Chromium", version: "143" }, { brand: "Not A(Brand", version: "24" }],
    fullVersionList: [{ brand: "HeadlessChrome", version: "143.0.7499.40" }, { brand: "Chromium", version: "143.0.7499.40" }, { brand: "Not A(Brand", version: "24.0.0.0" }],
    platform: "macOS",
    platformVersion: "15.1.0",
    architecture: "arm",
    bitness: "64"
  };

  it("same OS: keeps the real identity, strips HeadlessChrome, no platform/WebGL spoof", () => {
    const fp = generateFingerprint({ os_type: "macos" });
    const rt = buildRuntimeFingerprint(fp, { realUserAgent: realUa, realClientHints: realCh, headless: true, hostOs: "macos", geo: { timezone: "Asia/Tokyo", locale: "ja-JP", languages: ["ja-JP", "ja"] } });
    assert.equal(rt.sameOs, true);
    assert.equal(rt.chromeVersion, "143.0.7499.40");
    assert.ok(rt.userAgent.includes("Chrome/143.0.7499.40"));
    assert.ok(!rt.userAgent.includes("HeadlessChrome"));
    assert.equal(rt.platform, null);
    assert.equal(rt.webglRenderer, null);
    assert.equal(rt.overrideUserAgent, true);
    assert.equal(rt.userAgentMetadata.platformVersion, "15.1.0");
    assert.ok(rt.userAgentMetadata.brands.some((b) => b.brand === "Google Chrome"));
    assert.ok(!rt.userAgentMetadata.brands.some((b) => b.brand === "HeadlessChrome"));
    assert.equal(rt.timezone, "Asia/Tokyo");
  });

  it("different OS: presents the stored OS with the real Chrome version", () => {
    const fp = generateFingerprint({ os_type: "windows" });
    const rt = buildRuntimeFingerprint(fp, { realUserAgent: realUa, realClientHints: null, headless: false, hostOs: "macos" });
    assert.equal(rt.sameOs, false);
    assert.equal(rt.platform, "Win32");
    assert.ok(rt.userAgent.includes("Windows NT 10.0"));
    assert.ok(rt.userAgent.includes("Chrome/143.0.7499.40"));
    assert.equal(rt.userAgentMetadata.platform, "Windows");
    assert.equal(rt.userAgentMetadata.brands.length, 3);
    assert.ok(rt.webglRenderer);
  });

  it("warns about OS mismatch", () => {
    const other = hostOsType() === "windows" ? "linux" : "windows";
    const w = computeFingerprintWarnings({ profile: { os_type: other } });
    assert.ok(w.some((x) => x.code === "os_mismatch"));
    assert.equal(computeFingerprintWarnings({ profile: { os_type: hostOsType() } }).length, 0);
  });
});

describe("LocalBrowserEngine launch options", () => {
  const dir = tmpDir("autoflow-launch-");
  const db = openDatabase(dir);
  after(() => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  it("passes TZ, accept-lang and WebRTC protection; reads real browser version", async () => {
    let captured = null;
    const connector = async (opts) => {
      captured = opts;
      const listeners = new Map();
      let closed = false;
      const page = {
        isClosed: () => closed, url: () => "about:blank", title: async () => "",
        goto: async () => {}, close: async () => { closed = true; },
        evaluateOnNewDocument: async () => {}, setUserAgent: async () => {},
        createCDPSession: async () => ({ send: async () => ({ cookies: [] }), detach: async () => {} }),
        evaluate: async () => null, once: () => {}, off: () => {}
      };
      return {
        page,
        browser: {
          userAgent: async () => "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.7444.59 Safari/537.36",
          pages: async () => (closed ? [] : [page]),
          newPage: async () => page,
          on: (ev, cb) => listeners.set(ev, cb),
          close: async () => { closed = true; listeners.get("disconnected")?.(); }
        }
      };
    };
    const engine = new LocalBrowserEngine({
      db, dataDir: dir, connector,
      geoLookup: async () => ({ ip: "192.0.2.10", country_code: "DE", country: "Germany", timezone: "Europe/Berlin" })
    });
    await engine.createProfile({ name: "DE_1", proxy: "198.51.100.7:3128" });
    const res = await engine.launch("DE_1");
    assert.equal(res.timezone, "Europe/Berlin");
    assert.equal(res.locale, "de-DE");
    assert.equal(res.chromeVersion, "142.0.7444.59");
    assert.equal(captured.customConfig.envVars.TZ, "Europe/Berlin");
    assert.ok(captured.args.includes("--lang=de-DE"));
    assert.ok(captured.args.some((a) => a.startsWith("--accept-lang=de-DE,de")));
    assert.ok(captured.args.includes("--force-webrtc-ip-handling-policy=disable_non_proxied_udp"));
    const listed = (await engine.profiles()).profiles.find((p) => p.name === "DE_1");
    assert.equal(listed.effective_geo.timezone, "Europe/Berlin");
    assert.equal(listed.geo.country_code, "DE");
    await engine.stop("DE_1");
  });
});

describe("EngineRouter with FoxProfile", () => {
  const dir = tmpDir("autoflow-router-");
  const db = openDatabase(dir);
  const remote = new Map([["Existing_FP", { name: "Existing_FP", proxy: "", os_type: "windows", engine: "camoufox", is_running: false, data_dir: "/fp/Existing_FP" }]]);
  const calls = [];
  let server;
  let router;

  before(async () => {
    server = http.createServer(async (req, res) => {
      let raw = "";
      for await (const c of req) raw += c;
      const body = raw ? JSON.parse(raw) : undefined;
      const url = new URL(req.url, "http://x");
      calls.push({ method: req.method, path: url.pathname, body, auth: req.headers.authorization || "" });
      const send = (status, data, type = "application/json") => {
        res.writeHead(status, { "Content-Type": type });
        res.end(type === "application/json" ? JSON.stringify(data) : data);
      };
      const p = url.pathname;
      let m;
      if (p === "/api/v1/health") return send(200, { status: "ok", version: "9.9.9" });
      if (p === "/api/v1/profiles" && req.method === "GET") return send(200, { profiles: [...remote.values()], total: remote.size });
      if (p === "/api/v1/profiles" && req.method === "POST") {
        if (remote.has(body.name)) return send(409, { detail: "Profile already exists" });
        remote.set(body.name, { ...body, is_running: false, data_dir: `/fp/${body.name}` });
        return send(201, remote.get(body.name));
      }
      if ((m = p.match(/^\/api\/v1\/profiles\/([^/]+)$/))) {
        const name = decodeURIComponent(m[1]);
        if (!remote.has(name)) return send(404, { detail: "Profile not found" });
        if (req.method === "GET") return send(200, remote.get(name));
        if (req.method === "PATCH") { Object.assign(remote.get(name), body); return send(200, remote.get(name)); }
        if (req.method === "DELETE") { remote.delete(name); return send(200, { success: true }); }
      }
      if ((m = p.match(/^\/api\/v1\/profiles\/([^/]+)\/cookies$/))) {
        return send(200, JSON.stringify([{ name: "c_user", value: "1", domain: ".facebook.com" }]), "application/json");
      }
      if ((m = p.match(/^\/api\/v1\/browser\/([^/]+)\/(status|launch|stop)$/))) {
        const r = remote.get(decodeURIComponent(m[1]));
        if (m[2] === "launch") r.is_running = true;
        if (m[2] === "stop") r.is_running = false;
        return send(200, m[2] === "status" ? { name: r.name, is_running: r.is_running } : { success: true, message: m[2] });
      }
      if ((m = p.match(/^\/api\/v1\/browser\/([^/]+)\/page\/navigate$/))) return send(200, { url: body.url, title: "FP page" });
      return send(404, { detail: "not found" });
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const settings = new SettingsStore(db);
    settings.update({ foxprofileEnabled: true, foxprofileUrl: `http://127.0.0.1:${server.address().port}`, foxprofileToken: "secret-token" });
    const local = new LocalBrowserEngine({ db, dataDir: dir, settingsStore: settings });
    router = new EngineRouter({ local, settingsStore: settings });
  });

  after(async () => {
    await new Promise((r) => server.close(r));
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("parses engine choices", () => {
    assert.deepEqual(parseEngine("chrome"), { engine: "chrome", remote_engine: null });
    assert.deepEqual(parseEngine("camoufox"), { engine: "foxprofile", remote_engine: "camoufox" });
    assert.deepEqual(parseEngine("foxprofile:chrome"), { engine: "foxprofile", remote_engine: "chrome" });
    assert.throws(() => parseEngine("firefox"));
  });

  it("creates, lists, launches, drives and deletes a FoxProfile profile", async () => {
    const created = await router.createProfile({ name: "FP_1", engine: "foxprofile:camoufox", proxy: "198.51.100.3:8080", os_type: "windows" });
    assert.equal(created.engine, "foxprofile");
    assert.equal(created.remote_engine, "camoufox");
    const createCall = calls.find((c) => c.method === "POST" && c.path === "/api/v1/profiles");
    assert.equal(createCall.body.engine, "camoufox");
    assert.equal(createCall.body.timezone, null);
    assert.equal(createCall.auth, "Bearer secret-token");

    const launched = await router.launch("FP_1");
    assert.equal(launched.success, true);
    const listed = (await router.profiles()).profiles.find((p) => p.name === "FP_1");
    assert.equal(listed.is_running, true);
    assert.equal(listed.data_dir, "/fp/FP_1");

    const nav = await router.page("FP_1", "POST", "/navigate", { url: "https://example.com" });
    assert.equal(nav.title, "FP page");

    const cookies = await router.exportCookies("FP_1", "json");
    assert.equal(cookies.count, 1);
    assert.equal(cookies.cookies[0].name, "c_user");

    await assert.rejects(() => router.local.launch("FP_1"), /chỉ hỗ trợ Local Chrome/);

    await router.stop("FP_1");
    await router.deleteProfile("FP_1");
    assert.equal(remote.has("FP_1"), false);
    assert.equal(router.getProfileSync("FP_1"), null);
  });

  it("links profiles that already exist on FoxProfile and reports health", async () => {
    const r = await router.syncFromFoxProfile();
    assert.deepEqual(r.imported, ["Existing_FP"]);
    const p = router.getProfileSync("Existing_FP");
    assert.equal(p.engine, "foxprofile");
    const h = await router.health();
    assert.equal(h.foxprofile.connected, true);
    assert.equal(h.foxprofile.info.version, "9.9.9");
  });

  it("refuses FoxProfile operations when the engine is disabled", async () => {
    router.configureFromSettings({ foxprofileEnabled: false });
    await assert.rejects(() => router.createProfile({ name: "FP_off", engine: "camoufox" }), /chưa bật/);
    const local = await router.createProfile({ name: "Local_ok" });
    assert.equal(local.engine, "chrome");
  });
});
