"use strict";

const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { BRANCH_TYPES, LOOP_TYPES, REENTRANT_LOOP_TYPES } = require("./flow");
const { deepSubstitute, evaluateExpression, evaluateRules, setPath, getPath } = require("./expression");
const { DATA_STEP_TYPES, executeDataAction, resolveUnderRoot } = require("./data-actions");
const { INTEGRATION_TYPES, executeIntegration } = require("./integrations");
const { playwrightSelector, effectiveTimeout, shouldAssign, assignName } = require("./step-options");

function withSelector(step) {
  return { ...step, selector: playwrightSelector(step), timeout: effectiveTimeout(step, step.timeout || 10_000) };
}

function maybeAssign(step, context, value) {
  if (!shouldAssign(step)) return;
  const name = assignName(step);
  if (name) setPath(context.variables, name, value);
}

function summarizeRun(run) {
  return {
    id: run.id,
    flowId: run.flowId,
    flowName: run.flowName,
    profile: run.profile,
    batchId: run.batchId || null,
    scheduleId: run.scheduleId || null,
    status: run.status,
    currentStep: run.currentStep,
    totalSteps: run.totalSteps,
    entryCount: run.entries?.length || 0,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    error: run.error || null
  };
}

function clickRequest(step, sel) {
  const option = step.selectOption || "leftClick";
  let button = "left";
  let click_count = 1;
  if (option === "rightClick") button = "right";
  else if (option === "doubleClick") click_count = 2;
  let delay = Number(step.clickDelay) || 0;
  if (step.humanClick && delay <= 0) delay = 40;
  return { selector: sel.selector, timeout: sel.timeout, button, click_count, delay, humanClick: step.humanClick === true };
}

function transformExtractedText(text, step) {
  if (typeof text !== "string") return text;
  let out = text;
  if (step.regex) {
    try {
      const match = out.match(new RegExp(step.regex));
      out = match ? (match[1] !== undefined ? match[1] : match[0]) : "";
    } catch {}
  }
  if (step.prefixText) out = `${step.prefixText}${out}`;
  if (step.suffixText) out = `${out}${step.suffixText}`;
  return out;
}

function persistExtracted(step, context, storageStore, value) {
  if (!step.saveData || !storageStore) return;
  const table = String(step.storageTable || "").trim() || "Scraped";
  storageStore.appendValue(table, step.dataColumn || "value", value);
  context.storage = storageStore.asContext();
}

function conditionValue(step, context) {
  if (Array.isArray(step.rules) && step.rules.length) {
    return evaluateRules(step.rules, context, step.match || "all");
  }
  return evaluateExpression(step.expression, context);
}

function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error("Đã dừng flow"));
    const timer = setTimeout(done, ms);
    function done() {
      if (signal) signal.removeEventListener("abort", abort);
      resolve();
    }
    function abort() {
      clearTimeout(timer);
      reject(new Error("Đã dừng flow"));
    }
    if (signal) signal.addEventListener("abort", abort, { once: true });
  });
}

function buildContext(flow, extras = {}) {
  return {
    variables: { ...(flow.variables || {}), ...(extras.variables || {}) },
    steps: {},
    loop: { index: 0, item: null },
    loopData: {},
    loopList: {},
    profile: extras.profile || "",
    storage: extras.storage || {},
    common: extras.common || {},
    social: extras.social || {},
    socialAccounts: extras.socialAccounts || extras.social || {}
  };
}

function snapshotContext(context = {}) {
  const cap = (value, depth = 0) => {
    if (depth > 6) return "[…]";
    if (Array.isArray(value)) {
      if (value.length > 40) {
        return { _truncated: true, length: value.length, sample: value.slice(0, 8).map((item) => cap(item, depth + 1)) };
      }
      return value.map((item) => cap(item, depth + 1));
    }
    if (!value || typeof value !== "object") return value;
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      if (/token|secret|password|api.?key|authorization|cookie/i.test(key)) out[key] = "••••••••";
      else out[key] = cap(item, depth + 1);
    }
    return out;
  };
  return {
    variables: cap(context.variables || {}),
    loopData: cap(context.loopData || {}),
    loop: cap(context.loop || null),
    storage: cap(context.storage || {}),
    common: cap(context.common || {}),
    social: cap(context.social || {}),
    steps: cap(context.steps || {}),
    profile: context.profile || ""
  };
}

function syncRunContext(run, context) {
  if (!run || !context) return;
  const snap = snapshotContext(context);
  run.variables = snap.variables;
  run.loopData = snap.loopData;
  run.loop = snap.loop;
  run.storage = snap.storage;
  run.common = snap.common;
  run.social = snap.social;
  run.stepResults = snap.steps;
  run.context = snap;
}

function applyLoopElementContext(context, loopId, step, item, index) {
  context.loop = { index, item: item.selector, text: item.text, element: item };
  context.loopData = context.loopData || {};
  context.loopData[loopId] = { $index: index, data: item.selector, text: item.text, index: item.index };
  setPath(context.variables, step.itemVariable || "item", item);
  setPath(context.variables, `${step.itemVariable || "item"}Selector`, item.selector);
}

function applyLoopDataContext(context, loopId, step, item, index) {
  context.loop = { index, item };
  context.loopData = context.loopData || {};
  context.loopData[loopId] = { $index: index, data: item };
  setPath(context.variables, step.itemVariable || "item", item);
}

function applyWhileContext(context, loopId, index) {
  context.loop = { index, item: null };
  context.loopData = context.loopData || {};
  context.loopData[loopId] = { $index: index, data: index };
}

function applyRepeatContext(context, loopId, index, total) {
  context.loop = { index, item: index + 1 };
  context.loopData = context.loopData || {};
  context.loopData[loopId] = { $index: index, data: index + 1, total };
  setPath(context.variables, "repeatIndex", index);
}

function elementDedupeKey(item) {
  return Number.isInteger(item.index) ? `idx:${item.index}` : (item.selector || `${item.text}`);
}

function findStepByLoopId(byId, loopId, predicate) {
  for (const step of byId.values()) {
    if (!predicate(step)) continue;
    const id = String(step.loopId || (REENTRANT_LOOP_TYPES.has(step.type) ? step.id : "") || "");
    if (id && id === loopId) return step;
  }
  return null;
}

function clearReentrantLoop(context, loopId) {
  if (context.loopList) delete context.loopList[loopId];
  if (context.loopData) delete context.loopData[loopId];
}

function normalizeLoopElement(item, seq, step) {
  if (item && typeof item === "object" && item.selector) {
    return { index: item.index ?? seq, text: item.text || "", selector: String(item.selector), loopTag: item.loopTag || "" };
  }
  const index = item && typeof item === "object" ? (item.index ?? seq) : seq;
  const text = item && typeof item === "object" ? (item.text || "") : String(item ?? "");
  const base = playwrightSelector(step);
  return { index, text, selector: base ? `${base} >> nth=${index}` : `nth=${index}`, loopTag: "" };
}

async function fetchLoopElements(client, profile, step, signal, { loopId, maxCount }) {
  const listed = await client.page(profile, "POST", "/elements", {
    selector: playwrightSelector(step),
    timeout: effectiveTimeout(step, step.timeout || 10_000),
    max_count: maxCount,
    loop_id: loopId,
    reverse: step.reverseLoop === true
  }, signal);
  const raw = Array.isArray(listed?.elements) ? listed.elements : [];
  return raw.map((item, seq) => normalizeLoopElement(item, seq, step));
}

