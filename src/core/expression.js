"use strict";

function normalizePath(path) {
  return String(path || "")
    .trim()
    .replace(/\[(\d+)\]/g, ".$1")
    .replace(/\[["']([^"']+)["']\]/g, ".$1")
    .replace(/^\.+|\.+$/g, "")
    .replace(/\.{2,}/g, ".");
}

function getPath(root, path) {
  if (!path) return root;
  const normalized = normalizePath(path).replace(/^table(\.|$)/, "storage$1");
  const parts = normalized.split(".").filter(Boolean);
  let current = root;
  for (const part of parts) {
    if (current === null || current === undefined) return undefined;
    if (Array.isArray(current) && /^\d+$/.test(part)) current = current[Number(part)];
    else current = current[part];
  }
  return current;
}

function setPath(root, path, value) {
  const parts = normalizePath(path).split(".").filter(Boolean);
  if (!parts.length) return value;
  let current = root;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i];
    if (current[part] === undefined || current[part] === null || typeof current[part] !== "object") {
      current[part] = {};
    }
    current = current[part];
  }
  current[parts.at(-1)] = value;
  return root;
}

function stringifyValue(value) {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value && typeof value === "object" && !Array.isArray(value) && Object.prototype.hasOwnProperty.call(value, "data")) {
    return stringifyValue(value.data);
  }
  try { return JSON.stringify(value); } catch { return String(value); }
}

function splitArgs(argsText) {
  const args = [];
  let current = "";
  let quote = null;
  let depth = 0;
  for (const ch of String(argsText || "")) {
    if (quote) {
      current += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === "(" || ch === "[") {
      depth += 1;
      current += ch;
      continue;
    }
    if (ch === ")" || ch === "]") {
      depth = Math.max(0, depth - 1);
      current += ch;
      continue;
    }
    if (ch === "," && depth === 0) {
      args.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) args.push(current.trim());
  return args;
}

function resolveArg(arg, context) {
  const text = String(arg || "").trim();
  if (!text) return "";
  if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) {
    return text.slice(1, -1);
  }
  if (text.startsWith("[") && text.endsWith("]")) {
    return getPath(context, text.slice(1, -1).trim());
  }
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
  if (/^(true|false)$/i.test(text)) return /^true$/i.test(text);
  return getPath(context, text);
}

function pad2(n) { return String(n).padStart(2, "0"); }

function formatDate(date, format) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const map = {
    yyyy: String(d.getFullYear()),
    yy: String(d.getFullYear()).slice(-2),
    MM: pad2(d.getMonth() + 1),
    M: String(d.getMonth() + 1),
    dd: pad2(d.getDate()),
    d: String(d.getDate()),
    HH: pad2(d.getHours()),
    hh: pad2(((d.getHours() + 11) % 12) + 1),
    mm: pad2(d.getMinutes()),
    ss: pad2(d.getSeconds()),
    timestamp: String(d.getTime())
  };
  if (!format || format === "timestamp") return map.timestamp;
  return String(format).replace(/yyyy|yy|MM|M|dd|d|HH|hh|mm|ss|timestamp/g, (token) => map[token] || token);
}

function randData(pattern) {
  const sets = {
    l: "abcdefghijklmnopqrstuvwxyz",
    u: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    d: "0123456789",
    f: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ",
    s: "!@#$%^&*",
    m: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
    n: "abcdefghijklmnopqrstuvwxyz0123456789",
    a: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%"
  };
  return String(pattern || "").replace(/\?([ludfsmna])/g, (_m, key) => {
    const pool = sets[key] || sets.a;
    return pool[Math.floor(Math.random() * pool.length)];
  });
}

