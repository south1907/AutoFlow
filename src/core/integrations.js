"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { setPath } = require("./expression");
const { shouldAssign, assignName } = require("./step-options");
const { resolveUnderRoot } = require("./data-actions");

function ensureParent(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function maybeAssign(step, context, value) {
  if (!shouldAssign(step)) return;
  const name = assignName(step);
  if (name) setPath(context.variables, name, value);
}

async function fetchJson(url, { method = "GET", headers = {}, body, signal, timeout = 30_000 } = {}) {
  const init = {
    method,
    headers,
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout)
  };
  if (body !== undefined) init.body = typeof body === "string" ? body : JSON.stringify(body);
  const response = await fetch(url, init);
  const text = await response.text();
  let data = text;
  try { data = JSON.parse(text); } catch {}
  return { ok: response.ok, status: response.status, data, text };
}

async function runChatGpt(step, context, { signal } = {}) {
  const apiKey = String(step.apiKey || "").trim();
  if (!apiKey) throw new Error("chatgpt: thiếu apiKey");
  const model = String(step.model || "gpt-4o-mini").trim() || "gpt-4o-mini";
  const prompt = String(step.prompt || step.message || "");
  const system = String(step.system || "").trim();
  const baseUrl = String(step.baseUrl || "https://api.openai.com/v1").replace(/\/$/, "");
  const messages = [];
  if (system) messages.push({ role: "system", content: system });
  messages.push({ role: "user", content: prompt });
  const result = await fetchJson(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: { model, messages, temperature: Number(step.temperature) || 0.2 },
    signal,
    timeout: Number(step.timeout) || 60_000
  });
  if (!result.ok) {
    const err = typeof result.data === "object" ? (result.data.error?.message || JSON.stringify(result.data)) : result.text;
    throw new Error(`chatgpt HTTP ${result.status}: ${String(err).slice(0, 300)}`);
  }
  const text = result.data?.choices?.[0]?.message?.content ?? "";
  maybeAssign(step, context, text);
  return { text, model, raw: result.data };
}

async function runMcpClient(step, context, { signal } = {}) {
  const endpoint = String(step.endpoint || step.url || "").trim();
  const tool = String(step.tool || step.toolName || "").trim();
  if (!endpoint) throw new Error("mcp_client: thiếu endpoint");
  if (!tool) throw new Error("mcp_client: thiếu tool");
  let args = step.arguments || step.args || {};
  if (typeof args === "string") {
    try { args = args.trim() ? JSON.parse(args) : {}; } catch {
      throw new Error("mcp_client: arguments phải là JSON object");
    }
  }
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    throw new Error("mcp_client: arguments phải là object");
  }
  const headers = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
  if (step.token) headers.Authorization = `Bearer ${String(step.token).trim()}`;
  const result = await fetchJson(endpoint, {
    method: "POST",
    headers,
    body: { jsonrpc: "2.0", id: Date.now(), method: "tools/call", params: { name: tool, arguments: args } },
    signal,
    timeout: Number(step.timeout) || 60_000
  });
  if (!result.ok) throw new Error(`mcp_client HTTP ${result.status}: ${String(result.text).slice(0, 300)}`);
  if (result.data?.error) throw new Error(`mcp_client: ${result.data.error.message || JSON.stringify(result.data.error)}`);
  const value = result.data?.result ?? result.data;
  maybeAssign(step, context, value);
  return { tool, result: value };
}