async function loadMoreLoopElements(client, profile, step, signal) {
  const action = String(step.loadMoreAction || "none");
  if (action === "none" || !action) return false;
  if (action === "scroll" || action === "scroll-up") {
    const delta = action === "scroll-up" ? -1200 : 1200;
    await client.page(profile, "POST", "/scroll", { delta_x: 0, delta_y: delta }, signal);
    await pause(Math.max(200, Number(step.actionElMaxWaitTime) * 1000 || 1000), signal);
    return true;
  }
  if (action === "click-element" || action === "click-link") {
    const sel = String(step.actionElSelector || "").trim();
    if (!sel) throw new Error("loop_elements: actionElSelector bắt buộc khi load more bằng click");
    await client.page(profile, "POST", "/click", {
      selector: sel,
      timeout: Math.max(1000, (Number(step.actionElMaxWaitTime) || 5) * 1000)
    }, signal);
    await pause(Math.max(200, (Number(step.actionPageMaxWaitTime) || 2) * 1000), signal);
    return true;
  }
  return false;
}

function resolveArraySource(step, context) {
  const raw = String(step.source || "").trim();
  const pathExpr = raw.replace(/^\{\{\s*|\s*\}\}$/g, "");
  let source = getPath(context, pathExpr);
  if (!Array.isArray(source) && pathExpr && !pathExpr.startsWith("storage.")) {
    source = getPath(context, `storage.${pathExpr}`);
  }
  if (!Array.isArray(source) && typeof source === "string") {
    try {
      const parsed = JSON.parse(source);
      if (Array.isArray(parsed)) source = parsed;
    } catch {}
  }
  return source;
}