function evaluateBuiltinFunction(expr, context) {
  const match = String(expr || "").trim().match(/^\$([a-zA-Z_][\w]*)\s*\((.*)\)\s*$/s);
  if (!match) return undefined;
  const name = match[1];
  const args = splitArgs(match[2]).map((arg) => resolveArg(arg, context));
  switch (name) {
    case "date": {
      if (args.length === 0) return formatDate(new Date(), "yyyy-MM-dd");
      if (args.length === 1) {
        const only = args[0];
        if (typeof only === "string" && /yyyy|MM|dd|HH|hh|mm|ss|timestamp/i.test(only)) {
          return formatDate(new Date(), only);
        }
        return formatDate(only, "yyyy-MM-dd");
      }
      return formatDate(args[0], args[1]);
    }
    case "rand": {
      const min = args.length ? Number(args[0]) || 0 : 0;
      const max = args.length > 1 ? Number(args[1]) : (args.length ? min + 1 : 100);
      return min + Math.random() * (max - min);
    }
    case "randint": {
      const min = Math.ceil(args.length ? Number(args[0]) || 0 : 0);
      const max = Math.floor(args.length > 1 ? Number(args[1]) : (args.length ? min : 100));
      return Math.floor(Math.random() * (max - min + 1)) + min;
    }
    case "getLength": {
      const value = args[0];
      if (Array.isArray(value) || typeof value === "string") return value.length;
      if (value && typeof value === "object") return Object.keys(value).length;
      return 0;
    }
    case "getOTP": {
      try {
        const { generateTotp } = require("./data-actions");
        return generateTotp(String(args[0] || ""));
      } catch {
        return "";
      }
    }
    case "randData":
      return randData(args[0]);
    case "randPick": {
      const list = Array.isArray(args[0]) ? args[0] : [];
      if (!list.length) return "";
      return list[Math.floor(Math.random() * list.length)];
    }
    case "randDate": {
      const min = args[0] ? new Date(args[0]).getTime() : Date.now() - 86400000 * 30;
      const max = args[1] ? new Date(args[1]).getTime() : Date.now();
      const t = min + Math.random() * Math.max(0, max - min);
      return formatDate(new Date(t), args[2] || "yyyy-MM-dd");
    }
    default:
      return undefined;
  }
}

function resolveExpression(expr, context) {
  const trimmed = String(expr || "").trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("!!")) {
    const code = trimmed.slice(2).trim();
    if (!/^[0-9+\-*/%().\sA-Za-z_$\[\]'"`,?:!<>=&|]+$/.test(code)) return "";
    if (/\b(require|process|global|Function|eval|import|window|document)\b/.test(code)) return "";
    try {
      // eslint-disable-next-line no-new-func
      return Function(`"use strict"; return (${code});`)();
    } catch {
      return "";
    }
  }
  if (trimmed.startsWith("$")) {
    const result = evaluateBuiltinFunction(trimmed, context);
    if (result !== undefined) return result;
  }
  return getPath(context, trimmed);
}

function substitute(template, context) {
  if (typeof template !== "string") return template;
  const enriched = context && typeof context === "object"
    ? { ...context, table: context.table ?? context.storage }
    : context;
  return template.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_match, expr) => {
    const value = resolveExpression(expr, enriched);
    return stringifyValue(value);
  });
}

function deepSubstitute(value, context) {
  if (typeof value === "string") return substitute(value, context);
  if (Array.isArray(value)) return value.map((item) => deepSubstitute(item, context));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, deepSubstitute(item, context)]));
  }
  return value;
}

