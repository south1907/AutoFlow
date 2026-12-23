"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const OS_PRESETS = {
  windows: {
    platform: "Win32",
    uaPlatform: "Windows",
    uaPlatformVersion: "15.0.0",
    architecture: "x86",
    bitness: "64",
    osToken: "Windows NT 10.0; Win64; x64",
    webglVendors: [
      { vendor: "Google Inc. (NVIDIA)", renderer: "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)" },
      { vendor: "Google Inc. (NVIDIA)", renderer: "ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 SUPER Direct3D11 vs_5_0 ps_5_0, D3D11)" },
      { vendor: "Google Inc. (Intel)", renderer: "ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)" },
      { vendor: "Google Inc. (AMD)", renderer: "ANGLE (AMD, AMD Radeon RX 6600 Direct3D11 vs_5_0 ps_5_0, D3D11)" }
    ]
  },
  macos: {
    platform: "MacIntel",
    uaPlatform: "macOS",
    uaPlatformVersion: "14.6.1",
    architecture: "arm",
    bitness: "64",
    osToken: "Macintosh; Intel Mac OS X 10_15_7",
    webglVendors: [
      { vendor: "Google Inc. (Apple)", renderer: "ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)" },
      { vendor: "Google Inc. (Apple)", renderer: "ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)" },
      { vendor: "Google Inc. (Apple)", renderer: "ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)" }
    ]
  },
  linux: {
    platform: "Linux x86_64",
    uaPlatform: "Linux",
    uaPlatformVersion: "6.5.0",
    architecture: "x86",
    bitness: "64",
    osToken: "X11; Linux x86_64",
    webglVendors: [
      { vendor: "Google Inc. (Intel)", renderer: "ANGLE (Intel, Mesa Intel(R) UHD Graphics 630 (CFL GT2), OpenGL 4.6)" },
      { vendor: "Google Inc. (AMD)", renderer: "ANGLE (AMD, AMD Radeon RX 6600 (navi23, LLVM 15.0.7), OpenGL 4.6)" }
    ]
  }
};

const SCREEN_PRESETS = [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 1536, height: 864 },
  { width: 1366, height: 768 },
  { width: 1600, height: 900 },
  { width: 1280, height: 800 }
];

const CHROME_VERSIONS = ["131.0.6778.108", "132.0.6834.110", "133.0.6943.98", "134.0.6998.89"];

function pick(list) {
  return list[crypto.randomInt(0, list.length)];
}

function normalizeOsType(value) {
  const v = String(value || "windows").trim().toLowerCase();
  if (v === "mac" || v === "darwin" || v === "macos") return "macos";
  if (v === "linux") return "linux";
  return "windows";
}

function validateProfileName(name) {
  const cleaned = String(name || "").trim();
  if (!cleaned) throw new Error("Tên profile không được để trống");
  if (cleaned.length > 80) throw new Error("Tên profile tối đa 80 ký tự");
  if (/[/\\<>:"|?*\x00-\x1f]/.test(cleaned) || cleaned === "." || cleaned === ".." || cleaned.includes("..")) {
    throw new Error("Tên profile không được chứa ký tự đặc biệt hoặc đường dẫn");
  }
  return cleaned;
}

function generateFingerprint(options = {}) {
  const osType = normalizeOsType(options.os_type || options.os);
  const preset = OS_PRESETS[osType] || OS_PRESETS.windows;
  const chromeVersion = options.chromeVersion || pick(CHROME_VERSIONS);
  const major = chromeVersion.split(".")[0];
  const screen = options.screen && options.screen.width && options.screen.height
    ? { width: Number(options.screen.width), height: Number(options.screen.height) }
    : pick(SCREEN_PRESETS);
  const gpu = pick(preset.webglVendors);
  const sysOpts = Intl.DateTimeFormat().resolvedOptions();
  const sysLocale = /^[a-z]{2,3}-[A-Z]{2}$/.test(sysOpts.locale || "") ? sysOpts.locale : "en-US";
  const locale = String(options.locale || sysLocale).trim() || sysLocale;
  const baseLang = locale.split("-")[0] || "en";
  const languages = baseLang === "en" ? [locale, "en"] : [locale, baseLang, "en-US", "en"];
  const timezone = String(options.timezone || sysOpts.timeZone || "UTC").trim() || "UTC";

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    seed: crypto.randomBytes(8).toString("hex"),
    os_type: osType,
    platform: preset.platform,
    chromeVersion,
    chromeMajor: major,
    userAgent: `Mozilla/5.0 (${preset.osToken}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVersion} Safari/537.36`,
    userAgentMetadata: {
      brands: [
        { brand: "Google Chrome", version: major },
        { brand: "Chromium", version: major },
        { brand: "Not_A Brand", version: "24" }
      ],
      fullVersionList: [
        { brand: "Google Chrome", version: chromeVersion },
        { brand: "Chromium", version: chromeVersion },
        { brand: "Not_A Brand", version: "24.0.0.0" }
      ],
      fullVersion: chromeVersion,
      platform: preset.uaPlatform,
      platformVersion: preset.uaPlatformVersion,
      architecture: preset.architecture,
      model: "",
      mobile: false,
      bitness: preset.bitness
    },
    screen: {
      width: screen.width,
      height: screen.height,
      colorDepth: 24,
      pixelDepth: 24,
      devicePixelRatio: osType === "macos" ? 2 : 1
    },
    hardwareConcurrency: pick([4, 6, 8, 12, 16]),
    deviceMemory: pick([4, 8, 16]),
    webglVendor: gpu.vendor,
    webglRenderer: gpu.renderer,
    locale,
    languages: [...new Set(languages)],
    timezone
  };
}

