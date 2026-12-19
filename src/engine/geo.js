"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { geoCheck } = require("./proxy");

/** Most common locale for an ISO-3166 country code. */
const COUNTRY_LOCALE = {
  VN: "vi-VN", US: "en-US", GB: "en-GB", CA: "en-CA", AU: "en-AU", NZ: "en-NZ", IE: "en-IE",
  IN: "en-IN", SG: "en-SG", PH: "en-PH", ZA: "en-ZA", NG: "en-NG",
  JP: "ja-JP", KR: "ko-KR", CN: "zh-CN", TW: "zh-TW", HK: "zh-HK",
  TH: "th-TH", ID: "id-ID", MY: "ms-MY", KH: "km-KH", LA: "lo-LA", MM: "my-MM",
  BD: "bn-BD", PK: "ur-PK", LK: "si-LK", NP: "ne-NP",
  DE: "de-DE", AT: "de-AT", CH: "de-CH", FR: "fr-FR", BE: "nl-BE", NL: "nl-NL", LU: "fr-LU",
  ES: "es-ES", PT: "pt-PT", IT: "it-IT", GR: "el-GR", PL: "pl-PL", CZ: "cs-CZ", SK: "sk-SK",
  HU: "hu-HU", RO: "ro-RO", BG: "bg-BG", HR: "hr-HR", RS: "sr-RS", SI: "sl-SI",
  SE: "sv-SE", NO: "nb-NO", DK: "da-DK", FI: "fi-FI", IS: "is-IS", EE: "et-EE", LV: "lv-LV", LT: "lt-LT",
  RU: "ru-RU", UA: "uk-UA", BY: "be-BY", KZ: "kk-KZ", TR: "tr-TR",
  BR: "pt-BR", MX: "es-MX", AR: "es-AR", CO: "es-CO", CL: "es-CL", PE: "es-PE", VE: "es-VE",
  AE: "ar-AE", SA: "ar-SA", EG: "ar-EG", MA: "ar-MA", IL: "he-IL", IR: "fa-IR", IQ: "ar-IQ"
};

/** Old/new IANA aliases that resolve to the same zone. */
const TZ_ALIASES = {
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
  "Europe/Kiev": "Europe/Kyiv",
  "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
  "US/Eastern": "America/New_York",
  "US/Pacific": "America/Los_Angeles"
};

function normalizeTimezone(tz) {
  const v = String(tz || "").trim();
  return TZ_ALIASES[v] || v;
}

function sameTimezone(a, b) {
  if (!a || !b) return false;
  return normalizeTimezone(a) === normalizeTimezone(b);
}

function localeForCountry(countryCode) {
  return COUNTRY_LOCALE[String(countryCode || "").toUpperCase()] || "en-US";
}

function isValidTimezone(tz) {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function systemGeo() {
  const opts = Intl.DateTimeFormat().resolvedOptions();
  let locale = opts.locale || "en-US";
  if (!/^[a-z]{2,3}-[A-Z]{2}$/.test(locale)) {
    const envLang = String(process.env.LANG || "").split(".")[0].replace("_", "-");
    locale = /^[a-z]{2,3}-[A-Z]{2}$/.test(envLang) ? envLang : "en-US";
  }
  return { timezone: opts.timeZone || "UTC", locale };
}

function geoFile(profileDir) {
  return path.join(profileDir, "geo.json");
}

function readCachedGeo(profileDir) {
  try {
    const data = JSON.parse(fs.readFileSync(geoFile(profileDir), "utf8"));
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}

function writeCachedGeo(profileDir, geo) {
  fs.mkdirSync(profileDir, { recursive: true });
  fs.writeFileSync(geoFile(profileDir), JSON.stringify(geo, null, 2), "utf8");
}

/**
 * Decide the timezone & locale a profile should present on this launch.
 *
 * - Pinned values (profile.timezone / profile.locale) always win.
 * - Unpinned + proxy: follow the proxy's exit IP (live lookup, cached to geo.json;
 *   a failed lookup falls back to the last known location).
 * - Unpinned + no proxy: follow this machine's own timezone/locale.
 */
async function resolveEffectiveGeo({ profile, profileDir, lookup = geoCheck, timeoutMs = 8000, refresh = true } = {}) {
  const pinnedTz = profile?.timezone ? String(profile.timezone).trim() : "";
  const pinnedLocale = profile?.locale ? String(profile.locale).trim() : "";
  const warnings = [];
  let geo = profileDir ? readCachedGeo(profileDir) : null;
  let source = "system";

  if (profile?.proxy) {
    const needLookup = refresh && !(pinnedTz && pinnedLocale);
    if (needLookup) {
      try {
        const res = await lookup(profile.proxy, { timeout: timeoutMs });
        geo = {
          ip: res.ip || null,
          country: res.country || null,
          country_code: res.country_code || null,
          city: res.city || null,
          timezone: res.timezone || null,
          isp: res.isp || null,
          checkedAt: new Date().toISOString(),
          proxy: profile.proxy_masked || undefined
        };
        if (profileDir) writeCachedGeo(profileDir, geo);
        source = "proxy";
      } catch (err) {
        if (geo?.timezone) {
          source = "proxy-cache";
          warnings.push({
            level: "warn",
            code: "geo_lookup_failed",
            message: `Không tra được vị trí IP proxy (${err.message}); dùng vị trí đã lưu lúc ${geo.checkedAt || "trước đó"}.`
          });
        } else {
          source = "fallback";
          warnings.push({
            level: "warn",
            code: "geo_unknown",
            message: `Không xác định được vị trí IP proxy (${err.message}); timezone/locale có thể không khớp IP.`
          });
        }
      }
    } else {
      source = geo?.timezone ? "proxy-cache" : "pinned";
    }
  }

  const sys = systemGeo();
  let timezone;
  let locale;
  if (profile?.proxy && geo?.timezone && isValidTimezone(geo.timezone)) {
    timezone = pinnedTz || geo.timezone;
    locale = pinnedLocale || localeForCountry(geo.country_code);
  } else if (profile?.proxy) {
    timezone = pinnedTz || sys.timezone;
    locale = pinnedLocale || sys.locale;
  } else {
    timezone = pinnedTz || sys.timezone;
    locale = pinnedLocale || sys.locale;
    source = pinnedTz || pinnedLocale ? "pinned" : "system";
  }
  if (pinnedTz && pinnedLocale) source = "pinned";

  if (profile?.proxy && pinnedTz && geo?.timezone && !sameTimezone(pinnedTz, geo.timezone)) {
    warnings.push({
      level: "warn",
      code: "timezone_mismatch",
      message: `Timezone đã ghim (${pinnedTz}) khác timezone IP proxy (${geo.timezone}${geo.country_code ? `, ${geo.country_code}` : ""}).`
    });
  }

  const base = locale.split("-")[0];
  const languages = [...new Set(base === "en" ? [locale, "en"] : [locale, base, "en-US", "en"])];

  return { timezone, locale, languages, source, geo, warnings };
}

module.exports = {
  COUNTRY_LOCALE,
  localeForCountry,
  normalizeTimezone,
  sameTimezone,
  isValidTimezone,
  systemGeo,
  readCachedGeo,
  writeCachedGeo,
  resolveEffectiveGeo
};