function compareValues(leftRaw, op, rightRaw) {
  const left = String(leftRaw).trim().replace(/^["']|["']$/g, "");
  const right = String(rightRaw).trim().replace(/^["']|["']$/g, "");
  if ((op === "includes" || op === "contains" || op === "contains_i" || op === "cni"
    || op === "not_contains" || op === "not_contains_i" || op === "nci"
    || op === "starts_with" || op === "stw" || op === "ends_with" || op === "enw") && right === "") {
    return op === "not_contains" || op === "not_contains_i" || op === "nci";
  }
  if (op === "includes" || op === "contains") return left.includes(right);
  if (op === "contains_i" || op === "cni") return left.toLowerCase().includes(right.toLowerCase());
  if (op === "not_contains") return !left.includes(right);
  if (op === "not_contains_i" || op === "nci") return !left.toLowerCase().includes(right.toLowerCase());
  if (op === "starts_with" || op === "stw") return left.startsWith(right);
  if (op === "ends_with" || op === "enw") return left.endsWith(right);
  if (op === "eq_i" || op === "eqi") return left.toLowerCase() === right.toLowerCase();
  const leftNum = Number(left);
  const rightNum = Number(right);
  const numeric = Number.isFinite(leftNum) && Number.isFinite(rightNum) && left !== "" && right !== "";
  const a = numeric ? leftNum : left;
  const b = numeric ? rightNum : right;
  switch (op) {
    case "==": return a == b; // eslint-disable-line eqeqeq
    case "!=": return a != b; // eslint-disable-line eqeqeq
    case "<": return a < b;
    case "<=": return a <= b;
    case ">": return a > b;
    case ">=": return a >= b;
    default: return false;
  }
}

function evaluateAtom(atom) {
  const text = String(atom || "").trim();
  if (!text) return false;
  if (/^(true|false)$/i.test(text)) return /^true$/i.test(text);
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text) !== 0;
  const contains = text.match(/^(.*?)\s+(contains|includes)(?:\s+(.*))?$/i);
  if (contains) return compareValues(contains[1], "contains", contains[3] || "");
  const containsEmptyLeft = text.match(/^(contains|includes)(?:\s+(.*))?$/i);
  if (containsEmptyLeft) return compareValues("", "contains", containsEmptyLeft[2] || "");
  const compare = text.match(/^(.*?)\s*(==|!=|<=|>=|<|>)\s*(.*)$/);
  if (compare && compare[2]) return compareValues(compare[1], compare[2], compare[3]);
  return Boolean(text) && text !== "0" && text.toLowerCase() !== "false";
}

function evaluateExpression(expression, context) {
  const rendered = substitute(String(expression || ""), context).trim();
  if (!rendered) return false;
  if (rendered.includes("||")) {
    return rendered.split("||").map((part) => part.trim()).some((part) => evaluateAtom(part));
  }
  if (rendered.includes("&&")) {
    return rendered.split("&&").map((part) => part.trim()).every((part) => evaluateAtom(part));
  }
  return evaluateAtom(rendered);
}

const RULE_OPS = new Set([
  "==", "!=", "<", "<=", ">", ">=",
  "contains", "contains_i", "not_contains", "not_contains_i",
  "starts_with", "ends_with", "eq_i",
  "empty", "not_empty", "regex", "truthy", "falsy"
]);

function isEmptyValue(left) {
  return left == null || left === "" || (Array.isArray(left) && !left.length);
}

function evaluateRule(rule, context) {
  if (!rule || typeof rule !== "object") return false;
  const left = substitute(String(rule.left ?? ""), context);
  const right = substitute(String(rule.right ?? ""), context);
  const op = String(rule.op || "==");
  if (op === "empty") return isEmptyValue(left);
  if (op === "not_empty") return !isEmptyValue(left);
  if (op === "truthy") return Boolean(left) && left !== "0" && String(left).toLowerCase() !== "false";
  if (op === "falsy") return isEmptyValue(left) || left === "0" || String(left).toLowerCase() === "false";
  if (op === "regex") {
    try { return new RegExp(String(right)).test(String(left)); } catch { return false; }
  }
  return compareValues(left, op, right);
}

function evaluateRules(rules, context, match = "all") {
  if (!Array.isArray(rules) || !rules.length) return false;
  const mode = String(match || "all").toLowerCase();
  if (mode === "any") return rules.some((rule) => evaluateRule(rule, context));
  if (mode === "all") return rules.every((rule) => evaluateRule(rule, context));
  let result = evaluateRule(rules[0], context);
  for (let i = 1; i < rules.length; i += 1) {
    const join = String(rules[i].join || rules[i - 1].joinNext || "and").toLowerCase();
    const next = evaluateRule(rules[i], context);
    result = join === "or" ? (result || next) : (result && next);
  }
  return result;
}

function rulesToExpression(rules, match = "all") {
  if (!Array.isArray(rules) || !rules.length) return "";
  const mode = String(match || "all").toLowerCase();
  const atoms = rules.map((rule) => {
    const left = String(rule.left ?? "").trim() || '""';
    const right = String(rule.right ?? "").trim();
    const op = String(rule.op || "==");
    if (op === "empty") return `(${left} == "")`;
    if (op === "not_empty") return `(${left} != "")`;
    if (op === "truthy") return left;
    if (op === "falsy") return `!(${left})`;
    if (op === "contains" || op === "contains_i") return `${left} contains ${right}`;
    if (op === "not_contains" || op === "not_contains_i") return `!(${left} contains ${right})`;
    if (op === "starts_with" || op === "ends_with") return `${left} contains ${right}`;
    if (op === "eq_i" || op === "regex") return `${left} == ${right}`;
    return `${left} ${op} ${right}`;
  });
  if (mode === "any") return atoms.join(" || ");
  if (mode === "all") return atoms.join(" && ");
  return rules.map((rule, index) => {
    const atom = atoms[index];
    if (index === 0) return atom;
    const join = String(rule.join || "and").toLowerCase() === "or" ? "||" : "&&";
    return `${join} ${atom}`;
  }).join(" ");
}

module.exports = {
  getPath, setPath, substitute, deepSubstitute, evaluateExpression, stringifyValue,
  evaluateRules, evaluateRule, rulesToExpression, RULE_OPS,
  normalizePath, resolveExpression, evaluateBuiltinFunction
};