function fingerprintFilePath(profileDir) {
  return path.join(profileDir, "fingerprint.json");
}

function loadOrCreateFingerprint(profileDir, profile = {}) {
  fs.mkdirSync(profileDir, { recursive: true });
  const file = fingerprintFilePath(profileDir);
  if (fs.existsSync(file)) {
    try {
      const existing = JSON.parse(fs.readFileSync(file, "utf8"));
      if (existing && existing.userAgent) {
        // Keep pinned timezone/locale/os overrides in sync when user edits profile
        let changed = false;
        if (profile.timezone && existing.timezone !== profile.timezone) {
          existing.timezone = profile.timezone;
          changed = true;
        }
        if (profile.locale && existing.locale !== profile.locale) {
          existing.locale = profile.locale;
          const base = profile.locale.split("-")[0] || "en";
          existing.languages = [...new Set(base === "en" ? [profile.locale, "en"] : [profile.locale, base, "en-US", "en"])];
          changed = true;
        }
        if (changed) fs.writeFileSync(file, JSON.stringify(existing, null, 2), "utf8");
        return existing;
      }
    } catch { /* regenerate */ }
  }
  const fp = generateFingerprint({
    os_type: profile.os_type || profile.os,
    locale: profile.locale || undefined,
    timezone: profile.timezone || undefined
  });
  fs.writeFileSync(file, JSON.stringify(fp, null, 2), "utf8");
  return fp;
}

function resetFingerprint(profileDir, profile = {}) {
  fs.mkdirSync(profileDir, { recursive: true });
  const fp = generateFingerprint({
    os_type: profile.os_type || profile.os,
    locale: profile.locale || undefined,
    timezone: profile.timezone || undefined
  });
  fs.writeFileSync(fingerprintFilePath(profileDir), JSON.stringify(fp, null, 2), "utf8");
  return fp;
}

function hostOsType(platform = process.platform) {
  if (platform === "darwin") return "macos";
  if (platform === "win32") return "windows";
  return "linux";
}

function parseChromeVersion(text) {
  const m = String(text || "").match(/(?:HeadlessChrome|Chrome)\/(\d+)\.(\d+)\.(\d+)\.(\d+)/);
  if (!m) return null;
  return { full: `${m[1]}.${m[2]}.${m[3]}.${m[4]}`, major: m[1] };
}

/**
 * Approximation of Chromium's GREASE brand list (used only when the real
 * UA-CH brands cannot be read from the browser).
 */
