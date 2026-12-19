"use strict";

const SOCIAL_TYPES = [
  { id: "gmail", label: "Gmail" },
  { id: "facebook", label: "Facebook" },
  { id: "tiktok", label: "TikTok" },
  { id: "instagram", label: "Instagram" },
  { id: "threads", label: "Threads" },
  { id: "pinterest", label: "Pinterest" }
];

const SOCIAL_TYPE_IDS = SOCIAL_TYPES.map((t) => t.id);

const SOCIAL_STATUSES = [
  { id: "not_created", label: "Chưa tạo" },
  { id: "created", label: "Đã tạo" },
  { id: "block", label: "Block" }
];

const SOCIAL_STATUS_IDS = SOCIAL_STATUSES.map((s) => s.id);
const COMMON_FIELDS = ["email", "full_name", "password", "birthday", "note"];
const ACCOUNT_FIELDS = ["status", "username", "password", "detail", "note"];

function emptyCommon() {
  return { email: "", full_name: "", password: "", birthday: "", note: "" };
}

function emptyAccount(type) {
  return { type, status: "not_created", username: "", password: "", detail: "", note: "" };
}

function normalizeStatus(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (!raw) return "not_created";
  if (["not_created", "not-created", "chua_tao", "chua-tao", "chưa tạo", "chua tao", "pending", "none"].includes(raw)) {
    return "not_created";
  }
  if (["created", "da_tao", "da-tao", "đã tạo", "da tao", "active", "ok"].includes(raw)) {
    return "created";
  }
  if (["block", "blocked", "ban", "banned"].includes(raw)) {
    return "block";
  }
  if (SOCIAL_STATUS_IDS.includes(raw)) return raw;
  return "not_created";
}

function normalizeType(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (!raw) return null;
  const aliases = {
    gmail: "gmail", google: "gmail", mail: "gmail",
    facebook: "facebook", fb: "facebook",
    tiktok: "tiktok", tt: "tiktok",
    instagram: "instagram", ig: "instagram", insta: "instagram",
    threads: "threads",
    pinterest: "pinterest", pin: "pinterest"
  };
  return aliases[raw] || (SOCIAL_TYPE_IDS.includes(raw) ? raw : null);
}

function pickString(src, key, max = 500) {
  if (src[key] === undefined || src[key] === null) return undefined;
  return String(src[key]).slice(0, max);
}

function normalizeCommon(input = {}) {
  const src = input && typeof input === "object" ? input : {};
  const out = emptyCommon();
  for (const field of COMMON_FIELDS) {
    const value = pickString(src, field);
    if (value !== undefined) out[field] = value;
  }
  if (src.fullName != null && !src.full_name) out.full_name = String(src.fullName).slice(0, 500);
  return out;
}

function normalizeAccount(type, input = {}) {
  const tid = normalizeType(type) || normalizeType(input.type);
  if (!tid) throw Object.assign(new Error(`Loại tài khoản không hợp lệ: ${type || input.type}`), { status: 400 });
  const src = input && typeof input === "object" ? input : {};
  const out = emptyAccount(tid);
  out.status = normalizeStatus(src.status);
  for (const field of ACCOUNT_FIELDS) {
    if (field === "status") continue;
    const value = pickString(src, field);
    if (value !== undefined) out[field] = value;
  }
  if (src.url != null && !src.detail) out.detail = String(src.url).slice(0, 500);
  if (src.link != null && !src.detail) out.detail = String(src.link).slice(0, 500);
  return out;
}

function normalizeSocialAccounts(input) {
  const map = Object.fromEntries(SOCIAL_TYPE_IDS.map((id) => [id, emptyAccount(id)]));
  if (!input) return map;
  if (Array.isArray(input)) {
    for (const item of input) {
      const tid = normalizeType(item?.type || item?.platform || item?.id);
      if (!tid) continue;
      map[tid] = normalizeAccount(tid, item);
    }
    return map;
  }
  if (typeof input === "object") {
    for (const [key, value] of Object.entries(input)) {
      if (key === "common" || key === "socialCommon") continue;
      const tid = normalizeType(key) || normalizeType(value?.type || value?.platform);
      if (!tid) continue;
      map[tid] = normalizeAccount(tid, value && typeof value === "object" ? value : { username: value });
    }
  }
  return map;
}

function migrateCommonFromAccounts(commonInput, accountsInput) {
  const common = normalizeCommon(commonInput);
  const accounts = normalizeSocialAccounts(accountsInput);
  const legacySources = [
    accountsInput?.gmail,
    accountsInput?.facebook,
    ...(Array.isArray(accountsInput) ? accountsInput : Object.values(accountsInput || {}))
  ].filter((item) => item && typeof item === "object");

  for (const field of COMMON_FIELDS) {
    if (common[field]) continue;
    for (const src of legacySources) {
      const value = src[field] ?? (field === "full_name" ? src.fullName : undefined);
      if (value != null && String(value).trim()) {
        common[field] = String(value).slice(0, 500);
        break;
      }
    }
  }
  return { common, accounts };
}

