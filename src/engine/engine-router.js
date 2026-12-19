"use strict";

const { FoxProfileClient, FoxProfileError } = require("./foxprofile-client");
const { validateProfileName } = require("./fingerprint");

const LOCAL = "chrome";
const FOX = "foxprofile";
const REMOTE_ENGINES = new Set(["camoufox", "chrome"]);

/**
 * Normalise engine input from UI / API:
 *   "chrome" | "local"                 -> Local Chrome (puppeteer-real-browser)
 *   "foxprofile" | "foxprofile:camoufox" | "camoufox" -> FoxProfile Camoufox
 *   "foxprofile:chrome"                -> FoxProfile fingerprint-chromium
 */
function parseEngine(engine, remoteEngine) {
  const raw = String(engine || LOCAL).trim().toLowerCase();
  if (raw === LOCAL || raw === "local" || raw === "local-chrome") return { engine: LOCAL, remote_engine: null };
  if (raw === "camoufox") return { engine: FOX, remote_engine: "camoufox" };
  if (raw.startsWith(`${FOX}:`)) {
    const sub = raw.slice(FOX.length + 1);
    if (!REMOTE_ENGINES.has(sub)) throw Object.assign(new Error(`Engine FoxProfile không hợp lệ: ${sub}`), { status: 400 });
    return { engine: FOX, remote_engine: sub };
  }
  if (raw === FOX) {
    const sub = String(remoteEngine || "camoufox").toLowerCase();
    if (!REMOTE_ENGINES.has(sub)) throw Object.assign(new Error(`Engine FoxProfile không hợp lệ: ${sub}`), { status: 400 });
    return { engine: FOX, remote_engine: sub };
  }
  throw Object.assign(new Error(`Engine không hỗ trợ: ${engine}`), { status: 400 });
}

/**
 * Routes every profile operation to the engine the profile was created with.
 * Local Chrome profiles go to LocalBrowserEngine; FoxProfile-linked profiles
 * are proxied to a running FoxProfile API. Same contract as LocalBrowserEngine.
 */
class EngineRouter {
  constructor({ local, settingsStore = null, foxClient = null } = {}) {
    this.local = local;
    this.settingsStore = settingsStore;
    this.foxClient = foxClient || new FoxProfileClient();
    this.foxEnabled = Boolean(foxClient);
    if (settingsStore) this.configureFromSettings(settingsStore.raw());
  }

  get sessions() { return this.local.sessions; }
  ensureDefaultProfile() { return this.local.ensureDefaultProfile(); }
  getProfileSync(name) { return this.local.getProfileSync(name); }

  configureFromSettings(raw = {}) {
    this.foxEnabled = raw.foxprofileEnabled === true || raw.foxprofileEnabled === "true";
    try {
      this.foxClient.configure({ baseUrl: raw.foxprofileUrl || "http://127.0.0.1:8000", token: raw.foxprofileToken || "" });
    } catch {}
  }

  fox() {
    if (!this.foxEnabled) {
      throw Object.assign(new Error("Engine FoxProfile chưa bật. Vào Settings → bật FoxProfile và nhập URL."), { status: 400 });
    }
    return this.foxClient;
  }

  _require(name) {
    const profile = this.local.getProfileSync(name);
    if (!profile) throw Object.assign(new Error(`Không tìm thấy profile: ${name}`), { status: 404 });
    return profile;
  }

  _isFox(name) {
    return this._require(name).engine === FOX;
  }

