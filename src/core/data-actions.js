"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { getPath, setPath } = require("./expression");
const { shouldAssign, assignName } = require("./step-options");

function resolveUnderRoot(root, relativePath) {
  if (!root) throw new Error("Thư mục dữ liệu chưa được cấu hình");
  const cleaned = String(relativePath || "").replace(/^[/\\]+/, "");
  if (!cleaned || cleaned.includes("\0")) throw new Error("Đường dẫn file không hợp lệ");
  const resolved = path.resolve(root, cleaned);
  const rootResolved = path.resolve(root);
  if (resolved !== rootResolved && !resolved.startsWith(rootResolved + path.sep)) {
    throw new Error("Không được đọc/ghi ngoài thư mục dữ liệu ứng dụng");
  }
  return resolved;
}

function listUnderRoot(root, relativePath = "") {
  if (!root) throw new Error("Thư mục dữ liệu chưa được cấu hình");
  const rootResolved = path.resolve(root);
  const cleaned = String(relativePath || "").replace(/^[/\\]+/, "").replace(/\\/g, "/");
  if (cleaned.includes("\0") || cleaned.split("/").includes("..")) {
    throw Object.assign(new Error("Đường dẫn không hợp lệ"), { status: 400 });
  }
  const target = cleaned ? resolveUnderRoot(root, cleaned) : rootResolved;
  if (!fs.existsSync(target)) throw Object.assign(new Error("Không tìm thấy thư mục"), { status: 404 });
  const stat = fs.statSync(target);
  if (!stat.isDirectory()) throw Object.assign(new Error("Không phải thư mục"), { status: 400 });
  const entries = fs.readdirSync(target, { withFileTypes: true })
    .filter((entry) => !entry.name.startsWith("."))
    .map((entry) => {
      const rel = cleaned ? `${cleaned}/${entry.name}` : entry.name;
      const abs = path.join(target, entry.name);
      let size = null;
      try { if (entry.isFile()) size = fs.statSync(abs).size; } catch {}
      return {
        name: entry.name,
        path: rel.replace(/\\/g, "/"),
        type: entry.isDirectory() ? "dir" : "file",
        size
      };
    })
    .sort((a, b) => (a.type !== b.type ? (a.type === "dir" ? -1 : 1) : a.name.localeCompare(b.name, "vi")));
  const parent = cleaned.includes("/")
    ? cleaned.slice(0, cleaned.lastIndexOf("/"))
    : (cleaned ? "" : null);
  return { root: rootResolved, path: cleaned, parent, entries };
}

function ensureParent(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function readClipboard() {
  if (process.platform === "darwin") return execFileSync("pbpaste", { encoding: "utf8" });
  if (process.platform === "linux") {
    try { return execFileSync("xclip", ["-selection", "clipboard", "-o"], { encoding: "utf8" }); } catch {}
    try { return execFileSync("xsel", ["--clipboard", "--output"], { encoding: "utf8" }); } catch {}
  }
  if (process.platform === "win32") {
    return execFileSync("powershell.exe", ["-NoProfile", "-Command", "Get-Clipboard"], { encoding: "utf8", windowsHide: true });
  }
  throw new Error("Không truy cập được clipboard trên hệ điều hành này");
}

function writeClipboard(text) {
  const payload = String(text ?? "");
  if (process.platform === "darwin") {
    execFileSync("pbcopy", { input: payload, encoding: "utf8" });
    return;
  }
  if (process.platform === "linux") {
    try { execFileSync("xclip", ["-selection", "clipboard"], { input: payload, encoding: "utf8" }); return; } catch {}
    try { execFileSync("xsel", ["--clipboard", "--input"], { input: payload, encoding: "utf8" }); return; } catch {}
  }
  if (process.platform === "win32") {
    execFileSync("powershell.exe", ["-NoProfile", "-Command", "Set-Clipboard -Value $input"], { input: payload, encoding: "utf8", windowsHide: true });
    return;
  }
  throw new Error("Không ghi được clipboard trên hệ điều hành này");
}

/** RFC 6238 TOTP (SHA-1, 30s, 6 digits). */
function generateTotp(secret, now = Date.now()) {
  const cleaned = String(secret || "").replace(/\s+/g, "").toUpperCase();
  if (!cleaned) throw new Error("Secret 2FA trống");
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of cleaned) {
    const val = alphabet.indexOf(ch);
    if (val < 0) continue;
    bits += val.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  if (!bytes.length) throw new Error("Secret 2FA không hợp lệ");
  const key = Buffer.from(bytes);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 1000 / 30)));
  const hmac = crypto.createHmac("sha1", key).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code = ((hmac[offset] & 0x7f) << 24)
    | ((hmac[offset + 1] & 0xff) << 16)
    | ((hmac[offset + 2] & 0xff) << 8)
    | (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, "0");
}