async function executeStep(client, profile, step, signal, context, { filesRoot, storageStore, runner } = {}) {
  // Don't template-substitute raw JS code for js_code (it reads variables via RefData / variables)
  const resolved = step.type === "js_code" ? { ...step } : deepSubstitute(step, context);
  if (DATA_STEP_TYPES.has(resolved.type)) {
    return executeDataAction(resolved, context, { filesRoot });
  }
  if (INTEGRATION_TYPES.has(resolved.type)) {
    return executeIntegration(resolved, context, { filesRoot, signal });
  }
  const sel = withSelector(resolved);
  switch (resolved.type) {
    case "navigate":
      return client.page(profile, "POST", "/navigate", { url: resolved.url, wait_until: resolved.waitForNavigation || "load" }, signal);
    case "click":
      return client.page(profile, "POST", "/click", clickRequest(resolved, sel), signal);
    case "click_at": {
      const x = Number(resolved.x);
      const y = Number(resolved.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`click_at: tọa độ không hợp lệ (${resolved.x}, ${resolved.y})`);
      return client.page(profile, "POST", "/click-at", { x, y, humanClick: resolved.humanClick === true }, signal);
    }
    case "hover":
      return client.page(profile, "POST", "/hover", { selector: sel.selector, timeout: sel.timeout, humanHover: resolved.humanHover === true }, signal);
    case "scroll":
      return client.page(profile, "POST", "/scroll", {
        selector: sel.selector || null,
        delta_x: resolved.delta_x || 0,
        delta_y: resolved.delta_y || 0,
        x: resolved.x,
        y: resolved.y,
        humanScroll: resolved.humanScroll === true
      }, signal);
    case "mouse_move":
      return client.page(profile, "POST", "/mouse-move", { x: resolved.x, y: resolved.y, steps: resolved.steps || 1, bezier: resolved.bezier === true }, signal);
    case "type":
      return client.page(profile, "POST", "/type", {
        selector: sel.selector,
        text: resolved.text,
        submit: resolved.submit,
        clear: resolved.clear !== false && resolved.clearValue !== false,
        timeout: sel.timeout,
        delay: Number(resolved.typingDelay) || 0,
        humanType: resolved.humanType === true,
        humanTypos: resolved.humanTypos === true
      }, signal);
    case "keyboard":
      return client.page(profile, "POST", "/keyboard", {
        text: resolved.text,
        humanType: resolved.humanType === true,
        humanTypos: resolved.humanTypos === true,
        delay: Number(resolved.typingDelay) || 0
      }, signal);
    case "press":
      return client.page(profile, "POST", "/press", { key: resolved.key }, signal);
    case "wait":
      return client.page(profile, "POST", "/wait", { selector: sel.selector, timeout: sel.timeout }, signal);
    case "text": {
      const qs = new URLSearchParams({ selector: sel.selector });
      if (resolved.multiple) qs.set("multiple", "true");
      if (resolved.useTextContent) qs.set("useTextContent", "true");
      const result = await client.page(profile, "GET", `/text?${qs}`, undefined, signal);
      let text = resolved.multiple
        ? (result?.texts ?? (Array.isArray(result?.text) ? result.text : [result?.text ?? ""]))
        : (result?.text ?? result ?? "");
      if (Array.isArray(text)) text = text.map((item) => transformExtractedText(item, resolved));
      else text = transformExtractedText(text, resolved);
      maybeAssign(resolved, context, text);
      persistExtracted(resolved, context, storageStore, text);
      return { ...result, text, value: text };
    }
    case "attribute": {
      const result = await client.page(profile, "POST", "/attribute", {
        selector: sel.selector,
        name: resolved.name || resolved.attributeName,
        timeout: sel.timeout,
        multiple: resolved.multiple === true
      }, signal);
      const value = resolved.multiple
        ? (result?.values ?? (result?.value != null ? [result.value] : []))
        : (result?.value ?? null);
      maybeAssign(resolved, context, value);
      persistExtracted(resolved, context, storageStore, value);
      return { ...result, value };
    }
    case "screenshot": {
      const response = await client.screenshot(profile, signal);
      await response.arrayBuffer();
      return { message: "Đã chụp màn hình. Xem ở khung xem trước." };
    }
    case "delay":
      await pause(resolved.milliseconds, signal);
      return { message: `Đã chờ ${resolved.milliseconds} ms` };
    case "new_tab":
      return client.page(profile, "POST", "/tabs", { url: resolved.url }, signal);
    case "select_tab":
      return client.page(profile, "POST", `/tabs/${resolved.index}/select`, undefined, signal);
    case "close_tab":
      return client.page(profile, "DELETE", `/tabs/${resolved.index}`, undefined, signal);
    case "back":
      return client.page(profile, "POST", "/back", undefined, signal);
    case "forward":
      return client.page(profile, "POST", "/forward", undefined, signal);
    case "reload":
      return client.page(profile, "POST", "/reload", {}, signal);
    case "zoom":
      return client.page(profile, "POST", "/zoom", { factor: resolved.factor }, signal);
    case "switch_frame":
      return client.page(profile, "POST", "/frame", { selector: resolved.selector || null }, signal);
    case "handle_dialog":
      return client.page(profile, "POST", "/dialog", {
        accept: resolved.accept !== false,
        prompt_text: resolved.prompt_text || "",
        timeout: resolved.timeout || 0
      }, signal);
    case "cookies": {
      if (resolved.mode === "set") {
        let cookies;
        if (resolved.useJson || (resolved.cookiesJson && resolved.cookiesJson.trim().startsWith("["))) {
          try { cookies = JSON.parse(resolved.cookiesJson); } catch {
            throw new Error("cookiesJson phải là JSON hợp lệ");
          }
          if (!Array.isArray(cookies)) throw new Error("cookiesJson phải là mảng cookie");
        } else {
          const cookie = { name: resolved.cookieName, value: resolved.cookieValue || "", path: resolved.cookiePath || "/" };
          if (resolved.cookieUrl) cookie.url = resolved.cookieUrl;
          if (resolved.cookieDomain) cookie.domain = resolved.cookieDomain;
          if (resolved.httpOnly) cookie.httpOnly = true;
          if (resolved.secure) cookie.secure = true;
          if (resolved.sameSite) cookie.sameSite = resolved.sameSite;
          cookies = [cookie];
        }
        return client.page(profile, "POST", "/cookies", { cookies }, signal);
      }
      const result = await client.page(profile, "GET", "/cookies", undefined, signal);
      maybeAssign(resolved, context, result?.cookies ?? result);
      return result;
    }
    case "stop_browser":
      return client.stop(profile, signal);
    case "evaluate": {
      const result = await client.page(profile, "POST", "/evaluate", { script: resolved.expression }, signal);
      maybeAssign(resolved, context, result?.result ?? result);
      return result;
    }
    case "upload": {
      const filePath = resolveUnderRoot(filesRoot, resolved.path);
      const result = await client.page(profile, "POST", "/upload", {
        selector: sel.selector,
        paths: filePath,
        timeout: sel.timeout || resolved.timeout || 15_000
      }, signal);
      maybeAssign(resolved, context, result?.paths ?? filePath);
      return result;
    }
    case "set_variable": {
      let value = resolved.value;
      if (typeof value === "string" && (value.startsWith("{") || value.startsWith("["))) {
        try { value = JSON.parse(value); } catch {}
      }
      const name = assignName(resolved) || resolved.variable;
      setPath(context.variables, name, value);
      return { variable: name, value };
    }
    case "http_request":
    case "webhook": {
      let extraHeaders = {};
      if (typeof resolved.headers === "string" && resolved.headers.trim()) {
        try { extraHeaders = JSON.parse(resolved.headers); } catch {}
      } else if (resolved.headers && typeof resolved.headers === "object") {
        extraHeaders = resolved.headers;
      }
      const init = {
        method: resolved.type === "webhook" ? (resolved.method || "POST") : (resolved.method || "GET"),
        headers: { "Content-Type": "application/json", ...extraHeaders },
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30_000)]) : AbortSignal.timeout(30_000)
      };
      if (resolved.body && !["GET", "HEAD"].includes(init.method)) init.body = resolved.body;
      const response = await fetch(resolved.url, init);
      const text = await response.text();
      let data = text;
      try { data = JSON.parse(text); } catch {}
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${typeof data === "string" ? data.slice(0, 200) : JSON.stringify(data).slice(0, 200)}`);
      }
      maybeAssign(resolved, context, data);
      return { status: response.status, data };
    }
    case "log":
      return { message: resolved.message };
    case "emulate":
      return client.page(profile, "POST", "/emulate", { model: resolved.deviceModel || resolved.model || "iPhone 11" }, signal);
    case "network_toggle":
      return client.page(profile, "POST", "/network-toggle", { offline: resolved.offline === true }, signal);
    case "resource_block":
      return client.page(profile, "POST", "/block-resources", {
        enabled: resolved.enabled !== false,
        resourceTypes: resolved.resourceTypes || [],
        urlPatterns: resolved.urlPatterns || ""
      }, signal);
    case "network_sniffer": {
      const mode = String(resolved.mode || "start").toLowerCase();
      if (mode === "start") {
        return client.page(profile, "POST", "/network-capture/start", {
          urlPattern: resolved.urlPattern || "",
          method: resolved.method || "",
          resourceTypes: resolved.resourceTypes || "xhr,fetch",
          parseJson: resolved.parseJson !== false,
          clear: resolved.clear === true
        }, signal);
      }
      if (mode === "clear") {
        return client.page(profile, "POST", "/network-capture/clear", {}, signal);
      }
      if (mode === "stop") {
        const res = await client.page(profile, "POST", "/network-capture/stop", {}, signal);
        return res;
      }
      const qs = new URLSearchParams();
      if (resolved.urlPattern) qs.set("urlPattern", resolved.urlPattern);
      if (resolved.method) qs.set("method", resolved.method);
      if (resolved.clear) qs.set("clear", "true");
      const res = await client.page(profile, "GET", `/network-capture/entries?${qs}`, undefined, signal);
      const entries = Array.isArray(res?.entries) ? res.entries : [];
      maybeAssign(resolved, context, entries);
      return res;
    }
    case "wait_response": {
      const res = await client.page(profile, "POST", "/wait-response", {
        urlPattern: resolved.urlPattern || "",
        method: resolved.method || "",
        statusCode: Number(resolved.statusCode) || 0,
        timeout: resolved.timeout || 15_000,
        parseJson: resolved.parseJson !== false
      }, signal);
      maybeAssign(resolved, context, res?.json !== null && res?.json !== undefined ? res.json : res);
      return res;
    }
    case "throw_error":
      throw new Error(String(resolved.message || "Lỗi do người dùng phát ra"));
    case "tab_loaded":
      return client.page(profile, "POST", "/wait-load", {
        wait_until: resolved.waitForNavigation || "load",
        timeout: resolved.timeout || 30_000
      }, signal);
    case "window_state":
      return client.page(profile, "POST", "/window-state", { state: resolved.windowState || "maximized" }, signal);
    case "create_element": {
      const script = `(() => {
        const html = ${JSON.stringify(resolved.html || "")};
        const css = ${JSON.stringify(resolved.css || "")};
        const insertAt = ${JSON.stringify(resolved.insertAt || "after")};
        const selector = ${JSON.stringify(sel.selector || "body")};
        if (css) { const style = document.createElement("style"); style.textContent = css; document.documentElement.appendChild(style); }
        const tpl = document.createElement("template"); tpl.innerHTML = html.trim();
        const node = tpl.content.firstElementChild || tpl.content.firstChild;
        if (!node) return { ok: false, error: "empty html" };
        const target = document.querySelector(selector) || document.body;
        if (insertAt === "before") target.parentNode.insertBefore(node, target);
        else if (insertAt === "append") target.appendChild(node);
        else if (insertAt === "prepend") target.insertBefore(node, target.firstChild);
        else if (insertAt === "replace") target.replaceWith(node);
        else target.insertAdjacentElement("afterend", node);
        return { ok: true };
      })()`;
      return client.page(profile, "POST", "/evaluate", { script }, signal);
    }
    case "browser_request": {
      let headers = {};
      try { headers = JSON.parse(resolved.headers || "{}"); } catch { headers = {}; }
      const script = `(async () => {
        const init = { method: ${JSON.stringify(resolved.method || "GET")}, headers: ${JSON.stringify(headers)} };
        const body = ${JSON.stringify(resolved.body || "")};
        if (body && !["GET","HEAD"].includes(init.method)) init.body = body;
        const response = await fetch(${JSON.stringify(resolved.url)}, init);
        const text = await response.text();
        let data = text;
        try { data = JSON.parse(text); } catch {}
        return { status: response.status, ok: response.ok, data, text: text.slice(0, 5000) };
      })()`;
      try {
        const result = await client.page(profile, "POST", "/evaluate", { script }, signal);
        const payload = result?.result ?? result;
        maybeAssign(resolved, context, payload);
        return { ...payload, branch: payload?.ok ? "true" : "false" };
      } catch (error) {
        return { branch: "false", ok: false, error: error.message };
      }
    }
    case "browser_event": {
      if (sel.selector) {
        await client.page(profile, "POST", "/wait", { selector: sel.selector, timeout: sel.timeout || 10_000 }, signal);
        return { message: "Đã chờ selector/event", selector: sel.selector };
      }
      await pause(Number(resolved.timeout) || 1000, signal);
      return { message: "Đã chờ timeout event" };
    }
    case "save_assets": {
      let url = resolved.url || "";
      if (!url && sel.selector) {
        const attr = await client.page(profile, "POST", "/attribute", { selector: sel.selector, name: "src", timeout: sel.timeout || 10_000 }, signal);
        url = attr?.value || "";
        if (!url) {
          const href = await client.page(profile, "POST", "/attribute", { selector: sel.selector, name: "href", timeout: sel.timeout || 10_000 }, signal);
          url = href?.value || "";
        }
      }
      if (!url) throw new Error("save_assets: không có URL để tải");
      if (url.startsWith("//")) url = `https:${url}`;
      const response = await fetch(url, {
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(60_000)]) : AbortSignal.timeout(60_000)
      });
      if (!response.ok) throw new Error(`save_assets HTTP ${response.status}`);
      const buf = Buffer.from(await response.arrayBuffer());
      const outPath = resolveUnderRoot(filesRoot, resolved.path || "assets/download.bin");
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, buf);
      maybeAssign(resolved, context, outPath);
      return { path: outPath, bytes: buf.length, url };
    }
    case "trigger": {
      let data = resolved.triggerData || "";
      if (typeof data === "string" && data.trim().startsWith("{")) {
        try { data = JSON.parse(data); } catch {}
      }
      setPath(context.variables, "trigger", data);
      return { trigger: data };
    }
    case "end_flow":
      return { end: true, message: "Kết thúc flow" };
    case "wait_connections":
      if (resolved.milliseconds > 0) await pause(resolved.milliseconds, signal);
      return { message: "Wait connections" };
    case "workflow_state": {
      if (!runner) throw new Error("workflow_state cần FlowRunner");
      if (resolved.stateAction === "list") {
        const runs = runner.list().map(summarizeRun);
        maybeAssign(resolved, context, runs);
        return { runs };
      }
      if (resolved.stateAction === "stop-all") {
        for (const item of runner.list()) {
          if (["running", "paused"].includes(item.status)) runner.cancel(item.id);
        }
        return { message: "Đã gửi dừng mọi run" };
      }
      return { stopCurrent: true, message: "Dừng flow hiện tại" };
    }
    case "execute_workflow": {
      if (!runner?.flowResolver) throw new Error("execute_workflow: chưa gắn flow store");
      const childFlow = runner.flowResolver(resolved.workflowId);
      if (!childFlow) throw new Error(`Không tìm thấy workflow ${resolved.workflowId}`);
      const stack = Array.isArray(context._callStack) ? context._callStack : [];
      if (stack.includes(childFlow.id)) {
        throw new Error(`Phát hiện đệ quy workflow vòng lặp: ${[...stack, childFlow.id].join(" -> ")}`);
      }
      if (stack.length >= 8) {
        throw new Error("Vượt quá độ sâu lồng nhau tối đa của workflow con (8 cấp)");
      }
      let mappedInputs = {};
      if (step.inputMapping && String(step.inputMapping).trim()) {
        let parsed;
        try {
          parsed = typeof step.inputMapping === "object" ? step.inputMapping : JSON.parse(String(step.inputMapping));
        } catch {
          throw new Error("execute_workflow: inputMapping phải là JSON object hợp lệ");
        }
        mappedInputs = deepSubstitute(parsed, context);
      }
      const childVars = resolved.isolateVariables === true
        ? { ...mappedInputs }
        : { ...context.variables, ...mappedInputs };
      const childRun = await runner.runNested(childFlow, profile, {
        variables: childVars,
        signal,
        parentRunId: context.parentRunId,
        callStack: [...stack, childFlow.id]
      });
      if (childRun.status !== "success") throw new Error(childRun.error || "Workflow con thất bại");
      const outVars = childRun.variables || {};
      let outputMapping = null;
      if (step.outputMapping && String(step.outputMapping).trim()) {
        try {
          outputMapping = typeof step.outputMapping === "object" ? step.outputMapping : JSON.parse(String(step.outputMapping));
        } catch {
          throw new Error("execute_workflow: outputMapping phải là JSON object hợp lệ");
        }
      }
      if (outputMapping && Object.keys(outputMapping).length) {
        for (const [childKey, parentKey] of Object.entries(outputMapping)) {
          if (!parentKey) continue;
          setPath(context.variables, String(parentKey), getPath(outVars, String(childKey)));
        }
      } else if (resolved.isolateVariables !== true) {
        Object.assign(context.variables, outVars);
      }
      maybeAssign(resolved, context, outVars);
      return {
        workflowId: resolved.workflowId,
        workflowName: childFlow.name,
        status: childRun.status,
        entries: childRun.entries?.length || 0,
        variables: outVars
      };
    }
    case "tab_url": {
      const tabs = await client.page(profile, "GET", "/tabs", undefined, signal);
      const list = tabs?.tabs || tabs || [];
      const active = Array.isArray(list) ? (list.find((tab) => tab.active) || list[0] || null) : null;
      const value = resolved.tabMode === "all" ? list : (active?.url || "");
      maybeAssign(resolved, context, value);
      return { url: active?.url || "", tabs: list, value };
    }
    case "send_telegram": {
      const token = String(resolved.botToken || "").trim();
      const chatId = String(resolved.chatId || "").trim();
      const text = String(resolved.text || "");
      if (!token || !chatId) throw new Error("send_telegram: thiếu botToken hoặc chatId");
      const body = { chat_id: chatId, text, disable_web_page_preview: true };
      if (resolved.parseMode) body.parse_mode = resolved.parseMode;
      const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30_000)]) : AbortSignal.timeout(30_000)
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.ok === false) throw new Error(`Telegram: ${payload.description || response.status}`);
      maybeAssign(resolved, context, payload);
      return payload;
    }
    case "conditions": {
      let ok = conditionValue(resolved, context);
      let attempts = 0;
      const retries = resolved.retryConditions ? Number(resolved.retryCount) || 0 : 0;
      while (!ok && attempts < retries) {
        await pause(Number(resolved.retryTimeout) || 1000, signal);
        ok = conditionValue(resolved, context);
        attempts += 1;
      }
      return { branch: ok ? "true" : "false", value: ok, retries: attempts };
    }
    case "element_exists": {
      const tries = Math.max(1, Number(resolved.tryCount) || 1);
      let lastError = null;
      for (let i = 0; i < tries; i += 1) {
        try {
          await client.page(profile, "POST", "/wait", { selector: sel.selector, timeout: sel.timeout || resolved.timeout || 3000 }, signal);
          return { branch: "true", value: true, attempt: i + 1 };
        } catch (error) {
          lastError = error;
          if (i + 1 < tries && resolved.waitBetweenRetries) {
            await pause(Number(resolved.waitBetweenRetries) || 0, signal);
          }
        }
      }
      if (resolved.throwError) throw lastError || new Error("Phần tử không tồn tại");
      return { branch: "false", value: false };
    }
    case "while_loop":
    case "repeat_task":
    case "loop_data":
    case "loop_elements":
    case "loop_breakpoint":
      return { message: "control" };
    default:
      throw new Error(`Bước không được hỗ trợ: ${resolved.type}`);
  }
}

class FlowRunner {
  constructor(client, { logStore = null, concurrency = 2, onRunUpdate = null, filesRoot = null } = {}) {
    this.client = client;
    this.runs = new Map();
    this.controllers = new Map();
    this.batches = new Map();
    this.logStore = logStore;
    this.concurrency = concurrency;
    this.onRunUpdate = onRunUpdate;
    this.storageProvider = null;
    this.storageStore = null;
    this.socialProvider = null;
    this.filesRoot = filesRoot;
    this.flowResolver = null;
    this.debugWaiters = new Map();
  }

  setStorageProvider(provider) { this.storageProvider = provider; }
  setStorageStore(store) { this.storageStore = store; }
  setSocialProvider(provider) { this.socialProvider = provider; }
  setFilesRoot(root) { this.filesRoot = root; }
  setFlowResolver(resolver) { this.flowResolver = resolver; }

  resolveSocialBundle(profile) {
    if (!this.socialProvider || !profile) return { common: {}, social: {} };
    try {
      const raw = this.socialProvider(profile) || {};
      if (raw.social || raw.common || raw.accounts) {
        return { common: raw.common || {}, social: raw.social || raw.accounts || {} };
      }
      return { common: {}, social: raw };
    } catch {
      return { common: {}, social: {} };
    }
  }

  outgoingMap(flow) {
    const map = new Map();
    for (const connection of flow.connections || []) {
      map.set(`${connection.from}:${connection.handle || "out"}`, connection.to);
    }
    return map;
  }

  nextNode(out, from, handle = "out") {
    return out.get(`${from}:${handle}`) || null;
  }

  reclaimStaleRuns(profile = null) {
    const cleared = [];
    for (const run of this.runs.values()) {
      if (profile && run.profile !== profile) continue;
      if (!["running", "paused"].includes(run.status)) continue;
      if (this.controllers.has(run.id)) continue;
      this.debugWaiters.delete(run.id);
      run.status = "cancelled";
      run.finishedAt = run.finishedAt || new Date().toISOString();
      run.error = run.error || "Run bị treo đã được dọn";
      run.pausedAtStepId = null;
      this.persist(run);
      cleared.push(run.id);
    }
    return cleared;
  }

  start(flow, profile, { variables = {}, batchId = null, scheduleId = null, closeProfileAfter = false } = {}) {
    if (typeof profile !== "string" || !profile.trim()) throw new Error("Chọn profile trước khi chạy");
    if (!flow.steps.length) throw new Error("Flow chưa có bước nào");
    this.reclaimStaleRuns(profile);
    const active = [...this.runs.values()].find((run) => run.profile === profile && ["running", "paused"].includes(run.status));
    if (active) {
      throw new Error(`Profile này đang chạy một flow khác (${active.status}). Bấm Dừng hoặc đóng profile rồi thử lại.`);
    }
    const run = {
      id: randomUUID(),
      flowId: flow.id,
      flowName: flow.name,
      profile,
      batchId,
      scheduleId: scheduleId || null,
      closeProfileAfter: closeProfileAfter === true,
      status: "running",
      currentStep: -1,
      totalSteps: flow.steps.length,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      entries: [],
      error: null,
      variables: { ...(flow.variables || {}), ...variables },
      profileClosed: false
    };
    const controller = new AbortController();
    this.runs.set(run.id, run);
    this.controllers.set(run.id, controller);
    this.persist(run);
    this.execute(run, flow, controller.signal).finally(() => {
      this.controllers.delete(run.id);
      this.persist(run);
      while (this.runs.size > 200) this.runs.delete(this.runs.keys().next().value);
    });
    return run;
  }

  startBatch(flow, profiles, { concurrency, variables = {}, scheduleId = null, batchDelayMs = 0, closeProfileAfter = false } = {}) {
    const list = [...new Set((profiles || []).map((name) => String(name || "").trim()).filter(Boolean))];
    if (!list.length) throw new Error("Chọn ít nhất một profile");
    const delayMs = Math.max(0, Math.min(3_600_000, Number(batchDelayMs) || 0));
    const closeAfter = closeProfileAfter === true;
    const batch = {
      id: randomUUID(),
      flowId: flow.id,
      flowName: flow.name,
      profiles: list,
      concurrency: Math.max(1, Number(concurrency) || this.concurrency || 2),
      batchDelayMs: delayMs,
      closeProfileAfter: closeAfter,
      scheduleId: scheduleId || null,
      status: "running",
      runIds: [],
      startedAt: new Date().toISOString(),
      finishedAt: null,
      error: null
    };
    this.batches.set(batch.id, batch);
    const limit = Math.min(batch.concurrency, list.length);
    const queue = [...list];
    const waitForRun = (run) => new Promise((resolve) => {
      const check = () => {
        if (!run || ["success", "error", "cancelled"].includes(run.status)) resolve();
        else setTimeout(check, 40);
      };
      check();
    });
    const workers = Array.from({ length: limit }, async () => {
      while (queue.length) {
        if (batch.status === "cancelled") return;
        const profile = queue.shift();
        try {
          const run = this.start(flow, profile, { variables, batchId: batch.id, scheduleId, closeProfileAfter: closeAfter });
          batch.runIds.push(run.id);
          await waitForRun(run);
          if (delayMs > 0 && queue.length && batch.status !== "cancelled") {
            await new Promise((r) => setTimeout(r, delayMs));
          }
        } catch (error) {
          batch.error = error.message;
        }
      }
    });
    Promise.all(workers).then(() => {
      if (batch.status === "cancelled") {
        batch.finishedAt = batch.finishedAt || new Date().toISOString();
        return;
      }
      const runs = batch.runIds.map((id) => this.runs.get(id)).filter(Boolean);
      batch.status = batch.error || runs.some((run) => run.status === "error") ? "error"
        : runs.some((run) => run.status === "cancelled") ? "cancelled" : "success";
      batch.finishedAt = new Date().toISOString();
    });
    return batch;
  }

  persist(run) {
    if (this.logStore) this.logStore.upsert(run);
    if (this.onRunUpdate) this.onRunUpdate(run);
  }

  async ensureBrowser(profile, signal) {
    const status = await this.client.status(profile, signal);
    if (!status.is_running) {
      const launched = await this.client.launch(profile, signal);
      if (!launched.success) throw new Error(launched.message || "Không mở được profile");
      const deadline = Date.now() + 90_000;
      while (!(await this.client.status(profile, signal)).is_running) {
        if (Date.now() > deadline) throw new Error("Hết thời gian chờ profile khởi động");
        await pause(300, signal);
      }
    }
    const readyDeadline = Date.now() + 30_000;
    while (true) {
      try {
        await this.client.page(profile, "GET", "/tabs", undefined, signal);
        break;
      } catch (error) {
        const starting = [409, 425, 503].includes(error.status) || /still starting|not ready|starting/i.test(error.message || "");
        if (!starting || Date.now() > readyDeadline) throw error;
        await pause(500, signal);
      }
    }
  }

  async runSingle(run, flow, step, signal, context, out, byId) {
    run.currentStep = (run.currentStep || 0) + 1;
    const entry = {
      stepId: step.id,
      index: run.entries.length,
      type: step.type,
      status: "running",
      startedAt: new Date().toISOString(),
      finishedAt: null,
      result: null,
      error: null,
      input: redactDebugValue(step.type === "js_code" ? step : deepSubstitute(step, context)),
      variablesBefore: redactDebugValue(context.variables)
    };
    run.entries.push(entry);
    this.persist(run);
    try {
      if (step.disableBlock) {
        entry.result = { skipped: true, message: "Block đã tắt" };
        entry.status = "success";
        context.steps[step.id] = entry.result;
        return entry.result;
      }
      if (step.type === "blocks_group" || step.type === "block_package") {
        const children = Array.isArray(step.blocks) ? step.blocks : [];
        const childResults = [];
        for (const child of children) {
          const childResult = await this.runSingle(run, flow, child, signal, context, out, byId);
          childResults.push({ id: child.id, type: child.type, result: childResult });
        }
        const result = { name: step.name || "Nhóm", count: childResults.length, results: childResults };
        entry.result = result;
        entry.status = "success";
        context.steps[step.id] = result;
        if (step.delay > 0) await pause(step.delay, signal);
        return result;
      }
      if (step.type === "loop_breakpoint") {
        entry.result = { break: true, loopId: step.loopId || null, clearLoop: step.clearLoop === true };
        entry.status = "success";
        return entry.result;
      }
      const maxRetries = Math.max(0, Math.min(10, Number(step.stepRetryCount) || 0));
      const retryDelay = Math.max(0, Math.min(60_000, Number(step.stepRetryDelayMs) || 1000));
      let attempt = 0;
      let result;
      while (true) {
        try {
          result = await executeStep(this.client, run.profile, step, signal, context, {
            filesRoot: this.filesRoot,
            storageStore: this.storageStore,
            runner: this
          });
          break;
        } catch (stepErr) {
          if (signal.aborted || stepErr?.code === "WORKFLOW_STOP" || attempt >= maxRetries) {
            throw stepErr;
          }
          attempt += 1;
          entry.retries = attempt;
          if (retryDelay > 0) await pause(retryDelay, signal);
        }
      }
      entry.result = result === undefined ? null : result;
      entry.status = "success";
      context.steps[step.id] = result;
      if (result?.stopCurrent) {
        const err = new Error("Đã dừng bởi workflow_state");
        err.code = "WORKFLOW_STOP";
        throw err;
      }
      if (step.delay > 0) await pause(step.delay, signal);
      return result;
    } catch (error) {
      const hasErrorEdge = Boolean(out && out.get(`${step.id}:error`));
      if (hasErrorEdge && !signal.aborted && error?.code !== "WORKFLOW_STOP") {
        const errPayload = {
          message: error.message,
          stepId: step.id,
          stepType: step.type,
          at: new Date().toISOString()
        };
        entry.status = "caught";
        entry.error = error.message;
        entry.caughtByErrorBranch = true;
        setPath(context.variables, "$lastError", errPayload);
        if (step.errorVariable) {
          setPath(context.variables, step.errorVariable, errPayload);
        }
        const caughtRes = { caught: true, branch: "error", error: errPayload };
        entry.result = caughtRes;
        context.steps[step.id] = caughtRes;
        return caughtRes;
      }
      if (step.continueOnError && !signal.aborted && error?.code !== "WORKFLOW_STOP") {
        entry.status = "skipped";
        entry.error = error.message;
        entry.continuedOnError = true;
        const fallbackRes = { error: error.message, continuedOnError: true };
        entry.result = fallbackRes;
        context.steps[step.id] = fallbackRes;
        return fallbackRes;
      }
      entry.status = signal.aborted ? "cancelled" : "error";
      entry.error = error.message;
      throw error;
    } finally {
      entry.finishedAt = new Date().toISOString();
      syncRunContext(run, context);
      entry.variablesAfter = redactDebugValue(context.variables);
      entry.loopData = redactDebugValue(context.loopData || {});
      entry.loop = redactDebugValue(context.loop || null);
      this.persist(run);
    }
  }

  async waitForDebugGate(run, step, signal, context = null) {
    if (!step.breakpoint && !run.pauseBeforeNext) return;
    run.pauseBeforeNext = false;
    run.status = "paused";
    run.pausedAtStepId = step.id;
    if (context) syncRunContext(run, context);
    this.persist(run);
    await new Promise((resolve, reject) => {
      const abort = () => {
        this.debugWaiters.delete(run.id);
        reject(new Error("Đã dừng flow"));
      };
      const resume = (mode) => {
        signal.removeEventListener("abort", abort);
        this.debugWaiters.delete(run.id);
        run.status = "running";
        run.pausedAtStepId = null;
        run.pauseBeforeNext = mode === "step";
        this.persist(run);
        resolve();
      };
      this.debugWaiters.set(run.id, resume);
      signal.addEventListener("abort", abort, { once: true });
    });
  }

  async advanceReentrantLoop(run, flow, step, signal, context) {
    const loopId = String(step.loopId || step.id).slice(0, 40);
    context.loopList = context.loopList || {};
    let state = context.loopList[loopId];

    if (step.type === "while_loop") {
      const hardCap = step.maxIterations === 0 ? 10_000 : Math.min(10_000, step.maxIterations || 100);
      if (!state) state = context.loopList[loopId] = { stepId: step.id, iterations: 0, hardCap };
      if (state.iterations >= hardCap) {
        clearReentrantLoop(context, loopId);
        return { continue: false, loopId, iterations: state.iterations, reason: "maxIterations" };
      }
      if (!conditionValue(step, context)) {
        const iterations = state.iterations;
        clearReentrantLoop(context, loopId);
        return { continue: false, loopId, iterations, reason: "condition" };
      }
      applyWhileContext(context, loopId, state.iterations);
      state.iterations += 1;
      return { continue: true, loopId, iterations: state.iterations };
    }

    if (step.type === "repeat_task") {
      const total = Math.max(1, Number(step.repeatFor) || 1);
      if (!state) state = context.loopList[loopId] = { stepId: step.id, iterations: 0, total };
      if (state.iterations >= total) {
        clearReentrantLoop(context, loopId);
        return { continue: false, loopId, iterations: state.iterations, total, reason: "done" };
      }
      applyRepeatContext(context, loopId, state.iterations, total);
      state.iterations += 1;
      return { continue: true, loopId, iterations: state.iterations, total };
    }

    if (step.type === "loop_data") {
      if (!state) {
        let source = resolveArraySource(step, context);
        if (!Array.isArray(source)) {
          throw new Error(`Nguồn loop_data phải là mảng (nhận: ${typeof source}). Dùng storage.TênBảng hoặc variables.list`);
        }
        if (step.reverseLoop === true) source = [...source].reverse();
        const hardCap = step.maxIterations === 0 ? source.length : Math.min(source.length, step.maxIterations || source.length);
        state = context.loopList[loopId] = { stepId: step.id, items: source.slice(0, hardCap), cursor: 0, iterations: 0, total: source.length };
      }
      if (state.cursor >= state.items.length) {
        const { iterations, total } = state;
        clearReentrantLoop(context, loopId);
        return { continue: false, loopId, iterations, total, reason: "done" };
      }
      const item = state.items[state.cursor];
      state.cursor += 1;
      applyLoopDataContext(context, loopId, step, item, state.iterations);
      state.iterations += 1;
      return { continue: true, loopId, iterations: state.iterations, total: state.total };
    }

    // loop_elements
    const hardCap = step.maxIterations === 0 ? 2000 : Math.min(2000, step.maxIterations || 100);
    if (!state) {
      state = { stepId: step.id, items: [], cursor: 0, seen: new Set(), batch: 0, iterations: 0, hardCap };
      context.loopList[loopId] = state;
      const fetched = await fetchLoopElements(this.client, run.profile, step, signal, { loopId: `${loopId}-0`, maxCount: hardCap });
      for (const item of fetched) {
        const key = elementDedupeKey(item);
        if (state.seen.has(key)) continue;
        state.seen.add(key);
        state.items.push(item);
      }
    }
    while (state.iterations < hardCap) {
      while (state.cursor < state.items.length && state.iterations < hardCap) {
        const item = state.items[state.cursor];
        state.cursor += 1;
        applyLoopElementContext(context, loopId, step, item, state.iterations);
        state.iterations += 1;
        return { continue: true, loopId, iterations: state.iterations, total: state.seen.size };
      }
      if (!(await loadMoreLoopElements(this.client, run.profile, step, signal))) break;
      state.batch += 1;
      const fetched = await fetchLoopElements(this.client, run.profile, step, signal, { loopId: `${loopId}-${state.batch}`, maxCount: hardCap });
      let added = 0;
      for (const item of fetched) {
        const key = elementDedupeKey(item);
        if (state.seen.has(key)) continue;
        state.seen.add(key);
        state.items.push(item);
        added += 1;
      }
      if (!added) break;
    }
    const { seen, iterations } = state;
    clearReentrantLoop(context, loopId);
    return { continue: false, loopId, iterations, total: seen.size, reason: "done" };
  }

  async executeFrom(run, flow, startId, signal, context, out, byId, { stopIds = new Set(["end"]) } = {}) {
    let current = startId;
    const visitedGuard = new Map();
    while (current && !stopIds.has(current)) {
      if (signal.aborted) throw new Error("Đã dừng flow");
      const step = byId.get(current);
      if (!step) throw new Error("Flow chứa liên kết không hợp lệ");
      await this.waitForDebugGate(run, step, signal, context);
      visitedGuard.set(current, (visitedGuard.get(current) || 0) + 1);
      if (visitedGuard.get(current) > 20_000) throw new Error("Flow có vẻ bị lặp vô hạn");

      if (REENTRANT_LOOP_TYPES.has(step.type)) {
        let advance;
        try {
          advance = await this.advanceReentrantLoop(run, flow, step, signal, context);
        } catch (error) {
          run.entries.push({
            stepId: step.id, index: run.entries.length, type: step.type,
            status: signal.aborted ? "cancelled" : "error",
            startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(),
            result: null, error: error.message,
            input: redactDebugValue(deepSubstitute(step, context)),
            variablesBefore: redactDebugValue(context.variables),
            variablesAfter: redactDebugValue(context.variables),
            loopData: redactDebugValue(context.loopData || {}),
            loop: redactDebugValue(context.loop || null)
          });
          syncRunContext(run, context);
          this.persist(run);
          throw error;
        }
        run.entries.push({
          stepId: step.id, index: run.entries.length, type: step.type, status: "success",
          startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(),
          result: advance, error: null,
          input: redactDebugValue(deepSubstitute(step, context)),
          variablesBefore: redactDebugValue(context.variables),
          variablesAfter: redactDebugValue(context.variables),
          loopData: redactDebugValue(context.loopData || {}),
          loop: redactDebugValue(context.loop || null)
        });
        context.steps[step.id] = advance;
        syncRunContext(run, context);
        this.persist(run);
        if (advance.continue) {
          current = this.nextNode(out, step.id, "out");
          if (!current) throw new Error(`Hãy nối ${step.type} vào thân vòng lặp`);
          continue;
        }
        const brk = findStepByLoopId(byId, advance.loopId, (s) => s.type === "loop_breakpoint");
        if (!brk) throw new Error(`Thiếu node Kết thúc vòng lặp với Loop ID "${advance.loopId}"`);
        current = this.nextNode(out, brk.id, "out");
        if (!current) return { next: "end" };
        continue;
      }

      if (step.type === "loop_breakpoint") {
        const result = await this.runSingle(run, flow, step, signal, context, out, byId);
        const loopId = String(step.loopId || "").slice(0, 40);
        const loopStep = findStepByLoopId(byId, loopId, (s) => REENTRANT_LOOP_TYPES.has(s.type));
        if (!loopStep) throw new Error(`Không tìm thấy node lặp với Loop ID "${loopId}"`);
        if (step.clearLoop === true || result?.clearLoop) {
          clearReentrantLoop(context, loopId);
          current = this.nextNode(out, step.id, "out");
          if (!current) return { next: "end" };
          continue;
        }
        current = loopStep.id;
        continue;
      }

      const result = await this.runSingle(run, flow, step, signal, context, out, byId);
      if (result?.end) return { end: true };
      if (result?.caught && result?.branch === "error") {
        current = this.nextNode(out, step.id, "error");
        if (!current) return { next: "end" };
        continue;
      }
      if (BRANCH_TYPES.has(step.type)) {
        const handle = result?.branch === "false" ? "false" : "true";
        current = this.nextNode(out, step.id, handle);
        if (!current) throw new Error(`Hãy nối cổng ${handle} của điều kiện`);
        continue;
      }
      current = this.nextNode(out, step.id, "out");
      if (!current) throw new Error("Hãy nối node vào bước tiếp theo hoặc Kết thúc");
    }
    return { next: current };
  }

  async runNested(flow, profile, { variables = {}, signal, callStack = null } = {}) {
    const run = {
      id: randomUUID(), flowId: flow.id, flowName: flow.name, profile, batchId: null,
      status: "running", currentStep: -1, totalSteps: flow.steps.length,
      startedAt: new Date().toISOString(), finishedAt: null, entries: [], error: null,
      variables: { ...(flow.variables || {}), ...variables }, nested: true,
      callStack: Array.isArray(callStack) ? callStack : [flow.id]
    };
    this.runs.set(run.id, run);
    try {
      await this.execute(run, flow, signal || AbortSignal.timeout(300_000));
    } finally {
      this.persist(run);
    }
    return run;
  }

  async maybeCloseProfile(run) {
    if (!run?.closeProfileAfter || !run.profile || run.status === "cancelled") return;
    try {
      await this.client.stop(run.profile);
      run.profileClosed = true;
    } catch (error) {
      run.profileClosed = false;
      run.profileCloseError = error.message;
    }
  }

  async execute(run, flow, signal) {
    const storage = this.storageProvider ? this.storageProvider() : {};
    const { common, social } = this.resolveSocialBundle(run.profile);
    const context = buildContext(flow, { profile: run.profile, variables: run.variables, storage, common, social });
    context._callStack = Array.isArray(run.callStack) ? [...run.callStack] : [flow.id];
    const out = this.outgoingMap(flow);
    const byId = new Map(flow.steps.map((step) => [step.id, step]));
    let finalStatus = "error";
    try {
      await this.ensureBrowser(run.profile, signal);
      const first = this.nextNode(out, "start", "out");
      if (!first) throw new Error("Hãy nối cổng Bắt đầu vào node đầu tiên");
      await this.executeFrom(run, flow, first, signal, context, out, byId, { stopIds: new Set(["end"]) });
      finalStatus = "success";
    } catch (error) {
      if (error?.code === "WORKFLOW_STOP") {
        finalStatus = "cancelled";
        run.error = error.message;
      } else {
        finalStatus = signal.aborted ? "cancelled" : "error";
        run.error = error.message;
      }
    } finally {
      syncRunContext(run, context);
      if (finalStatus !== "cancelled") {
        await this.maybeCloseProfile(run);
      }
      run.status = finalStatus;
      run.finishedAt = new Date().toISOString();
      this.persist(run);
      if (this.onRunFinished && (finalStatus === "success" || finalStatus === "error")) {
        try { this.onRunFinished(run); } catch {}
      }
    }
  }

  setRunFinishedListener(fn) {
    this.onRunFinished = typeof fn === "function" ? fn : null;
  }

  async runStepDirect(profile, step, { variables = {} } = {}) {
    if (typeof profile !== "string" || !profile.trim()) throw new Error("Chọn profile trước khi chạy thử");
    if (!step || typeof step !== "object" || !step.type) throw new Error("Thiếu thông tin bước cần chạy thử");
    if (LOOP_TYPES.has(step.type) || REENTRANT_LOOP_TYPES.has(step.type) || ["blocks_group", "block_package", "loop_breakpoint"].includes(step.type)) {
      throw new Error("Node điều khiển/nhóm cần chạy thử bằng chạy flow tới breakpoint");
    }
    const t0 = Date.now();
    const controller = new AbortController();
    const storage = this.storageProvider ? this.storageProvider() : {};
    const { common, social } = this.resolveSocialBundle(profile);
    const context = buildContext({ variables: {} }, { profile, variables, storage, common, social });
    await this.ensureBrowser(profile, controller.signal);
    const input = redactDebugValue(step.type === "js_code" ? step : deepSubstitute(step, context));
    try {
      const result = await executeStep(this.client, profile, step, controller.signal, context, {
        filesRoot: this.filesRoot, storageStore: this.storageStore, runner: this
      });
      return {
        ok: true,
        type: step.type,
        elapsedMs: Date.now() - t0,
        input,
        output: redactDebugValue(result),
        variables: redactDebugValue(context.variables)
      };
    } catch (error) {
      return {
        ok: false,
        type: step.type,
        elapsedMs: Date.now() - t0,
        input,
        output: null,
        error: error.message,
        variables: redactDebugValue(context.variables)
      };
    }
  }

  async debugStep(flow, profile, stepId, { variables = {} } = {}) {
    if (typeof profile !== "string" || !profile.trim()) throw new Error("Chọn profile trước khi debug");
    const step = flow.steps.find((item) => item.id === stepId);
    if (!step) throw new Error("Không tìm thấy node cần debug");
    if (LOOP_TYPES.has(step.type) || REENTRANT_LOOP_TYPES.has(step.type) || ["blocks_group", "block_package", "loop_breakpoint"].includes(step.type)) {
      throw new Error("Node điều khiển/nhóm cần debug bằng chạy flow tới breakpoint");
    }
    const controller = new AbortController();
    const storage = this.storageProvider ? this.storageProvider() : {};
    const { common, social } = this.resolveSocialBundle(profile);
    const context = buildContext(flow, { profile, variables, storage, common, social });
    await this.ensureBrowser(profile, controller.signal);
    const input = redactDebugValue(step.type === "js_code" ? step : deepSubstitute(step, context));
    const startedAt = new Date().toISOString();
    try {
      const result = await executeStep(this.client, profile, step, controller.signal, context, {
        filesRoot: this.filesRoot, storageStore: this.storageStore, runner: this
      });
      return { success: true, stepId, type: step.type, startedAt, finishedAt: new Date().toISOString(), input, output: redactDebugValue(result), ...snapshotContext(context) };
    } catch (error) {
      return { success: false, stepId, type: step.type, startedAt, finishedAt: new Date().toISOString(), input, output: null, error: error.message, ...snapshotContext(context) };
    }
  }

  get(id) { return this.runs.get(id); }
  list() { return [...this.runs.values()].reverse(); }
  getBatch(id) { return this.batches.get(id); }
  listBatches() { return [...this.batches.values()].reverse(); }

  finalizeCancelled(run, message = "Đã dừng flow") {
    if (!run || !["running", "paused"].includes(run.status)) return;
    run.status = "cancelled";
    run.finishedAt = run.finishedAt || new Date().toISOString();
    run.error = run.error || message;
    run.pausedAtStepId = null;
    run.pauseBeforeNext = false;
    this.persist(run);
  }

  cancel(id) {
    const run = this.runs.get(id);
    if (!run) return false;
    if (!["running", "paused"].includes(run.status)) return true;
    const controller = this.controllers.get(id);
    if (controller) {
      try { controller.abort(); } catch {}
      setTimeout(() => {
        if (!run || !["running", "paused"].includes(run.status)) return;
        this.debugWaiters.delete(id);
        this.controllers.delete(id);
        this.finalizeCancelled(run);
      }, 300);
      return true;
    }
    this.debugWaiters.delete(id);
    this.finalizeCancelled(run);
    return true;
  }

  cancelByProfile(profile) {
    const name = String(profile || "").trim();
    if (!name) return [];
    const cancelled = [];
    for (const run of [...this.runs.values()]) {
      if (run.profile !== name || !["running", "paused"].includes(run.status)) continue;
      this.cancel(run.id);
      cancelled.push(run.id);
    }
    this.reclaimStaleRuns(name);
    return cancelled;
  }

  resume(id, { step = false } = {}) {
    const resume = this.debugWaiters.get(id);
    if (!resume) return false;
    resume(step ? "step" : "continue");
    return true;
  }

  cancelBatch(id) {
    const batch = this.batches.get(id);
    if (!batch) return false;
    for (const runId of batch.runIds) this.cancel(runId);
    batch.status = "cancelled";
    batch.finishedAt = new Date().toISOString();
    return true;
  }
}

function redactDebugValue(value) {
  if (Array.isArray(value)) return value.map(redactDebugValue);
  if (!value || typeof value !== "object") return value;
  const result = {};
  for (const [key, item] of Object.entries(value)) {
    result[key] = /token|secret|password|api.?key|authorization|cookie/i.test(key) ? "••••••••" : redactDebugValue(item);
  }
  return result;
}

module.exports = {
  FlowRunner, executeStep, pause, buildContext, resolveArraySource, redactDebugValue, snapshotContext, syncRunContext
};