function greaseBrands(major, fullVersion) {
  const seed = Number(major) || 0;
  const chars = [" ", "(", ":", "-", ".", "/", ")", ";", "=", "?", "_"];
  const versions = ["8", "99", "24"];
  const greaseBrand = `Not${chars[seed % chars.length]}A${chars[(seed + 1) % chars.length]}Brand`;
  const greaseVer = versions[seed % versions.length];
  const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  const order = orders[seed % orders.length];
  const input = [
    { brand: greaseBrand, version: greaseVer, full: `${greaseVer}.0.0.0` },
    { brand: "Chromium", version: String(major), full: fullVersion },
    { brand: "Google Chrome", version: String(major), full: fullVersion }
  ];
  const out = new Array(3);
  input.forEach((item, i) => { out[order[i]] = item; });
  return {
    brands: out.map((b) => ({ brand: b.brand, version: b.version })),
    fullVersionList: out.map((b) => ({ brand: b.brand, version: b.full }))
  };
}

function cleanBrandList(list) {
  if (!Array.isArray(list)) return null;
  return list
    .filter((b) => b && b.brand)
    .map((b) => ({ brand: b.brand === "HeadlessChrome" ? "Google Chrome" : String(b.brand), version: String(b.version) }));
}

/**
 * Combine the stored fingerprint with facts read from the real browser and the
 * geo decision for this launch:
 * - Same OS as this machine: keep the real platform, WebGL GPU and UA-CH platform
 *   (faking them would contradict fonts/rendering); only strip "HeadlessChrome".
 * - Different OS: present the stored OS consistently (UA, UA-CH, platform, WebGL).
 * - Chrome version always comes from the real binary so UA, UA-CH and engine features agree.
 */
function buildRuntimeFingerprint(fp, { realUserAgent = "", realClientHints = null, headless = false, geo = null, hostOs = hostOsType() } = {}) {
  const osType = normalizeOsType(fp.os_type);
  const preset = OS_PRESETS[osType] || OS_PRESETS.windows;
  const sameOs = osType === hostOs;
  const real = parseChromeVersion(realUserAgent);
  const fullVersion = real?.full || fp.chromeVersion;
  const major = real?.major || String(fp.chromeMajor || String(fp.chromeVersion || "").split(".")[0]);

  let brands = cleanBrandList(realClientHints?.brands);
  let fullVersionList = cleanBrandList(realClientHints?.fullVersionList);
  if (!brands || !brands.length || !fullVersionList || !fullVersionList.length) {
    const g = greaseBrands(major, fullVersion);
    brands = g.brands;
    fullVersionList = g.fullVersionList;
  }

  let userAgent;
  if (sameOs && realUserAgent && /Chrome\//.test(realUserAgent)) {
    userAgent = realUserAgent.replace("HeadlessChrome/", "Chrome/");
  } else {
    userAgent = `Mozilla/5.0 (${preset.osToken}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${fullVersion} Safari/537.36`;
  }

  const hostArch = process.arch === "arm64" ? "arm" : "x86";
  const userAgentMetadata = {
    brands,
    fullVersionList,
    fullVersion,
    platform: sameOs && realClientHints?.platform ? realClientHints.platform : preset.uaPlatform,
    platformVersion: sameOs && realClientHints?.platformVersion ? realClientHints.platformVersion : preset.uaPlatformVersion,
    architecture: sameOs ? (realClientHints?.architecture || hostArch) : preset.architecture,
    bitness: sameOs && realClientHints?.bitness ? realClientHints.bitness : preset.bitness,
    model: "",
    mobile: false,
    wow64: false
  };

  const languages = Array.isArray(geo?.languages) && geo.languages.length ? geo.languages : fp.languages;
  const noise = {
    canvas: fp.noise?.canvas === true,
    audio: fp.noise?.audio === true
  };
  const needsJsInjection = Boolean(!sameOs || noise.canvas || noise.audio);

  return {
    ...fp,
    chromeVersion: fullVersion,
    chromeMajor: major,
    sameOs,
    hostOs,
    userAgent,
    userAgentMetadata,
    overrideUserAgent: !sameOs || headless || /HeadlessChrome/.test(realUserAgent || ""),
    platform: sameOs ? null : preset.platform,
    webglVendor: sameOs ? null : fp.webglVendor,
    webglRenderer: sameOs ? null : fp.webglRenderer,
    hardwareConcurrency: null,
    deviceMemory: null,
    screen: null,
    jsLanguages: null,
    noise,
    needsJsInjection,
    timezone: geo?.timezone || fp.timezone,
    locale: geo?.locale || fp.locale,
    languages
  };
}

