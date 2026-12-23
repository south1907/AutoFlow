"use strict";

const { describe, it, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { resolveEffectiveGeo, localeForCountry, sameTimezone } = require("../src/engine/geo");
const { buildRuntimeFingerprint, computeFingerprintWarnings, generateFingerprint, hostOsType } = require("../src/engine/fingerprint");
const { openDatabase } = require("../src/core/db");
const { LocalBrowserEngine } = require("../src/engine/local-browser-engine");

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
    assert.equal(rt.needsJsInjection, false);
  });

  it("different OS: presents the stored OS with the real Chrome version", () => {
    const fp = generateFingerprint({ os_type: "windows" });
    const rt = buildRuntimeFingerprint(fp, { realUserAgent: realUa, realClientHints: null, headless: false, hostOs: "macos" });
    assert.equal(rt.sameOs, false);
    assert.equal(rt.needsJsInjection, true);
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
    let cdpDetached = false;
    const cdpCalls = [];
    const connector = async (opts) => {
      captured = opts;
      const listeners = new Map();
      let closed = false;
      const page = {
        isClosed: () => closed, url: () => "about:blank", title: async () => "",
        goto: async () => {}, close: async () => { closed = true; },
        evaluateOnNewDocument: async () => {}, setUserAgent: async () => {},
        createCDPSession: async () => ({
          send: async (method, params) => { cdpCalls.push({ method, params }); return { cookies: [] }; },
          detach: async () => { cdpDetached = true; }
        }),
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
    assert.ok(cdpCalls.some((c) => c.method === "Emulation.setLocaleOverride" && c.params.locale === "de-DE"));
    assert.ok(cdpCalls.some((c) => c.method === "Emulation.setTimezoneOverride" && c.params.timezoneId === "Europe/Berlin"));
    assert.equal(cdpDetached, false);
    const listed = (await engine.profiles()).profiles.find((p) => p.name === "DE_1");
    assert.equal(listed.effective_geo.timezone, "Europe/Berlin");
    assert.equal(listed.geo.country_code, "DE");
    await engine.stop("DE_1");
  });
});