function socialAccountsList(map) {
  const normalized = normalizeSocialAccounts(map);
  return SOCIAL_TYPE_IDS.map((id) => normalized[id]);
}

function mergeAccountForContext(common, account) {
  const c = normalizeCommon(common);
  const a = account && account.type ? normalizeAccount(account.type, account) : emptyAccount(account?.type || "gmail");
  return {
    ...a,
    email: c.email,
    full_name: c.full_name,
    birthday: c.birthday,
    password: a.password || c.password,
    common_note: c.note
  };
}

function socialAccountsForContext(common, accounts) {
  const c = normalizeCommon(common);
  const map = normalizeSocialAccounts(accounts);
  const out = {};
  for (const id of SOCIAL_TYPE_IDS) out[id] = mergeAccountForContext(c, map[id]);
  return out;
}

function normalizeSocialLabels(input) {
  const raw = Array.isArray(input)
    ? input
    : (typeof input === "string" ? input.split(/[,;\s]+/) : []);
  const seen = new Set();
  for (const item of raw) {
    const tid = normalizeType(item);
    if (!tid || seen.has(tid)) continue;
    seen.add(tid);
  }
  return SOCIAL_TYPE_IDS.filter((id) => seen.has(id));
}

function socialLabelMeta(id) {
  return SOCIAL_TYPES.find((t) => t.id === id) || { id, label: id };
}

function normalizeSocialEnabled(value) {
  if (value === undefined || value === null || value === "") return true;
  if (value === false || value === 0) return false;
  if (typeof value === "string") {
    const raw = value.trim().toLowerCase();
    if (["0", "false", "off", "no", "không", "khong"].includes(raw)) return false;
    if (["1", "true", "on", "yes", "có", "co"].includes(raw)) return true;
  }
  return Boolean(value);
}

const SOCIAL_READY_STATUS = "created";

function describeSocialStatus(status) {
  const id = normalizeStatus(status);
  if (id === "block") return "bị block";
  if (id === "created") return "đã tạo";
  return "chưa tạo";
}

function collectFlowSocialMismatches(flow, profileNames, meta = {}) {
  const labels = normalizeSocialLabels(flow?.socialLabels || flow?.labels);
  if (!labels.length) return [];

  const getBundle = typeof meta.getSocialBundle === "function"
    ? (name) => meta.getSocialBundle(name)
    : () => ({ accounts: {} });

  const getEnabled = (name) => {
    if (typeof meta.getSocialEnabled === "function") return meta.getSocialEnabled(name);
    if (typeof meta.getMeta === "function") return normalizeSocialEnabled(meta.getMeta(name)?.socialEnabled);
    return true;
  };

  const names = [...new Set(
    (Array.isArray(profileNames) ? profileNames : [profileNames])
      .map((name) => String(name || "").trim())
      .filter(Boolean)
  )];

  const labelText = labels.map((id) => socialLabelMeta(id).label).join(", ");
  const issues = [];

  for (const profile of names) {
    if (!normalizeSocialEnabled(getEnabled(profile))) {
      issues.push({
        profile,
        label: null,
        status: "social_disabled",
        message: `Profile “${profile}” chưa bật Social — không chạy flow nhãn ${labelText}`
      });
      continue;
    }
    let accounts = null;
    try { accounts = getBundle(profile)?.accounts; } catch { accounts = null; }
    const map = normalizeSocialAccounts(accounts);
    for (const label of labels) {
      const status = map[label]?.status || "not_created";
      if (status === SOCIAL_READY_STATUS) continue;
      const labelName = socialLabelMeta(label).label;
      issues.push({
        profile,
        label,
        status,
        message: `Profile “${profile}” · ${labelName} ${describeSocialStatus(status)} — cần tài khoản đã tạo (không block)`
      });
    }
  }
  return issues;
}

function assertFlowSocialReady(flow, profileNames, meta = {}) {
  const issues = collectFlowSocialMismatches(flow, profileNames, meta);
  if (!issues.length) return issues;
  const err = new Error(issues.map((item) => item.message).join("; "));
  err.status = 400;
  err.code = "social_label_mismatch";
  err.issues = issues;
  throw err;
}

module.exports = {
  SOCIAL_TYPES, SOCIAL_TYPE_IDS, SOCIAL_STATUSES, SOCIAL_STATUS_IDS, SOCIAL_READY_STATUS,
  COMMON_FIELDS, ACCOUNT_FIELDS,
  emptyCommon, emptyAccount, normalizeStatus, normalizeType,
  normalizeCommon, normalizeAccount, normalizeSocialAccounts,
  migrateCommonFromAccounts, socialAccountsList, mergeAccountForContext,
  socialAccountsForContext, normalizeSocialLabels, socialLabelMeta,
  normalizeSocialEnabled, describeSocialStatus, collectFlowSocialMismatches, assertFlowSocialReady
};