/** Human-readable risks for a profile's fingerprint setup. */
function computeFingerprintWarnings({ profile = {}, fp = null, geo = null, hostOs = hostOsType() } = {}) {
  const warnings = [];
  const osType = normalizeOsType(fp?.os_type || profile.os_type);
  if (osType !== hostOs) {
    warnings.push({
      level: "warn",
      code: "os_mismatch",
      message: `OS fingerprint (${osType}) khác OS máy thật (${hostOs}): font, cách render và GPU vẫn là của ${hostOs}, trang chống bot kỹ có thể phát hiện.`
    });
  }
  if (profile.proxy && !geo) {
    warnings.push({
      level: "info",
      code: "geo_unchecked",
      message: "Chưa kiểm tra vị trí IP proxy; timezone/locale sẽ được xác định khi mở profile."
    });
  }
  if (profile.proxy && profile.timezone && geo?.timezone) {
    const { sameTimezone } = require("./geo");
    if (!sameTimezone(profile.timezone, geo.timezone)) {
      warnings.push({
        level: "warn",
        code: "timezone_mismatch",
        message: `Timezone đã ghim (${profile.timezone}) khác timezone IP proxy (${geo.timezone}).`
      });
    }
  }
  return warnings;
}

/**
 * Injected via page.evaluateOnNewDocument (main world, every frame).
 * Must stay self-contained: it is serialised and run inside the page.
 */