function resolveArray(source, context) {
  const raw = String(source || "").trim();
  const pathExpr = raw.replace(/^\{\{\s*|\s*\}\}$/g, "");
  let value = getPath(context, pathExpr);
  if (!Array.isArray(value) && pathExpr && !pathExpr.startsWith("storage.") && !pathExpr.startsWith("variables.")) {
    value = getPath(context, `storage.${pathExpr}`);
    if (!Array.isArray(value)) value = getPath(context, `variables.${pathExpr}`);
  }
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) value = parsed;
      else value = value.split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
    } catch {
      value = value.split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
    }
  }
  return value;
}

function loadXlsx() {
  try { return require("xlsx"); } catch {
    throw new Error("Thiếu package xlsx. Chạy: npm install xlsx");
  }
}

function maybeAssignVar(step, context, value) {
  if (!shouldAssign(step)) return;
  const name = assignName(step);
  if (name) setPath(context.variables, name, value);
}

function parseMapping(raw) {
  if (Array.isArray(raw)) {
    return raw.map((item) => ({
      from: String(item?.from ?? item?.source ?? "").trim(),
      to: String(item?.to ?? item?.target ?? item?.from ?? "").trim()
    })).filter((item) => item.from && item.to);
  }
  const text = String(raw || "").trim();
  if (!text) return [];
  if (text.startsWith("[")) {
    try { return parseMapping(JSON.parse(text)); } catch {}
  }
  return text.split(/\r?\n/).map((line) => {
    const parts = line.split(/\s*(?:=>|->|=)\s*/);
    const from = String(parts[0] || "").trim();
    const to = String(parts[1] || parts[0] || "").trim();
    return { from, to };
  }).filter((item) => item.from && item.to);
}

function mapRecord(record, mapping) {
  if (!mapping.length) return record;
  const out = {};
  for (const rule of mapping) {
    out[rule.to] = record && typeof record === "object" && !Array.isArray(record)
      ? (getPath(record, rule.from) ?? record[rule.from])
      : record;
  }
  return out;
}