  _remoteListOf(data) {
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.profiles)) return data.profiles;
    return [];
  }

  // --- Profiles ---

  async profiles() {
    const data = await this.local.profiles();
    const linked = data.profiles.filter((p) => p.engine === FOX);
    if (!linked.length) return data;
    if (!this.foxEnabled) {
      for (const p of linked) p.remote_error = "FoxProfile chưa bật trong Settings";
      return data;
    }
    try {
      const remote = new Map(this._remoteListOf(await this.foxClient.profiles()).map((p) => [p.name, p]));
      for (const p of linked) {
        const r = remote.get(p.name);
        if (!r) {
          p.remote_missing = true;
          p.remote_error = "Không còn tồn tại trên FoxProfile";
          continue;
        }
        p.is_running = Boolean(r.is_running);
        p.status = p.is_running ? "running" : "stopped";
        p.remote_engine = r.engine || p.remote_engine;
        p.data_dir = r.data_dir || p.data_dir;
      }
    } catch (err) {
      for (const p of linked) p.remote_error = err.message;
    }
    return data;
  }

  async getProfile(name) {
    const profile = await this.local.getProfile(name);
    if (profile.engine !== FOX) return profile;
    try {
      const r = await this.fox().getProfile(name);
      return { ...profile, is_running: Boolean(r.is_running), status: r.is_running ? "running" : "stopped", data_dir: r.data_dir || profile.data_dir };
    } catch (err) {
      return { ...profile, remote_error: err.message };
    }
  }

  async createProfile(body = {}) {
    const { engine, remote_engine } = parseEngine(body.engine, body.remote_engine);
    if (engine === LOCAL) return this.local.createProfile({ ...body, engine: LOCAL });

    const name = validateProfileName(body.name);
    if (this.local.getProfileSync(name)) {
      throw Object.assign(new Error(`Profile "${name}" đã tồn tại`), { status: 409 });
    }
    const remoteBody = {
      name,
      proxy: body.proxy || null,
      os_type: body.os_type || body.os || "windows",
      timezone: body.timezone || null,
      locale: body.locale || null,
      engine: remote_engine
    };
    try {
      await this.fox().createProfile(remoteBody);
    } catch (err) {
      // Already exists on FoxProfile: link it instead of failing
      if (err.status !== 409) throw err;
    }
    return this.local.createProfile({
      name,
      engine: FOX,
      remote_engine,
      proxy: body.proxy || "",
      os_type: remoteBody.os_type,
      timezone: remoteBody.timezone,
      locale: remoteBody.locale
    });
  }

  async updateProfile(name, patch = {}) {
    const profile = this._require(name);
    if (profile.engine !== FOX) return this.local.updateProfile(name, patch);
    if (patch.engine !== undefined) {
      const next = parseEngine(patch.engine, patch.remote_engine);
      if (next.engine !== FOX || (next.remote_engine && next.remote_engine !== profile.remote_engine)) {
        throw Object.assign(new Error("Không đổi được engine của profile; hãy tạo profile mới"), { status: 400 });
      }
    }
    const remotePatch = {};
    for (const key of ["name", "proxy", "os_type", "timezone", "locale"]) {
      if (patch[key] !== undefined) remotePatch[key] = patch[key] === "" ? null : patch[key];
    }
    if (patch.os !== undefined && remotePatch.os_type === undefined) remotePatch.os_type = patch.os;
    if (Object.keys(remotePatch).length) await this.fox().updateProfile(name, remotePatch);
    const { engine: _e, remote_engine: _r, headless: _h, turnstile: _t, executable_path: _x, args: _a, ...localPatch } = patch;
    return this.local.updateProfile(name, localPatch);
  }

  async deleteProfile(name) {
    const profile = this._require(name);
    if (profile.engine !== FOX) return this.local.deleteProfile(name);
    if (this.foxEnabled) {
      try { await this.foxClient.stop(name); } catch {}
      try {
        await this.foxClient.deleteProfile(name);
      } catch (err) {
        if (err.status !== 404) throw err;
      }
    }
    return this.local.deleteProfile(name);
  }

  /** Link profiles that already exist on FoxProfile but not in AutoFlow. */
  async syncFromFoxProfile() {
    const remote = this._remoteListOf(await this.fox().profiles());
    const imported = [];
    const skipped = [];
    for (const r of remote) {
      if (!r?.name) continue;
      const existing = this.local.getProfileSync(r.name);
      if (existing) {
        skipped.push({ name: r.name, reason: existing.engine === FOX ? "đã liên kết" : "trùng tên profile Local Chrome" });
        continue;
      }
      try {
        await this.local.createProfile({
          name: r.name,
          engine: FOX,
          remote_engine: r.engine || "camoufox",
          proxy: r.proxy || "",
          os_type: r.os_type || "windows",
          timezone: r.timezone || null,
          locale: r.locale || null
        });
        imported.push(r.name);
      } catch (err) {
        skipped.push({ name: r.name, reason: err.message });
      }
    }
    return { imported, skipped, total: remote.length };
  }

  // --- Fingerprint, cookies, geo ---

  async fingerprint(name) {
    return this._isFox(name) ? this.fox().fingerprint(name) : this.local.fingerprint(name);
  }

  async regenerateFingerprint(name) {
    if (!this._isFox(name)) return this.local.regenerateFingerprint(name);
    await this.fox().regenerateFingerprint(name);
    return this.foxClient.fingerprint(name).catch(() => ({ name, reset: true }));
  }

  async exportCookies(name, format = "json") {
    if (!this._isFox(name)) return this.local.exportCookies(name, format);
    const data = await this.fox().exportCookies(name, format);
    if (String(format).toLowerCase() === "netscape") {
      const content = typeof data === "string" ? data : String(data ?? "");
      const count = content.split(/\r?\n/).filter((l) => l.trim() && (!l.startsWith("#") || l.startsWith("#HttpOnly_"))).length;
      return { format: "netscape", count, content };
    }
    const cookies = Array.isArray(data) ? data : (typeof data === "string" ? JSON.parse(data || "[]") : (data?.cookies || []));
    return { format: "json", count: cookies.length, cookies, content: JSON.stringify(cookies, null, 2) };
  }

  async importCookies(name, content) {
    if (!this._isFox(name)) return this.local.importCookies(name, content);
    const res = await this.fox().importCookies(name, content);
    if (res && res.success === false) throw Object.assign(new Error(res.error || "FoxProfile không nhập được cookie"), { status: 400 });
    return { success: true, imported: res?.imported ?? 0, applied: "foxprofile" };
  }

  async ipCheck(name) {
    if (!this._isFox(name)) return this.local.ipCheck(name);
    const r = await this.fox().ipCheck(name);
    return { name, source: "foxprofile", ...r };
  }

  // --- Lifecycle & page control ---

  async status(name, signal) {
    if (!this._isFox(name)) return this.local.status(name, signal);
    const st = await this.fox().status(name, signal);
    return { name, engine: FOX, is_running: Boolean(st?.is_running), status: st?.is_running ? "running" : "stopped" };
  }

  async launch(name, signal, overrides) {
    if (!this._isFox(name)) return this.local.launch(name, signal, overrides);
    const st = await this.fox().status(name, signal).catch(() => null);
    if (st?.is_running) return { success: true, alreadyRunning: true, name, message: `Profile "${name}" đã chạy (FoxProfile)` };
    const res = await this.foxClient.launch(name, signal);
    return { success: res?.success !== false, name, engine: FOX, message: res?.message || `Đã mở "${name}" qua FoxProfile` };
  }

  async stop(name, signal) {
    if (!this._isFox(name)) return this.local.stop(name, signal);
    const res = await this.fox().stop(name, signal);
    return { success: true, name, engine: FOX, message: res?.message || `Đã dừng "${name}" (FoxProfile)` };
  }

  async stopAll() {
    return this.local.stopAll();
  }

  async page(name, method, route, body, signal) {
    if (!this._isFox(name)) return this.local.page(name, method, route, body, signal);
    return this.fox().page(name, method, route, body, signal);
  }

  async screenshot(name, signal, options) {
    if (!this._isFox(name)) return this.local.screenshot(name, signal, options);
    return this.fox().screenshot(name, signal);
  }

  checkProxy(proxy) { return this.local.checkProxy(proxy); }
  geoCheck(proxy) { return this.local.geoCheck(proxy); }

  async foxStatus() {
    const url = this.foxClient.baseUrl;
    if (!this.foxEnabled) return { enabled: false, connected: false, url };
    try {
      const info = await this.foxClient.health(3000);
      return { enabled: true, connected: true, url, info };
    } catch (err) {
      return { enabled: true, connected: false, url, error: err.message };
    }
  }

  async health() {
    const local = this.local.health();
    return { ...local, foxprofile: await this.foxStatus() };
  }
}

module.exports = { EngineRouter, parseEngine, FoxProfileError, LOCAL_ENGINE: LOCAL, FOX_ENGINE: FOX };