async function runGoogleSheets(step, context, { signal } = {}) {
  const token = String(step.accessToken || step.token || "").trim();
  const spreadsheetId = String(step.spreadsheetId || "").trim();
  const range = String(step.range || "Sheet1!A1:Z").trim();
  if (!token) throw new Error("google_sheets: thiếu accessToken");
  if (!spreadsheetId) throw new Error("google_sheets: thiếu spreadsheetId");
  const mode = String(step.sheetAction || step.type || "get").toLowerCase();
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  if (mode === "get" || mode === "read") {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`;
    const result = await fetchJson(url, { headers, signal });
    if (!result.ok) throw new Error(`google_sheets get HTTP ${result.status}`);
    const values = result.data?.values || [];
    maybeAssign(step, context, values);
    return { values, range };
  }
  let values = step.values ?? step.customData ?? [];
  if (typeof values === "string") {
    try { values = JSON.parse(values); } catch {
      values = values.split(/\r?\n/).map((line) => line.split("\t"));
    }
  }
  if (!Array.isArray(values)) throw new Error("google_sheets: values phải là mảng");
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;
  const result = await fetchJson(url, {
    method: "PUT",
    headers,
    body: { range, majorDimension: "ROWS", values },
    signal
  });
  if (!result.ok) throw new Error(`google_sheets update HTTP ${result.status}`);
  maybeAssign(step, context, result.data);
  return result.data;
}

async function runGoogleDrive(step, context, { signal, filesRoot } = {}) {
  const token = String(step.accessToken || step.token || "").trim();
  if (!token) throw new Error("google_drive: thiếu accessToken");
  const mode = String(step.driveAction || step.type || "list").toLowerCase();
  const headers = { Authorization: `Bearer ${token}` };
  if (mode === "list") {
    const q = String(step.query || "").trim();
    const url = new URL("https://www.googleapis.com/drive/v3/files");
    url.searchParams.set("pageSize", String(Math.min(Number(step.pageSize) || 20, 100)));
    url.searchParams.set("fields", "files(id,name,mimeType,modifiedTime,size)");
    if (q) url.searchParams.set("q", q);
    const result = await fetchJson(url.toString(), { headers, signal });
    if (!result.ok) throw new Error(`google_drive list HTTP ${result.status}`);
    const files = result.data?.files || [];
    maybeAssign(step, context, files);
    return { files, count: files.length };
  }
  if (mode === "download") {
    const fileId = String(step.fileId || "").trim();
    if (!fileId) throw new Error("google_drive download: thiếu fileId");
    const outPath = resolveUnderRoot(filesRoot, step.path || `drive-${fileId}`);
    ensureParent(outPath);
    const response = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, {
      headers,
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(120_000)]) : AbortSignal.timeout(120_000)
    });
    if (!response.ok) throw new Error(`google_drive download HTTP ${response.status}`);
    const buf = Buffer.from(await response.arrayBuffer());
    fs.writeFileSync(outPath, buf);
    maybeAssign(step, context, outPath);
    return { path: outPath, bytes: buf.length };
  }
  if (mode === "upload") {
    const filePath = resolveUnderRoot(filesRoot, step.path);
    if (!fs.existsSync(filePath)) throw new Error("google_drive upload: file không tồn tại");
    const name = String(step.fileName || path.basename(filePath));
    const content = fs.readFileSync(filePath);
    const metadata = Buffer.from(JSON.stringify({ name }));
    const boundary = `autoflow_${Date.now()}`;
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`),
      metadata,
      Buffer.from(`\r\n--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`),
      content,
      Buffer.from(`\r\n--${boundary}--`)
    ]);
    const response = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": `multipart/related; boundary=${boundary}`
      },
      body,
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(120_000)]) : AbortSignal.timeout(120_000)
    });
    const text = await response.text();
    let data = text;
    try { data = JSON.parse(text); } catch {}
    if (!response.ok) throw new Error(`google_drive upload HTTP ${response.status}`);
    maybeAssign(step, context, data);
    return data;
  }
  throw new Error(`google_drive: action không hỗ trợ (${mode})`);
}

const INTEGRATION_TYPES = new Set(["chatgpt", "mcp_client", "google_sheets", "google_drive", "google_sheets_drive"]);

async function executeIntegration(step, context, options = {}) {
  switch (step.type) {
    case "chatgpt": return runChatGpt(step, context, options);
    case "mcp_client": return runMcpClient(step, context, options);
    case "google_sheets": return runGoogleSheets(step, context, options);
    case "google_drive": return runGoogleDrive(step, context, options);
    case "google_sheets_drive": {
      const sheets = await runGoogleSheets(step, context, options);
      if (step.uploadToDrive === true && options.filesRoot && step.path) {
        const drive = await runGoogleDrive({ ...step, driveAction: "upload" }, context, options);
        return { sheets, drive };
      }
      return sheets;
    }
    default: throw new Error(`Integration không hỗ trợ: ${step.type}`);
  }
}

module.exports = {
  INTEGRATION_TYPES,
  executeIntegration,
  runChatGpt,
  runMcpClient,
  runGoogleSheets,
  runGoogleDrive
};