function toCsv(rows) {
  const list = Array.isArray(rows) ? rows : [rows];
  if (!list.length) return "";
  const keys = [...new Set(list.flatMap((row) => (row && typeof row === "object" ? Object.keys(row) : ["value"])))];
  const escape = (value) => {
    const text = value == null ? "" : String(value);
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [keys.join(",")];
  for (const row of list) {
    if (row && typeof row === "object" && !Array.isArray(row)) {
      lines.push(keys.map((key) => escape(row[key])).join(","));
    } else {
      lines.push(escape(row));
    }
  }
  return lines.join("\n");
}

function runZipAction(step, filesRoot) {
  const action = String(step.action || "zip").toLowerCase() === "unzip" ? "unzip" : "zip";
  if (action === "zip") {
    const source = resolveUnderRoot(filesRoot, step.sourcePath || step.path);
    const output = resolveUnderRoot(filesRoot, step.outputZip || "archive.zip");
    ensureParent(output);
    if (!fs.existsSync(source)) throw new Error(`zip: không tìm thấy ${step.sourcePath}`);
    if (process.platform === "win32") {
      execFileSync("powershell.exe", [
        "-NoProfile", "-Command",
        `Compress-Archive -Path '${source.replace(/'/g, "''")}' -DestinationPath '${output.replace(/'/g, "''")}' -Force`
      ], { timeout: 120_000, windowsHide: true });
    } else {
      execFileSync("zip", ["-r", "-q", output, path.basename(source)], { cwd: path.dirname(source), timeout: 120_000 });
    }
    return { action: "zip", path: output };
  }
  const zipFile = resolveUnderRoot(filesRoot, step.zipFilePath || step.path);
  const dest = resolveUnderRoot(filesRoot, step.destDir || "unzipped");
  fs.mkdirSync(dest, { recursive: true });
  if (!fs.existsSync(zipFile)) throw new Error(`unzip: không tìm thấy ${step.zipFilePath}`);
  if (process.platform === "win32") {
    execFileSync("powershell.exe", [
      "-NoProfile", "-Command",
      `Expand-Archive -Path '${zipFile.replace(/'/g, "''")}' -DestinationPath '${dest.replace(/'/g, "''")}' -Force`
    ], { timeout: 120_000, windowsHide: true });
  } else {
    execFileSync("unzip", ["-o", "-q", zipFile, "-d", dest], { timeout: 120_000 });
  }
  return { action: "unzip", path: dest };
}

function runCommand(step, filesRoot) {
  const command = String(step.command || "").trim();
  if (!command) throw new Error("command: lệnh trống");
  const timeout = Math.min(Math.max(Number(step.timeout) || 30_000, 100), 120_000);
  const cwd = filesRoot ? path.resolve(filesRoot) : process.cwd();
  let stdout = "";
  let stderr = "";
  let code = 0;
  try {
    if (process.platform === "win32") {
      stdout = execFileSync("cmd.exe", ["/d", "/s", "/c", command], {
        cwd, timeout, encoding: "utf8", windowsHide: true, maxBuffer: 2_000_000
      });
    } else {
      stdout = execFileSync("/bin/bash", ["-lc", command], {
        cwd, timeout, encoding: "utf8", maxBuffer: 2_000_000
      });
    }
  } catch (error) {
    code = Number(error.status) || 1;
    stdout = String(error.stdout || "");
    stderr = String(error.stderr || error.message || "");
    if (step.throwOnError !== false) {
      throw new Error(`command thất bại (code ${code}): ${stderr || stdout || error.message}`);
    }
  }
  let value = stdout;
  if (step.regex) {
    try {
      const match = String(stdout).match(new RegExp(step.regex));
      value = match ? (match[1] !== undefined ? match[1] : match[0]) : "";
    } catch {}
  }
  return { code, stdout, stderr, value };
}

/** Node-side JS transform step (`js_code`). */
function runNodeJsCode(step, context) {
  const code = String(step.code || "").trim();
  if (!code) return { ok: true, result: undefined };
  const vars = context.variables || (context.variables = {});
  const RefData = (scope, key) => {
    if (scope === "variables") return key ? getPath(vars, key) : vars;
    if (scope === "storage" || scope === "table") return key ? getPath(context.storage || {}, key) : (context.storage || {});
    if (scope === "loopData") return key ? getPath(context.loopData || {}, key) : (context.loopData || {});
    return key ? getPath(context, `${scope}.${key}`) : context[scope];
  };
  const SetVariable = (name, value) => {
    if (name) setPath(vars, name, value);
  };
  let nextBlockCalled = false;
  const NextBlock = () => { nextBlockCalled = true; };
  // eslint-disable-next-line no-new-func
  const fn = new Function("RefData", "SetVariable", "NextBlock", "variables", "context", code);
  const result = fn(RefData, SetVariable, NextBlock, vars, context);
  if (result !== undefined) maybeAssignVar(step, context, result);
  return { ok: true, result, nextBlock: nextBlockCalled };
}

function executeDataAction(step, context, { filesRoot } = {}) {
  switch (step.type) {
    case "js_code":
      return runNodeJsCode(step, context);
    case "clipboard_read": {
      const text = readClipboard();
      if (step.variable) setPath(context.variables, step.variable, text);
      return { text };
    }
    case "clipboard_write": {
      writeClipboard(step.text);
      return { message: "Đã ghi clipboard" };
    }
    case "read_file": {
      const filePath = resolveUnderRoot(filesRoot, step.path);
      const content = fs.readFileSync(filePath, "utf8");
      if (step.variable) setPath(context.variables, step.variable, content);
      return { path: filePath, length: content.length };
    }
    case "write_file": {
      const filePath = resolveUnderRoot(filesRoot, step.path);
      ensureParent(filePath);
      fs.writeFileSync(filePath, String(step.content ?? ""), "utf8");
      return { path: filePath, length: String(step.content ?? "").length };
    }
    case "get_file_path": {
      const filePath = resolveUnderRoot(filesRoot, step.path);
      if (step.variable) setPath(context.variables, step.variable, filePath);
      return { path: filePath };
    }
    case "excel_read": {
      const XLSX = loadXlsx();
      const filePath = resolveUnderRoot(filesRoot, step.path);
      const workbook = XLSX.readFile(filePath);
      const sheetName = step.sheet && workbook.Sheets[step.sheet] ? step.sheet : workbook.SheetNames[0];
      const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: "" });
      if (step.variable) setPath(context.variables, step.variable, rows);
      return { sheet: sheetName, rows: rows.length };
    }
    case "excel_write": {
      const XLSX = loadXlsx();
      const filePath = resolveUnderRoot(filesRoot, step.path);
      ensureParent(filePath);
      const rows = resolveArray(step.source, context);
      if (!Array.isArray(rows)) throw new Error("excel_write: source phải là mảng");
      const sheet = XLSX.utils.json_to_sheet(rows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, sheet, step.sheet || "Sheet1");
      XLSX.writeFile(workbook, filePath);
      return { path: filePath, rows: rows.length };
    }
    case "generate_2fa": {
      const otp = generateTotp(step.secret);
      if (step.variable) setPath(context.variables, step.variable, otp);
      return { otp };
    }
    case "random": {
      let value;
      if (step.length > 0) {
        const charset = step.charset || "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        const chars = [];
        for (let i = 0; i < step.length; i += 1) chars.push(charset[crypto.randomInt(0, charset.length)]);
        value = chars.join("");
      } else {
        const lo = Math.min(Number(step.min), Number(step.max));
        const hi = Math.max(Number(step.min), Number(step.max));
        value = lo === hi ? lo : crypto.randomInt(Math.floor(lo), Math.floor(hi) + 1);
      }
      if (step.variable) setPath(context.variables, step.variable, value);
      return { value };
    }
    case "increase_variable": {
      const current = Number(getPath(context.variables, step.variable) || 0);
      const next = (Number.isFinite(current) ? current : 0) + Number(step.amount || 1);
      setPath(context.variables, step.variable, next);
      return { variable: step.variable, value: next };
    }
    case "slice_variable": {
      const raw = String(getPath(context.variables, step.variable) ?? "");
      const sliced = step.end === undefined ? raw.slice(step.start || 0) : raw.slice(step.start || 0, step.end);
      setPath(context.variables, step.output || step.variable, sliced);
      return { value: sliced };
    }
    case "regex_variable": {
      const raw = String(getPath(context.variables, step.variable) ?? "");
      let re;
      try { re = new RegExp(step.pattern, step.flags || ""); } catch (error) {
        throw new Error(`Regex không hợp lệ: ${error.message}`);
      }
      const match = raw.match(re);
      const value = match ? (match[1] !== undefined ? match[1] : match[0]) : "";
      setPath(context.variables, step.output || step.variable, value);
      return { value, matched: Boolean(match) };
    }
    case "split_data": {
      const raw = getPath(context, String(step.source).replace(/^\{\{\s*|\s*\}\}$/g, "")) ?? getPath(context.variables, step.source) ?? step.source;
      const text = typeof raw === "string" ? raw : JSON.stringify(raw);
      const parts = text.split(step.separator || ",").map((s) => s.trim());
      if (step.variable) setPath(context.variables, step.variable, parts);
      return { parts, count: parts.length };
    }
    case "sort_data": {
      const arr = resolveArray(step.source, context);
      if (!Array.isArray(arr)) throw new Error("sort_data: source phải là mảng");
      const sorted = [...arr].sort((a, b) => {
        const av = step.key ? getPath({ item: a }, `item.${step.key}`) ?? a?.[step.key] ?? a : a;
        const bv = step.key ? getPath({ item: b }, `item.${step.key}`) ?? b?.[step.key] ?? b : b;
        if (av === bv) return 0;
        const cmp = av > bv ? 1 : -1;
        return step.order === "desc" ? -cmp : cmp;
      });
      if (step.variable) setPath(context.variables, step.variable, sorted);
      return { count: sorted.length };
    }
    case "insert_data": {
      const arr = resolveArray(step.source, context);
      if (!Array.isArray(arr)) throw new Error("insert_data: source phải là mảng");
      let value = step.value;
      if (typeof value === "string" && (value.startsWith("{") || value.startsWith("["))) {
        try { value = JSON.parse(value); } catch {}
      }
      const next = [...arr];
      if (step.index < 0 || step.index >= next.length) next.push(value);
      else next.splice(step.index, 0, value);
      const pathExpr = String(step.source).replace(/^\{\{\s*|\s*\}\}$/g, "");
      if (pathExpr.startsWith("storage.")) setPath(context, pathExpr, next);
      else setPath(context.variables, pathExpr.replace(/^variables\./, ""), next);
      return { count: next.length };
    }
    case "delete_data": {
      const arr = resolveArray(step.source, context);
      if (!Array.isArray(arr)) throw new Error("delete_data: source phải là mảng");
      const next = [...arr];
      if (step.index >= next.length) throw new Error("delete_data: index ngoài phạm vi");
      next.splice(step.index, 1);
      const pathExpr = String(step.source).replace(/^\{\{\s*|\s*\}\}$/g, "");
      if (pathExpr.startsWith("storage.")) setPath(context, pathExpr, next);
      else setPath(context.variables, pathExpr.replace(/^variables\./, ""), next);
      return { count: next.length };
    }
    case "file_action": {
      const action = String(step.action || "list").toLowerCase();
      const filePath = resolveUnderRoot(filesRoot, step.path || step.filePath);
      if (action === "list") {
        if (!fs.existsSync(filePath)) return { action, entries: [], count: 0 };
        const stat = fs.statSync(filePath);
        if (!stat.isDirectory()) throw new Error("file_action list: path phải là thư mục");
        const entries = fs.readdirSync(filePath).map((name) => {
          const full = path.join(filePath, name);
          const info = fs.statSync(full);
          return { name, path: full, type: info.isDirectory() ? "dir" : "file", size: info.size };
        });
        maybeAssignVar(step, context, entries);
        return { action, entries, count: entries.length };
      }
      if (action === "mkdir") { fs.mkdirSync(filePath, { recursive: true }); return { action, path: filePath }; }
      if (action === "delete") { if (fs.existsSync(filePath)) fs.rmSync(filePath, { recursive: true, force: true }); return { action, path: filePath }; }
      if (action === "append") { ensureParent(filePath); fs.appendFileSync(filePath, String(step.content ?? step.inputData ?? ""), "utf8"); return { action, path: filePath }; }
      if (action === "copy" || action === "move") {
        const dest = resolveUnderRoot(filesRoot, step.destPath || step.destination);
        ensureParent(dest);
        fs.copyFileSync(filePath, dest);
        if (action === "move") fs.rmSync(filePath, { force: true });
        return { action, path: dest, from: filePath };
      }
      throw new Error(`file_action: action không hỗ trợ (${action})`);
    }
    case "zip": {
      const result = runZipAction(step, filesRoot);
      maybeAssignVar(step, context, result.path);
      return result;
    }
    case "export_data": {
      const pathExpr = String(step.source || "").replace(/^\{\{\s*|\s*\}\}$/g, "");
      let data = getPath(context, pathExpr);
      if (data === undefined) data = getPath(context, `variables.${pathExpr}`);
      if (data === undefined) data = getPath(context, `storage.${pathExpr}`);
      const format = String(step.format || "json").toLowerCase() === "csv" ? "csv" : "json";
      const filePath = resolveUnderRoot(filesRoot, step.path || (format === "csv" ? "export.csv" : "export.json"));
      ensureParent(filePath);
      const body = format === "csv" ? toCsv(data) : JSON.stringify(data, null, 2);
      fs.writeFileSync(filePath, body, "utf8");
      maybeAssignVar(step, context, filePath);
      return { path: filePath, format, bytes: Buffer.byteLength(body) };
    }
    case "data_mapping": {
      const pathExpr = String(step.source || step.varSourceName || "").replace(/^\{\{\s*|\s*\}\}$/g, "");
      let data = getPath(context, pathExpr);
      if (data === undefined) data = getPath(context, `variables.${pathExpr}`);
      if (data === undefined) data = getPath(context, `storage.${pathExpr}`);
      const mapping = parseMapping(step.mapping || step.sources);
      let mapped;
      if (Array.isArray(data)) mapped = data.map((item) => mapRecord(item, mapping));
      else if (data && typeof data === "object") mapped = mapRecord(data, mapping);
      else mapped = mapRecord({ value: data }, mapping);
      maybeAssignVar(step, context, mapped);
      return { mapped, count: Array.isArray(mapped) ? mapped.length : 1 };
    }
    case "command": {
      const result = runCommand(step, filesRoot);
      maybeAssignVar(step, context, result.value);
      return result;
    }
    default:
      throw new Error(`Data action không hỗ trợ: ${step.type}`);
  }
}

const DATA_STEP_TYPES = new Set([
  "js_code",
  "clipboard_read", "clipboard_write", "read_file", "write_file", "get_file_path",
  "excel_read", "excel_write", "generate_2fa", "random", "increase_variable",
  "slice_variable", "regex_variable", "split_data", "sort_data", "insert_data", "delete_data",
  "file_action", "zip", "export_data", "data_mapping", "command"
]);

module.exports = {
  DATA_STEP_TYPES,
  executeDataAction,
  generateTotp,
  resolveUnderRoot,
  listUnderRoot,
  readClipboard,
  writeClipboard,
  parseMapping,
  toCsv
};