function fingerprintInjectionFn(fp) {
  if (!fp || !fp.needsJsInjection) return;

  // Make patched functions look native to Function.prototype.toString
  const nativeText = new WeakMap();
  const origToString = Function.prototype.toString;
  const toStringPatched = {
    toString() {
      if (nativeText.has(this)) return nativeText.get(this);
      return origToString.call(this);
    }
  }.toString;
  nativeText.set(toStringPatched, "function toString() { [native code] }");
  try {
    Object.defineProperty(Function.prototype, "toString", { value: toStringPatched, configurable: true, writable: true, enumerable: false });
  } catch { }
  const markNative = (fn, name) => {
    nativeText.set(fn, `function ${name}() { [native code] }`);
    return fn;
  };

  const defineGetter = (proto, prop, value) => {
    if (!proto) return;
    try {
      const holder = { get [prop]() { return value; } };
      const getter = Object.getOwnPropertyDescriptor(holder, prop).get;
      markNative(getter, `get ${prop}`);
      Object.defineProperty(proto, prop, { get: getter, configurable: true, enumerable: true });
    } catch { }
  };

  const patchMethod = (proto, name, makeImpl) => {
    if (!proto || typeof proto[name] !== "function") return;
    const orig = proto[name];
    const impl = makeImpl(orig);
    const wrapped = { [name](...args) { return impl.apply(this, args); } }[name];
    markNative(wrapped, name);
    try {
      Object.defineProperty(proto, name, { value: wrapped, configurable: true, writable: true, enumerable: false });
    } catch { }
  };

  try {
    if (navigator.webdriver) defineGetter(Navigator.prototype, "webdriver", false);
  } catch { }
  if (fp.platform) defineGetter(Navigator.prototype, "platform", fp.platform);
  if (fp.hardwareConcurrency) defineGetter(Navigator.prototype, "hardwareConcurrency", fp.hardwareConcurrency);
  if (fp.deviceMemory) defineGetter(Navigator.prototype, "deviceMemory", fp.deviceMemory);
  if (Array.isArray(fp.jsLanguages) && fp.jsLanguages.length) {
    const langs = Object.freeze([...fp.jsLanguages]);
    defineGetter(Navigator.prototype, "languages", langs);
    defineGetter(Navigator.prototype, "language", langs[0]);
  }
  if (fp.screen && fp.screen.width && fp.screen.height) {
    defineGetter(Screen.prototype, "width", fp.screen.width);
    defineGetter(Screen.prototype, "height", fp.screen.height);
    defineGetter(Screen.prototype, "availWidth", fp.screen.width);
    defineGetter(Screen.prototype, "availHeight", Math.max(400, fp.screen.height - 40));
    if (fp.screen.colorDepth) {
      defineGetter(Screen.prototype, "colorDepth", fp.screen.colorDepth);
      defineGetter(Screen.prototype, "pixelDepth", fp.screen.pixelDepth || fp.screen.colorDepth);
    }
  }

  // WebGL vendor/renderer (only when presenting a different OS)
  if (fp.webglVendor || fp.webglRenderer) {
    const patchGl = (Ctor) => {
      if (!Ctor) return;
      patchMethod(Ctor.prototype, "getParameter", (orig) => function getParameter(param) {
        if (param === 37445 && fp.webglVendor) return fp.webglVendor;
        if (param === 37446 && fp.webglRenderer) return fp.webglRenderer;
        return orig.call(this, param);
      });
    };
    patchGl(window.WebGLRenderingContext);
    patchGl(window.WebGL2RenderingContext);
  }

  // Deterministic per-profile noise: stable inside one profile, different across profiles
  let h = 2166136261;
  for (const ch of String(fp.seed || "autoflow")) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  const rand = (i) => {
    let x = (h ^ Math.imul(i + 1, 2654435761)) >>> 0;
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    return x / 4294967296;
  };

  if (fp.noise && fp.noise.canvas === true) {
    const noisify = (data) => {
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 0) continue;
        const r = rand(i >> 2);
        if (r < 0.03) {
          const channel = ((r * 1000) % 3) | 0;
          data[i + channel] = data[i + channel] ^ 1;
        }
      }
      return data;
    };
    const ctxType = new WeakMap();
    const C2D = window.CanvasRenderingContext2D;
    const origGetImageData = C2D && C2D.prototype.getImageData;

    patchMethod(HTMLCanvasElement.prototype, "getContext", (orig) => function getContext(type, ...rest) {
      const ctx = orig.call(this, type, ...rest);
      if (ctx && !ctxType.has(this)) ctxType.set(this, String(type));
      return ctx;
    });
    if (C2D) {
      patchMethod(C2D.prototype, "getImageData", (orig) => function getImageData(...args) {
        const img = orig.apply(this, args);
        try { noisify(img.data); } catch { }
        return img;
      });
    }
    const noisyCopy = (canvas) => {
      if (ctxType.get(canvas) !== "2d" || !canvas.width || !canvas.height || !origGetImageData) return null;
      const copy = document.createElement("canvas");
      copy.width = canvas.width;
      copy.height = canvas.height;
      const cctx = copy.getContext("2d");
      cctx.drawImage(canvas, 0, 0);
      const img = origGetImageData.call(cctx, 0, 0, copy.width, copy.height);
      noisify(img.data);
      cctx.putImageData(img, 0, 0);
      return copy;
    };
    patchMethod(HTMLCanvasElement.prototype, "toDataURL", (orig) => function toDataURL(...args) {
      let copy = null;
      try { copy = noisyCopy(this); } catch { }
      return orig.apply(copy || this, args);
    });
    patchMethod(HTMLCanvasElement.prototype, "toBlob", (orig) => function toBlob(...args) {
      let copy = null;
      try { copy = noisyCopy(this); } catch { }
      return orig.apply(copy || this, args);
    });
  }

  if (fp.noise && fp.noise.audio === true && window.AudioBuffer) {
    const touched = new WeakMap();
    const addNoise = (buffer, channel, arr) => {
      let set = touched.get(buffer);
      if (!set) { set = new Set(); touched.set(buffer, set); }
      if (set.has(channel)) return;
      set.add(channel);
      for (let i = 0; i < arr.length; i += 97) {
        arr[i] = arr[i] + (rand(i + channel * 7919) - 0.5) * 1e-7;
      }
    };
    patchMethod(AudioBuffer.prototype, "getChannelData", (orig) => function getChannelData(channel) {
      const arr = orig.call(this, channel);
      try { addNoise(this, channel, arr); } catch { }
      return arr;
    });
  }
}

module.exports = {
  normalizeOsType,
  validateProfileName,
  generateFingerprint,
  loadOrCreateFingerprint,
  resetFingerprint,
  fingerprintInjectionFn,
  hostOsType,
  parseChromeVersion,
  greaseBrands,
  buildRuntimeFingerprint,
  computeFingerprintWarnings
};
