"use strict";

const { randomUUID } = require("node:crypto");
const {
  applyCommonMeta,
  applySelectorMeta,
  applyVariableMeta,
  optionalString,
  validateTimeout
} = require("./step-options");
const { RULE_OPS, rulesToExpression } = require("./expression");
const { normalizeSocialLabels } = require("./social-accounts");

const BRANCH_TYPES = new Set(["conditions", "element_exists", "browser_request"]);
const LOOP_TYPES = new Set();
const REENTRANT_LOOP_TYPES = new Set(["while_loop", "repeat_task", "loop_data", "loop_elements"]);
const MULTI_OUT_TYPES = new Set([...BRANCH_TYPES]);
const SELECTOR_TYPES = new Set([
  "click", "type", "wait", "text", "element_exists", "hover", "attribute", "loop_elements",
  "scroll", "switch_frame", "create_element", "save_assets", "browser_event", "upload"
]);
const VARIABLE_TYPES = new Set([
  "text", "attribute", "evaluate", "js_code", "cookies", "http_request", "clipboard_read", "get_file_path",
  "read_file", "excel_read", "generate_2fa", "random", "split_data", "sort_data",
  "file_action", "zip", "export_data", "data_mapping", "command", "tab_url", "send_telegram",
  "chatgpt", "mcp_client", "google_sheets", "google_drive", "google_sheets_drive",
  "browser_request", "save_assets", "upload",
  "network_sniffer", "wait_response", "execute_workflow"
]);

const ERROR_PORT_FORBIDDEN = new Set([
  "while_loop", "repeat_task", "loop_data", "loop_elements", "loop_breakpoint", "end_flow"
]);

function allowsErrorPort(type) {
  return Boolean(STEP_TYPES[type]) && !ERROR_PORT_FORBIDDEN.has(type);
}

const STEP_TYPES = Object.freeze({
  navigate: { label: "Mở URL", category: "browser", fields: ["url"], outs: ["out"] },
  new_tab: { label: "Mở tab mới", category: "browser", fields: ["url"], outs: ["out"] },
  select_tab: { label: "Chọn tab", category: "browser", fields: ["index"], outs: ["out"] },
  close_tab: { label: "Đóng tab", category: "browser", fields: ["index"], outs: ["out"] },
  back: { label: "Quay lại", category: "browser", fields: [], outs: ["out"] },
  forward: { label: "Tiến tới", category: "browser", fields: [], outs: ["out"] },
  reload: { label: "Tải lại trang", category: "browser", fields: [], outs: ["out"] },
  stop_browser: { label: "Đóng trình duyệt", category: "browser", fields: [], outs: ["out"] },
  switch_frame: { label: "Chuyển frame", category: "browser", fields: ["selector"], outs: ["out"] },
  handle_dialog: { label: "Xử lý dialog", category: "browser", fields: ["accept", "prompt_text", "timeout"], outs: ["out"] },
  zoom: { label: "Zoom trang", category: "browser", fields: ["factor"], outs: ["out"] },
  cookies: { label: "Cookie runtime", category: "browser", fields: ["mode", "cookiesJson", "variable"], outs: ["out"] },
  click: { label: "Nhấp phần tử", category: "interaction", fields: ["selector"], outs: ["out"] },
  click_at: { label: "Nhấp tọa độ", category: "interaction", fields: ["x", "y"], outs: ["out"] },
  hover: { label: "Hover phần tử", category: "interaction", fields: ["selector", "timeout"], outs: ["out"] },
  scroll: { label: "Cuộn trang", category: "interaction", fields: ["selector", "delta_x", "delta_y", "x", "y"], outs: ["out"] },
  mouse_move: { label: "Di chuyển chuột", category: "interaction", fields: ["x", "y", "steps"], outs: ["out"] },
  type: { label: "Nhập văn bản", category: "interaction", fields: ["selector", "text"], outs: ["out"] },
  keyboard: { label: "Gõ phím vào focus", category: "interaction", fields: ["text"], outs: ["out"] },
  press: { label: "Nhấn phím", category: "interaction", fields: ["key"], outs: ["out"] },
  wait: { label: "Chờ phần tử", category: "interaction", fields: ["selector"], outs: ["out"] },
  evaluate: { label: "Chạy JS (Trang)", category: "interaction", fields: ["expression", "variable"], outs: ["out"] },
  js_code: { label: "Chạy JS (Node)", category: "data", fields: ["code", "variable"], outs: ["out"] },
  upload: { label: "Upload file", category: "interaction", fields: ["selector", "path", "variable"], outs: ["out"] },
  text: { label: "Lấy văn bản", category: "data", fields: ["selector", "variable"], outs: ["out"] },
  attribute: { label: "Lấy attribute", category: "data", fields: ["selector", "name", "variable", "timeout"], outs: ["out"] },
  screenshot: { label: "Chụp màn hình", category: "data", fields: [], outs: ["out"] },
  set_variable: { label: "Gán biến", category: "data", fields: ["variable", "value"], outs: ["out"] },
  increase_variable: { label: "Tăng biến", category: "data", fields: ["variable", "amount"], outs: ["out"] },
  slice_variable: { label: "Cắt chuỗi biến", category: "data", fields: ["variable", "start", "end", "output"], outs: ["out"] },
  regex_variable: { label: "Regex biến", category: "data", fields: ["variable", "pattern", "output", "flags"], outs: ["out"] },
  random: { label: "Random", category: "data", fields: ["min", "max", "variable", "charset", "length"], outs: ["out"] },
  http_request: { label: "HTTP request", category: "data", fields: ["method", "url", "body", "variable"], outs: ["out"] },
  generate_2fa: { label: "Mã 2FA", category: "data", fields: ["secret", "variable"], outs: ["out"] },
  clipboard_read: { label: "Đọc clipboard", category: "data", fields: ["variable"], outs: ["out"] },
  clipboard_write: { label: "Ghi clipboard", category: "data", fields: ["text"], outs: ["out"] },
  read_file: { label: "Đọc file", category: "file", fields: ["path", "variable"], outs: ["out"] },
  write_file: { label: "Ghi file", category: "file", fields: ["path", "content"], outs: ["out"] },
  get_file_path: { label: "Đường dẫn file", category: "file", fields: ["path", "variable"], outs: ["out"] },
  excel_read: { label: "Đọc Excel", category: "file", fields: ["path", "sheet", "variable"], outs: ["out"] },
  excel_write: { label: "Ghi Excel", category: "file", fields: ["path", "sheet", "source"], outs: ["out"] },
  file_action: { label: "Thao tác file", category: "file", fields: ["action", "path", "destPath", "content", "variable"], outs: ["out"] },
  zip: { label: "Zip / Unzip", category: "file", fields: ["action", "sourcePath", "outputZip", "zipFilePath", "destDir", "variable"], outs: ["out"] },
  split_data: { label: "Tách dữ liệu", category: "data", fields: ["source", "separator", "variable"], outs: ["out"] },
  sort_data: { label: "Sắp xếp dữ liệu", category: "data", fields: ["source", "key", "order", "variable"], outs: ["out"] },
  insert_data: { label: "Thêm phần tử", category: "data", fields: ["source", "value", "index"], outs: ["out"] },
  delete_data: { label: "Xóa phần tử", category: "data", fields: ["source", "index"], outs: ["out"] },
  export_data: { label: "Xuất dữ liệu", category: "data", fields: ["source", "format", "path", "variable"], outs: ["out"] },
  data_mapping: { label: "Map dữ liệu", category: "data", fields: ["source", "mapping", "variable"], outs: ["out"] },
  send_telegram: { label: "Gửi Telegram", category: "data", fields: ["botToken", "chatId", "text", "variable"], outs: ["out"] },
  tab_url: { label: "Lấy URL tab", category: "browser", fields: ["variable"], outs: ["out"] },
  emulate: { label: "Emulate thiết bị", category: "browser", fields: ["deviceModel"], outs: ["out"] },
  network_toggle: { label: "Bật/tắt mạng", category: "browser", fields: ["offline"], outs: ["out"] },
  resource_block: { label: "Chặn tài nguyên", category: "browser", fields: ["enabled", "resourceTypes", "urlPatterns"], outs: ["out"] },
  network_sniffer: { label: "Bắt XHR / API", category: "data", fields: ["mode", "urlPattern", "method", "resourceTypes", "parseJson", "clear", "variable"], outs: ["out"] },
  wait_response: { label: "Chờ API Response", category: "interaction", fields: ["urlPattern", "method", "statusCode", "timeout", "parseJson", "variable"], outs: ["out"] },
  tab_loaded: { label: "Chờ tab load", category: "browser", fields: ["waitForNavigation", "timeout"], outs: ["out"] },
  window_state: { label: "Trạng thái cửa sổ", category: "browser", fields: ["windowState"], outs: ["out"] },
  create_element: { label: "Tạo element", category: "interaction", fields: ["selector", "html", "insertAt"], outs: ["out"] },
  browser_request: { label: "Browser request", category: "interaction", fields: ["method", "url", "headers", "body", "variable"], outs: ["true", "false"] },
  browser_event: { label: "Chờ browser event", category: "interaction", fields: ["selector", "timeout"], outs: ["out"] },
  save_assets: { label: "Lưu asset", category: "interaction", fields: ["selector", "url", "path", "variable"], outs: ["out"] },
  chatgpt: { label: "ChatGPT", category: "ai", fields: ["apiKey", "model", "system", "prompt", "variable"], outs: ["out"] },
  mcp_client: { label: "MCP Client", category: "ai", fields: ["endpoint", "tool", "arguments", "token", "variable"], outs: ["out"] },
  google_sheets: { label: "Google Sheets", category: "cloud", fields: ["accessToken", "spreadsheetId", "range", "sheetAction", "values", "variable"], outs: ["out"] },
  google_drive: { label: "Google Drive", category: "cloud", fields: ["accessToken", "driveAction", "fileId", "path", "query", "variable"], outs: ["out"] },
  google_sheets_drive: { label: "Sheets + Drive", category: "cloud", fields: ["accessToken", "spreadsheetId", "range", "sheetAction", "values", "variable"], outs: ["out"] },
  command: { label: "Chạy lệnh", category: "general", fields: ["command", "regex", "timeout", "variable"], outs: ["out"] },
  log: { label: "Ghi log", category: "general", fields: ["message"], outs: ["out"] },
  webhook: { label: "Webhook", category: "general", fields: ["url", "body"], outs: ["out"] },
  delay: { label: "Tạm dừng", category: "general", fields: ["milliseconds"], outs: ["out"] },
  blocks_group: { label: "Nhóm node", category: "general", fields: ["name", "blocks"], outs: ["out"] },
  block_package: { label: "Block package", category: "general", fields: ["name", "blocks"], outs: ["out"] },
  trigger: { label: "Trigger", category: "logic", fields: ["triggerData"], outs: ["out"] },
  end_flow: { label: "Kết thúc flow", category: "logic", fields: [], outs: ["out"] },
  throw_error: { label: "Phát lỗi (Throw)", category: "logic", fields: ["message"], outs: ["out"] },
  execute_workflow: { label: "Chạy workflow khác", category: "logic", fields: ["workflowId", "isolateVariables", "inputMapping", "outputMapping", "variable"], outs: ["out"] },
  workflow_state: { label: "Workflow state", category: "logic", fields: ["stateAction"], outs: ["out"] },
  wait_connections: { label: "Chờ kết nối", category: "logic", fields: ["milliseconds"], outs: ["out"] },
  conditions: { label: "Điều kiện", category: "logic", fields: ["rules", "match", "expression"], outs: ["true", "false"] },
  element_exists: { label: "Phần tử tồn tại", category: "logic", fields: ["selector", "timeout"], outs: ["true", "false"] },
  while_loop: { label: "Vòng while", category: "logic", fields: ["rules", "match", "expression", "loopId", "maxIterations"], outs: ["out"] },
  repeat_task: { label: "Lặp N lần", category: "logic", fields: ["repeatFor", "loopId"], outs: ["out"] },
  loop_data: { label: "Lặp dữ liệu", category: "logic", fields: ["source", "itemVariable", "loopId", "maxIterations", "reverseLoop"], outs: ["out"] },
  loop_elements: {
    label: "Lặp phần tử",
    category: "logic",
    fields: ["selector", "itemVariable", "loopId", "maxIterations", "reverseLoop", "loadMoreAction", "actionElSelector", "actionElMaxWaitTime", "actionPageMaxWaitTime", "timeout"],
    outs: ["out"]
  },
  loop_breakpoint: { label: "Kết thúc vòng lặp", category: "logic", fields: ["loopId", "clearLoop"], outs: ["out"] }
});

const GROUP_FORBIDDEN = new Set([
  "blocks_group", "block_package", "conditions", "element_exists", "browser_request",
  "while_loop", "repeat_task", "loop_data", "loop_elements", "loop_breakpoint",
  "execute_workflow", "end_flow", "wait_connections"
]);

function nonEmpty(value, field) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${field} không được để trống`);
  return value.trim();
}

function validatePosition(input, label) {
  const x = Number(input?.x);
  const y = Number(input?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > 50000 || y > 50000) {
    throw new Error(`${label}: vị trí node không hợp lệ`);
  }
  return { x: Math.round(x), y: Math.round(y) };
}

function validateStep(input, index) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error(`Bước ${index + 1} không hợp lệ`);
  const type = input.type;
  const spec = STEP_TYPES[type];
  if (!spec) throw new Error(`Bước ${index + 1}: loại không được hỗ trợ (${type})`);
  const label = `Bước ${index + 1}`;
  const step = { id: typeof input.id === "string" && input.id ? input.id : randomUUID(), type };
  if (input.position !== undefined) step.position = validatePosition(input.position, label);
  applyCommonMeta(step, input, label);

  if (type === "navigate" || type === "new_tab") {
    step.url = nonEmpty(input.url, `${label}: URL`);
    if (!/^(https?:\/\/|about:|{{)/i.test(step.url)) {
      throw new Error(`${label}: URL phải bắt đầu bằng http://, https://, about: hoặc {{`);
    }
    const waitNav = String(input.waitForNavigation || "load");
    if (!["load", "domcontentloaded", "networkidle", "commit"].includes(waitNav)) {
      throw new Error(`${label}: waitForNavigation không hợp lệ`);
    }
    step.waitForNavigation = waitNav;
    step.waitTabLoaded = input.waitTabLoaded === true;
    step.active = input.active !== false;
  }
  if (SELECTOR_TYPES.has(type)) {
    applySelectorMeta(step, input, label, {
      required: !["scroll", "switch_frame", "create_element", "save_assets", "browser_event"].includes(type)
    });
  }
  if (type === "type") {
    step.text = optionalString(input.text ?? input.value);
    step.submit = input.submit === true;
    step.clear = input.clear !== false && input.clearValue !== false;
    step.clearValue = step.clear;
    const td = Number(input.typingDelay) || 0;
    if (!Number.isFinite(td) || td < 0 || td > 2000) throw new Error(`${label}: typingDelay phải từ 0 đến 2000`);
    step.typingDelay = Math.round(td);
    step.humanType = input.humanType === true;
    step.humanTypos = input.humanTypos === true;
    step.timeout = validateTimeout(input.timeout ?? input.waitSelectorTimeout, label);
  }
  if (["click", "wait", "element_exists", "hover", "attribute", "loop_elements", "handle_dialog"].includes(type)) {
    const fallback = type === "element_exists" || type === "handle_dialog" ? 3000 : 10_000;
    if (type === "handle_dialog") {
      const timeout = input.timeout === undefined || input.timeout === "" ? 0 : Number(input.timeout);
      if (!Number.isInteger(timeout) || timeout < 0 || timeout > 55_000) {
        throw new Error(`${label}: timeout phải từ 0 đến 55000 ms`);
      }
      step.timeout = timeout;
    } else if (type !== "type") {
      step.timeout = validateTimeout(input.timeout ?? input.waitSelectorTimeout, label, fallback);
    }
  }
  if (type === "click") {
    step.selectOption = ["leftClick", "rightClick", "doubleClick"].includes(input.selectOption) ? input.selectOption : "leftClick";
    step.humanClick = input.humanClick === true;
    const clickDelay = input.clickDelay === undefined || input.clickDelay === "" ? 0 : Number(input.clickDelay);
    if (!Number.isInteger(clickDelay) || clickDelay < 0 || clickDelay > 5000) throw new Error(`${label}: clickDelay không hợp lệ`);
    step.clickDelay = clickDelay;
  }
  if (type === "element_exists") {
    const tryCount = input.tryCount === undefined || input.tryCount === "" ? 1 : Number(input.tryCount);
    if (!Number.isInteger(tryCount) || tryCount < 1 || tryCount > 20) throw new Error(`${label}: tryCount phải từ 1 đến 20`);
    step.tryCount = tryCount;
    const waitBetween = input.waitBetweenRetries === undefined || input.waitBetweenRetries === "" ? 0 : Number(input.waitBetweenRetries);
    if (!Number.isInteger(waitBetween) || waitBetween < 0 || waitBetween > 30_000) throw new Error(`${label}: waitBetweenRetries không hợp lệ`);
    step.waitBetweenRetries = waitBetween;
    step.throwError = input.throwError === true;
  }
  if (type === "text" || type === "attribute") {
    if (type === "text") {
      step.regex = optionalString(input.regex, 500);
      step.prefixText = optionalString(input.prefixText, 500);
      step.suffixText = optionalString(input.suffixText, 500);
      step.useTextContent = input.useTextContent === true;
    }
    step.multiple = input.multiple === true;
    step.saveData = input.saveData === true;
    step.dataColumn = optionalString(input.dataColumn, 120) || "value";
    step.storageTable = optionalString(input.storageTable, 120);
  }
  if (type === "press") step.key = nonEmpty(input.key, `${label}: phím`);
  if (type === "keyboard") {
    step.text = optionalString(input.text);
    step.humanType = input.humanType === true;
    step.humanTypos = input.humanTypos === true;
    const td = Number(input.typingDelay) || 0;
    step.typingDelay = Number.isFinite(td) && td >= 0 && td <= 2000 ? Math.round(td) : 0;
  }
  if (type === "clipboard_write") step.text = optionalString(input.text);
  if (type === "hover") {
    step.humanHover = input.humanHover === true;
  }
  if (type === "click_at" || type === "mouse_move") {
    const xText = typeof input.x === "string" ? input.x.trim() : "";
    const yText = typeof input.y === "string" ? input.y.trim() : "";
    step.x = (xText.includes("{{") || xText.includes("variables.")) ? xText : Math.round(Number(input.x));
    step.y = (yText.includes("{{") || yText.includes("variables.")) ? yText : Math.round(Number(input.y));
    if (typeof step.x === "number" && !Number.isFinite(step.x)) throw new Error(`${label}: tọa độ x không hợp lệ`);
    if (typeof step.y === "number" && !Number.isFinite(step.y)) throw new Error(`${label}: tọa độ y không hợp lệ`);
    if (type === "click_at") step.humanClick = input.humanClick === true;
  }
  if (type === "mouse_move") {
    const steps = input.steps === undefined || input.steps === "" ? 1 : Number(input.steps);
    if (!Number.isInteger(steps) || steps < 1 || steps > 100) throw new Error(`${label}: steps phải từ 1 đến 100`);
    step.steps = steps;
    step.bezier = input.bezier === true;
  }
  if (type === "scroll") {
    step.delta_x = Number(input.delta_x) || 0;
    step.delta_y = Number(input.delta_y) || 0;
    if (input.x !== undefined && input.x !== "") step.x = Number(input.x);
    if (input.y !== undefined && input.y !== "") step.y = Number(input.y);
    step.humanScroll = input.humanScroll === true;
  }
  if (type === "attribute") {
    step.name = nonEmpty(input.name || input.attributeName, `${label}: tên attribute`);
    step.attributeName = step.name;
  }
  if (type === "handle_dialog") {
    step.accept = input.accept !== false;
    step.prompt_text = optionalString(input.prompt_text);
  }
  if (type === "zoom") {
    const factor = Number(input.factor === undefined || input.factor === "" ? 1 : input.factor);
    if (!Number.isFinite(factor) || factor < 0.25 || factor > 5) throw new Error(`${label}: zoom phải từ 0.25 đến 5`);
    step.factor = factor;
  }
  if (type === "cookies") {
    const mode = String(input.mode || input.type || "get").toLowerCase();
    if (!["get", "set"].includes(mode)) throw new Error(`${label}: mode cookie phải là get hoặc set`);
    step.mode = mode;
    step.useJson = input.useJson === true || Boolean(String(input.cookiesJson || input.jsonCode || "").trim());
    step.cookiesJson = optionalString(input.cookiesJson || input.jsonCode, 200_000);
    step.cookieName = optionalString(input.cookieName || (mode === "set" ? input.name : ""), 200);
    step.cookieValue = optionalString(input.cookieValue || input.value, 10_000);
    step.cookieUrl = optionalString(input.cookieUrl || input.url, 2000);
    step.cookieDomain = optionalString(input.domain, 500);
    step.cookiePath = optionalString(input.path, 500) || "/";
    step.httpOnly = input.httpOnly === true;
    step.secure = input.secure === true;
    step.sameSite = optionalString(input.sameSite, 40);
    step.getAll = input.getAll !== false;
    if (mode === "set" && !step.useJson && !step.cookieName) throw new Error(`${label}: cần cookiesJson hoặc tên cookie khi set`);
    if (mode === "set" && step.useJson && !step.cookiesJson.trim()) throw new Error(`${label}: cookiesJson bắt buộc khi dùng JSON`);
  }
  if (type === "delay") {
    const ms = Number(input.milliseconds ?? input.time);
    if (!Number.isInteger(ms) || ms < 0 || ms > 120_000) throw new Error(`${label}: thời gian chờ phải từ 0 đến 120000 ms`);
    step.milliseconds = ms;
  }
  if (type === "select_tab" || type === "close_tab") {
    const tabIndex = Number(input.index);
    if (!Number.isInteger(tabIndex) || tabIndex < 0) throw new Error(`${label}: chỉ số tab không hợp lệ`);
    step.index = tabIndex;
  }
  if (type === "evaluate") step.expression = nonEmpty(input.expression, `${label}: biểu thức`);
  if (type === "js_code") step.code = optionalString(input.code, 100_000);
  if (type === "upload") {
    step.path = nonEmpty(input.path, `${label}: path file`);
    step.timeout = validateTimeout(input.timeout ?? input.waitSelectorTimeout, label, 15_000);
  }
  if (type === "set_variable") {
    step.variable = nonEmpty(input.variable || input.variableName, `${label}: tên biến`);
    step.variableName = step.variable;
    step.value = optionalString(input.value);
    step.assignVariable = true;
  }
  if (type === "increase_variable") {
    step.variable = nonEmpty(input.variable || input.variableName, `${label}: tên biến`);
    const amount = input.amount === undefined || input.amount === "" ? 1 : Number(input.amount);
    if (!Number.isFinite(amount)) throw new Error(`${label}: amount không hợp lệ`);
    step.amount = amount;
  }
  if (type === "slice_variable") {
    step.variable = nonEmpty(input.variable || input.variableName, `${label}: tên biến`);
    step.start = Number(input.start) || 0;
    step.end = input.end === undefined || input.end === "" ? undefined : Number(input.end);
    step.output = optionalString(input.output, 120) || step.variable;
  }
  if (type === "regex_variable") {
    step.variable = nonEmpty(input.variable || input.variableName, `${label}: tên biến`);
    step.pattern = nonEmpty(input.pattern, `${label}: pattern`);
    step.output = optionalString(input.output, 120) || step.variable;
    step.flags = optionalString(input.flags, 20) || "";
  }
  if (type === "random") {
    const min = input.min === undefined || input.min === "" ? 0 : Number(input.min);
    const max = input.max === undefined || input.max === "" ? 100 : Number(input.max);
    if (!Number.isFinite(min) || !Number.isFinite(max)) throw new Error(`${label}: min/max không hợp lệ`);
    step.min = min;
    step.max = max;
    step.charset = optionalString(input.charset, 500);
    const length = input.length === undefined || input.length === "" ? 0 : Number(input.length);
    if (!Number.isInteger(length) || length < 0 || length > 10_000) throw new Error(`${label}: length không hợp lệ`);
    step.length = length;
  }
  if (type === "generate_2fa") step.secret = nonEmpty(input.secret, `${label}: secret`);
  if (["read_file", "write_file", "get_file_path", "excel_read", "excel_write"].includes(type)) {
    step.path = nonEmpty(input.path, `${label}: path`);
  }
  if (type === "write_file") step.content = optionalString(input.content, 2_000_000);
  if (type === "excel_read" || type === "excel_write") step.sheet = optionalString(input.sheet, 120) || "Sheet1";
  if (type === "excel_write") step.source = nonEmpty(input.source, `${label}: source`);
  if (type === "split_data") {
    step.source = nonEmpty(input.source, `${label}: source`);
    step.separator = optionalString(input.separator, 20) || ",";
  }
  if (type === "sort_data") {
    step.source = nonEmpty(input.source, `${label}: source`);
    step.key = optionalString(input.key, 120);
    step.order = String(input.order || "asc").toLowerCase() === "desc" ? "desc" : "asc";
  }
  if (type === "insert_data") {
    step.source = nonEmpty(input.source, `${label}: source`);
    step.value = optionalString(input.value);
    step.index = input.index === undefined || input.index === "" ? -1 : Number(input.index);
  }
  if (type === "delete_data") {
    step.source = nonEmpty(input.source, `${label}: source`);
    step.index = Number(input.index);
    if (!Number.isInteger(step.index) || step.index < 0) throw new Error(`${label}: index không hợp lệ`);
  }
  if (type === "http_request") {
    const method = String(input.method || "GET").toUpperCase();
    if (!["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method)) throw new Error(`${label}: method HTTP không hợp lệ`);
    step.method = method;
    step.url = nonEmpty(input.url, `${label}: URL`);
    step.body = optionalString(input.body);
  }
  if (type === "log") step.message = optionalString(input.message || input.log);
  if (type === "webhook") {
    step.url = nonEmpty(input.url, `${label}: URL`);
    step.body = optionalString(input.body);
    step.method = String(input.method || "POST").toUpperCase();
  }
  if (type === "conditions" || type === "while_loop") {
    const unaryOps = new Set(["truthy", "falsy", "empty", "not_empty"]);
    const rules = Array.isArray(input.rules) ? input.rules.slice(0, 20) : [];
    step.rules = rules.map((rule, ruleIndex) => {
      if (!rule || typeof rule !== "object") throw new Error(`${label}: rule ${ruleIndex + 1} không hợp lệ`);
      const op = String(rule.op || "==");
      if (!RULE_OPS.has(op)) throw new Error(`${label}: op rule không hỗ trợ (${op})`);
      const item = {
        left: optionalString(rule.left, 500),
        op,
        right: optionalString(rule.right, 500),
        join: String(rule.join || "and").toLowerCase() === "or" ? "or" : "and"
      };
      if (!item.left && !unaryOps.has(op)) throw new Error(`${label}: rule ${ruleIndex + 1} thiếu giá trị trái`);
      return item;
    });
    const matchRaw = String(input.match || "all").toLowerCase();
    step.match = ["all", "any", "chain"].includes(matchRaw) ? matchRaw : "all";
    if (step.rules.length) {
      step.expression = optionalString(input.expression, 2000) || rulesToExpression(step.rules, step.match) || "true";
    } else {
      step.expression = nonEmpty(input.expression, `${label}: thêm ít nhất một điều kiện hoặc biểu thức`);
    }
  }
  if (type === "conditions") {
    step.retryConditions = input.retryConditions === true;
    const retryCount = input.retryCount === undefined || input.retryCount === "" ? 0 : Number(input.retryCount);
    if (!Number.isInteger(retryCount) || retryCount < 0 || retryCount > 100) throw new Error(`${label}: retryCount không hợp lệ`);
    step.retryCount = retryCount;
    step.retryTimeout = retryCount ? validateTimeout(input.retryTimeout, label, 1000) : 0;
  }
  if (type === "blocks_group" || type === "block_package") {
    step.name = optionalString(input.name, 120) || (type === "block_package" ? "Package" : "Nhóm");
    step.collapsed = input.collapsed === true;
    const rawBlocks = Array.isArray(input.blocks) ? input.blocks.slice(0, 40) : [];
    step.blocks = rawBlocks.map((child, childIndex) => {
      if (!child || typeof child !== "object") throw new Error(`${label}: bước con ${childIndex + 1} không hợp lệ`);
      if (GROUP_FORBIDDEN.has(child.type)) throw new Error(`${label}: không thể chứa ${child.type} trong nhóm`);
      const nested = validateStep(child, childIndex);
      delete nested.position;
      return nested;
    });
  }
  if (type === "chatgpt") {
    step.apiKey = nonEmpty(input.apiKey, `${label}: apiKey`);
    step.model = optionalString(input.model, 120) || "gpt-4o-mini";
    step.system = optionalString(input.system, 20_000);
    step.prompt = optionalString(input.prompt || input.message, 100_000);
    step.baseUrl = optionalString(input.baseUrl, 500);
    step.temperature = Number.isFinite(Number(input.temperature)) ? Number(input.temperature) : 0.2;
    step.timeout = validateTimeout(input.timeout, label, 55_000);
  }
  if (type === "mcp_client") {
    step.endpoint = nonEmpty(input.endpoint || input.url, `${label}: endpoint`);
    step.tool = nonEmpty(input.tool || input.toolName, `${label}: tool`);
    step.arguments = optionalString(typeof input.arguments === "object" ? JSON.stringify(input.arguments) : (input.arguments || input.args || "{}"), 100_000) || "{}";
    step.token = optionalString(input.token, 2000);
    step.timeout = validateTimeout(input.timeout, label, 55_000);
  }
  if (type === "google_sheets" || type === "google_sheets_drive") {
    step.accessToken = nonEmpty(input.accessToken || input.token, `${label}: accessToken`);
    step.spreadsheetId = nonEmpty(input.spreadsheetId, `${label}: spreadsheetId`);
    step.range = optionalString(input.range, 200) || "Sheet1!A1:Z";
    step.sheetAction = ["get", "update"].includes(String(input.sheetAction || input.type || "get"))
      ? String(input.sheetAction || (input.type === "update" ? "update" : "get"))
      : "get";
    step.values = optionalString(typeof input.values === "object" ? JSON.stringify(input.values) : (input.values || input.customData || ""), 2_000_000);
    step.uploadToDrive = input.uploadToDrive === true;
    step.path = optionalString(input.path, 2000);
  }
  if (type === "google_drive") {
    step.accessToken = nonEmpty(input.accessToken || input.token, `${label}: accessToken`);
    const driveAction = String(input.driveAction || input.type || "list").toLowerCase();
    if (!["list", "download", "upload"].includes(driveAction)) throw new Error(`${label}: driveAction không hợp lệ`);
    step.driveAction = driveAction;
    step.fileId = optionalString(input.fileId, 200);
    step.path = optionalString(input.path, 2000);
    step.query = optionalString(input.query, 500);
    step.fileName = optionalString(input.fileName, 200);
    if (driveAction === "download" && !step.fileId) throw new Error(`${label}: fileId bắt buộc khi download`);
    if (driveAction === "upload" && !step.path) throw new Error(`${label}: path bắt buộc khi upload`);
  }
  if (type === "emulate") step.deviceModel = optionalString(input.deviceModel || input.model, 80) || "iPhone 11";
  if (type === "network_toggle") step.offline = input.offline === true;
  if (type === "resource_block") {
    step.enabled = input.enabled !== false;
    const rawTypes = Array.isArray(input.resourceTypes)
      ? input.resourceTypes
      : String(input.resourceTypes || "image,media,font").split(/[,;\s]+/);
    step.resourceTypes = rawTypes.map((s) => String(s || "").trim().toLowerCase()).filter(Boolean).slice(0, 20);
    const rawPatterns = Array.isArray(input.urlPatterns)
      ? input.urlPatterns.join("\n")
      : optionalString(input.urlPatterns, 10_000);
    step.urlPatterns = rawPatterns;
  }
  if (type === "network_sniffer") {
    const mode = String(input.mode || "start").toLowerCase();
    if (!["start", "read", "clear", "stop"].includes(mode)) throw new Error(`${label}: mode network_sniffer phải là start/read/clear/stop`);
    step.mode = mode;
    step.urlPattern = optionalString(input.urlPattern, 1000);
    step.method = optionalString(input.method, 20).toUpperCase();
    const rawTypes = Array.isArray(input.resourceTypes)
      ? input.resourceTypes.join(",")
      : optionalString(input.resourceTypes, 200);
    step.resourceTypes = rawTypes || "xhr,fetch";
    step.parseJson = input.parseJson !== false;
    step.clear = input.clear === true;
  }
  if (type === "wait_response") {
    step.urlPattern = optionalString(input.urlPattern, 1000);
    step.method = optionalString(input.method, 20).toUpperCase();
    const sc = input.statusCode === undefined || input.statusCode === "" ? 0 : Number(input.statusCode);
    if (!Number.isInteger(sc) || sc < 0 || sc > 599) throw new Error(`${label}: statusCode không hợp lệ`);
    step.statusCode = sc;
    step.timeout = validateTimeout(input.timeout, label, 15_000);
    step.parseJson = input.parseJson !== false;
  }
  if (type === "throw_error") {
    step.message = optionalString(input.message, 2000) || "Lỗi do người dùng phát ra";
  }
  if (type === "tab_loaded") {
    const waitNav = String(input.waitForNavigation || "load");
    if (!["load", "domcontentloaded", "networkidle"].includes(waitNav)) throw new Error(`${label}: waitForNavigation không hợp lệ`);
    step.waitForNavigation = waitNav;
    step.timeout = validateTimeout(input.timeout, label, 30_000);
  }
  if (type === "window_state") {
    const st = String(input.windowState || input.state || "maximized");
    if (!["maximized", "minimized", "normal", "fullscreen"].includes(st)) throw new Error(`${label}: windowState không hợp lệ`);
    step.windowState = st;
  }
  if (type === "create_element") {
    step.html = nonEmpty(input.html, `${label}: html`);
    step.css = optionalString(input.css, 50_000);
    step.insertAt = ["before", "after", "append", "prepend", "replace"].includes(String(input.insertAt || "after")) ? String(input.insertAt || "after") : "after";
  }
  if (type === "browser_request") {
    step.url = nonEmpty(input.url, `${label}: URL`);
    step.method = String(input.method || "GET").toUpperCase();
    if (!["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"].includes(step.method)) throw new Error(`${label}: method không hợp lệ`);
    step.headers = optionalString(input.headers, 20_000) || "{}";
    step.body = optionalString(input.body, 2_000_000);
    step.timeout = validateTimeout(input.timeout, label, 10_000);
  }
  if (type === "save_assets") {
    step.url = optionalString(input.url, 2000);
    step.path = optionalString(input.path, 2000) || "assets/download.bin";
    if (!step.url && !(input.selector || "").trim()) throw new Error(`${label}: cần url hoặc selector`);
  }
  if (type === "execute_workflow") {
    step.workflowId = nonEmpty(input.workflowId || input.flowId, `${label}: workflowId`);
    step.isolateVariables = input.isolateVariables === true;
    const rawIn = typeof input.inputMapping === "object" && input.inputMapping !== null
      ? JSON.stringify(input.inputMapping)
      : optionalString(input.inputMapping, 100_000);
    const rawOut = typeof input.outputMapping === "object" && input.outputMapping !== null
      ? JSON.stringify(input.outputMapping)
      : optionalString(input.outputMapping, 100_000);
    if (rawIn.trim()) {
      let parsedIn;
      try { parsedIn = JSON.parse(rawIn); } catch { throw new Error(`${label}: inputMapping phải là JSON object hợp lệ`); }
      if (!parsedIn || typeof parsedIn !== "object" || Array.isArray(parsedIn)) throw new Error(`${label}: inputMapping phải là JSON object`);
    }
    if (rawOut.trim()) {
      let parsedOut;
      try { parsedOut = JSON.parse(rawOut); } catch { throw new Error(`${label}: outputMapping phải là JSON object hợp lệ`); }
      if (!parsedOut || typeof parsedOut !== "object" || Array.isArray(parsedOut)) throw new Error(`${label}: outputMapping phải là JSON object`);
    }
    step.inputMapping = rawIn;
    step.outputMapping = rawOut;
  }
  if (type === "trigger") step.triggerData = optionalString(typeof input.triggerData === "object" ? JSON.stringify(input.triggerData) : (input.triggerData || ""), 100_000);
  if (type === "workflow_state") {
    const action = String(input.stateAction || input.type || "stop-current");
    if (!["stop-current", "stop-all", "list"].includes(action)) throw new Error(`${label}: stateAction không hợp lệ`);
    step.stateAction = action;
  }
  if (type === "wait_connections") {
    const ms = input.milliseconds === undefined || input.milliseconds === "" ? 0 : Number(input.milliseconds);
    if (!Number.isInteger(ms) || ms < 0 || ms > 120_000) throw new Error(`${label}: milliseconds không hợp lệ`);
    step.milliseconds = ms;
  }
  if (type === "while_loop") step.loopId = nonEmpty(input.loopId || input.id, `${label}: Loop ID`).slice(0, 40);
  if (["while_loop", "loop_data", "loop_elements"].includes(type)) {
    const fallback = type === "while_loop" ? 100 : 0;
    const max = input.maxIterations === undefined || input.maxIterations === "" ? fallback : Number(input.maxIterations);
    if (!Number.isInteger(max) || max < 0 || max > 10_000) throw new Error(`${label}: maxIterations phải từ 0 đến 10000`);
    step.maxIterations = max;
  }
  if (type === "repeat_task") {
    const repeatFor = input.repeatFor === undefined || input.repeatFor === "" ? 1 : Number(input.repeatFor);
    if (!Number.isInteger(repeatFor) || repeatFor < 1 || repeatFor > 10_000) throw new Error(`${label}: repeatFor phải từ 1 đến 10000`);
    step.repeatFor = repeatFor;
    step.loopId = nonEmpty(input.loopId || input.id, `${label}: Loop ID`).slice(0, 40);
  }
  if (type === "loop_data") {
    step.source = nonEmpty(input.source, `${label}: nguồn dữ liệu`);
    step.itemVariable = optionalString(input.itemVariable, 120) || "item";
    step.loopId = nonEmpty(input.loopId || input.id, `${label}: Loop ID`).slice(0, 40);
    step.reverseLoop = input.reverseLoop === true;
  }
  if (type === "loop_elements") {
    step.itemVariable = optionalString(input.itemVariable, 120) || "item";
    step.loopId = nonEmpty(input.loopId || input.id, `${label}: Loop ID`).slice(0, 40);
    step.reverseLoop = input.reverseLoop === true;
    const loadMore = String(input.loadMoreAction || "none");
    if (!["none", "scroll", "scroll-up", "click-element", "click-link"].includes(loadMore)) throw new Error(`${label}: loadMoreAction không hợp lệ`);
    step.loadMoreAction = loadMore;
    step.actionElSelector = optionalString(input.actionElSelector, 2000);
    step.actionElMaxWaitTime = Number.isFinite(Number(input.actionElMaxWaitTime)) ? Number(input.actionElMaxWaitTime) : 5;
    step.actionPageMaxWaitTime = Number.isFinite(Number(input.actionPageMaxWaitTime)) ? Number(input.actionPageMaxWaitTime) : 10;
    if ((loadMore === "click-element" || loadMore === "click-link") && !step.actionElSelector) {
      throw new Error(`${label}: actionElSelector bắt buộc với ${loadMore}`);
    }
  }
  if (type === "loop_breakpoint") {
    step.loopId = nonEmpty(input.loopId, `${label}: Loop ID`).slice(0, 40);
    step.clearLoop = input.clearLoop === true;
  }
  if (type === "file_action") {
    const action = String(input.action || "list").toLowerCase();
    if (!["list", "copy", "move", "delete", "mkdir", "append"].includes(action)) throw new Error(`${label}: action file không hợp lệ`);
    step.action = action;
    step.path = nonEmpty(input.path || input.filePath, `${label}: path`);
    step.destPath = optionalString(input.destPath || input.destination, 2000);
    step.content = optionalString(input.content ?? input.inputData, 2_000_000);
    if ((action === "copy" || action === "move") && !step.destPath) throw new Error(`${label}: destPath bắt buộc với ${action}`);
  }
  if (type === "zip") {
    const action = String(input.action || "zip").toLowerCase() === "unzip" ? "unzip" : "zip";
    step.action = action;
    step.sourcePath = optionalString(input.sourcePath || input.path, 2000);
    step.outputZip = optionalString(input.outputZip, 2000);
    step.zipFilePath = optionalString(input.zipFilePath || (action === "unzip" ? input.path : ""), 2000);
    step.destDir = optionalString(input.destDir, 2000);
    if (action === "zip" && !step.sourcePath) throw new Error(`${label}: sourcePath bắt buộc`);
    if (action === "unzip" && !step.zipFilePath) throw new Error(`${label}: zipFilePath bắt buộc`);
  }
  if (type === "export_data") {
    step.source = nonEmpty(input.source, `${label}: nguồn`);
    step.format = String(input.format || "json").toLowerCase() === "csv" ? "csv" : "json";
    step.path = nonEmpty(input.path, `${label}: path xuất`);
  }
  if (type === "data_mapping") {
    step.source = nonEmpty(input.source || input.varSourceName, `${label}: nguồn`);
    step.mapping = optionalString(input.mapping || (Array.isArray(input.sources) ? JSON.stringify(input.sources) : ""), 100_000);
    if (!step.mapping.trim()) throw new Error(`${label}: mapping không được trống`);
  }
  if (type === "command") {
    step.command = nonEmpty(input.command, `${label}: lệnh`);
    step.regex = optionalString(input.regex, 500);
    step.throwOnError = input.throwOnError !== false;
    const timeout = input.timeout === undefined || input.timeout === "" ? 30_000 : Number(input.timeout);
    if (!Number.isInteger(timeout) || timeout < 100 || timeout > 120_000) throw new Error(`${label}: timeout phải từ 100 đến 120000 ms`);
    step.timeout = timeout;
  }
  if (type === "send_telegram") {
    step.botToken = nonEmpty(input.botToken, `${label}: botToken`);
    step.chatId = nonEmpty(input.chatId, `${label}: chatId`);
    step.text = optionalString(input.text, 10_000);
    step.parseMode = ["HTML", "Markdown", "MarkdownV2", ""].includes(String(input.parseMode || "HTML")) ? String(input.parseMode || "HTML") : "HTML";
  }
  if (type === "tab_url") {
    step.tabMode = ["active-tab", "all"].includes(String(input.tabMode || input.type || "active-tab")) ? String(input.tabMode || input.type || "active-tab") : "active-tab";
  }
  if (VARIABLE_TYPES.has(type)) {
    const defaults = {
      text: "", attribute: "attr", cookies: "cookies", evaluate: "result", js_code: "",
      http_request: "response", clipboard_read: "clip", get_file_path: "absPath",
      read_file: "file", excel_read: "rows", generate_2fa: "otp", random: "random",
      split_data: "parts", sort_data: "sorted", file_action: "files", zip: "zipPath",
      export_data: "exportPath", data_mapping: "mapped", command: "cmdOut", tab_url: "tabUrl",
      send_telegram: "telegram", chatgpt: "aiText", mcp_client: "mcpResult",
      google_sheets: "sheetValues", google_drive: "driveFiles", google_sheets_drive: "sheetValues",
      browser_request: "browserResponse", save_assets: "assetPath", upload: "uploaded",
      network_sniffer: "networkEntries", wait_response: "apiResponse", execute_workflow: ""
    };
    applyVariableMeta(step, input, {
      defaultName: defaults[type] || "result",
      defaultAssign: !["text", "js_code", "send_telegram", "chatgpt", "execute_workflow"].includes(type)
        || Boolean(input.variable || input.variableName || input.assignVariable)
    });
  }
  return step;
}

function normalizeHandle(type, handle) {
  const outs = STEP_TYPES[type]?.outs || ["out"];
  let value = handle === undefined || handle === null || handle === "" ? outs[0] : String(handle);
  if (REENTRANT_LOOP_TYPES.has(type)) {
    if (value === "body") value = "out";
    if (value === "done") {
      throw new Error(`Node ${type} không còn cổng done. Nối thân vòng tới «Kết thúc vòng lặp» (cùng Loop ID).`);
    }
  }
  if (value === "error" && allowsErrorPort(type)) {
    return "error";
  }
  if (!outs.includes(value)) throw new Error(`Cổng ra "${value}" không hợp lệ cho node ${type}`);
  return value;
}

function validateFlow(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Flow không hợp lệ");
  const name = nonEmpty(input.name, "Tên flow");
  if (name.length > 120) throw new Error("Tên flow tối đa 120 ký tự");
  if (!Array.isArray(input.steps) || input.steps.length > 200) throw new Error("Flow cần danh sách tối đa 200 bước");
  const steps = input.steps.map(validateStep);
  if (new Set(steps.map((s) => s.id)).size !== steps.length) throw new Error("ID bước bị trùng");
  const stepIds = new Set(steps.map((step) => step.id));
  const byId = new Map(steps.map((step) => [step.id, step]));

  let connections;
  if (input.connections === undefined) {
    const ids = ["start", ...steps.map((step) => step.id), "end"];
    connections = ids.slice(0, -1).map((from, index) => ({ from, to: ids[index + 1], handle: "out" }));
  } else {
    if (!Array.isArray(input.connections) || input.connections.length > 400) throw new Error("Flow cần danh sách tối đa 400 liên kết");
    const validSources = new Set(["start", ...stepIds]);
    const validTargets = new Set([...stepIds, "end"]);
    connections = input.connections.map((connection, index) => {
      const from = connection?.from;
      const to = connection?.to;
      if (typeof from !== "string" || typeof to !== "string" || !validSources.has(from) || !validTargets.has(to) || from === to) {
        throw new Error(`Liên kết ${index + 1} không hợp lệ`);
      }
      const fromType = from === "start" ? "navigate" : byId.get(from)?.type;
      const handle = from === "start"
        ? (connection.handle === undefined || connection.handle === "" ? "out" : String(connection.handle))
        : normalizeHandle(fromType, connection.handle);
      if (from === "start" && handle !== "out") throw new Error("Cổng Bắt đầu chỉ có một đầu ra");
      return { from, to, handle };
    });
    if (new Set(connections.map((c) => `${c.from}:${c.handle}>${c.to}`)).size !== connections.length) {
      throw new Error("Liên kết bị trùng");
    }
    if (new Set(connections.map((c) => `${c.from}:${c.handle}`)).size !== connections.length) {
      throw new Error("Mỗi cổng ra chỉ được nối một lần");
    }
    const adj = new Map();
    for (const connection of connections) {
      if (!adj.has(connection.from)) adj.set(connection.from, []);
      adj.get(connection.from).push(connection.to);
    }
    const hasCycle = (start) => {
      const stack = [{ node: start, path: new Set([start]) }];
      while (stack.length) {
        const { node, path } = stack.pop();
        for (const next of adj.get(node) || []) {
          if (next === "end") continue;
          if (path.has(next)) return true;
          const nextPath = new Set(path);
          nextPath.add(next);
          stack.push({ node: next, path: nextPath });
        }
      }
      return false;
    };
    if (hasCycle("start")) {
      throw new Error("Flow không được có liên kết vòng. Vòng lặp dùng «Kết thúc vòng lặp» + Loop ID.");
    }
    for (const step of steps) {
      if (!REENTRANT_LOOP_TYPES.has(step.type)) continue;
      if (!steps.some((s) => s.type === "loop_breakpoint" && s.loopId === step.loopId)) {
        throw new Error(`Thiếu «Kết thúc vòng lặp» với Loop ID "${step.loopId}" cho node ${STEP_TYPES[step.type]?.label || step.type}`);
      }
    }
  }

  const variables = input.variables && typeof input.variables === "object" && !Array.isArray(input.variables)
    ? Object.fromEntries(Object.entries(input.variables).slice(0, 100).map(([key, value]) => [String(key).slice(0, 80), value === null || value === undefined ? "" : value]))
    : {};

  const lastPosition = steps.at(-1)?.position;
  const terminalPositions = input.terminalPositions === undefined ? {
    start: { x: 35, y: 100 },
    end: { x: Math.min(50000, (lastPosition?.x ?? 530) + 370), y: lastPosition?.y ?? 100 }
  } : {
    start: validatePosition(input.terminalPositions?.start, "Bắt đầu"),
    end: validatePosition(input.terminalPositions?.end, "Kết thúc")
  };

  return {
    id: typeof input.id === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(input.id) ? input.id : randomUUID(),
    name,
    description: typeof input.description === "string" ? input.description.slice(0, 500) : "",
    socialLabels: normalizeSocialLabels(input.socialLabels !== undefined ? input.socialLabels : input.labels),
    steps,
    connections,
    variables,
    terminalPositions,
    createdAt: typeof input.createdAt === "string" && input.createdAt.trim() ? input.createdAt.trim().slice(0, 40) : null,
    updatedAt: typeof input.updatedAt === "string" && input.updatedAt.trim() ? input.updatedAt.trim().slice(0, 40) : null
  };
}

const FLOW_EXPORT_FORMAT = "autoflow-flow";
const ACCEPTED_FORMATS = new Set(["autoflow-flow", "foxlogin-flow"]);
const FLOW_EXPORT_VERSION = 1;

function exportFlowPackage(flow) {
  const validated = validateFlow(flow);
  const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = validated;
  return {
    format: FLOW_EXPORT_FORMAT,
    version: FLOW_EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    flow: rest
  };
}

function unwrapFlowImport(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("File import không hợp lệ");
  }
  if (input.format || input.flow) {
    if (input.format && !ACCEPTED_FORMATS.has(input.format)) {
      throw new Error(`Định dạng không hỗ trợ: ${input.format}`);
    }
    if (input.version != null && Number(input.version) > FLOW_EXPORT_VERSION) {
      throw new Error(`Phiên bản export quá mới (${input.version})`);
    }
    if (!input.flow || typeof input.flow !== "object" || Array.isArray(input.flow)) {
      throw new Error("Thiếu trường flow trong file export");
    }
    return input.flow;
  }
  return input;
}

function parseFlowImport(input, options = {}) {
  const raw = unwrapFlowImport(input);
  const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = raw;
  if (typeof options.name === "string" && options.name.trim()) {
    rest.name = options.name.trim();
  }
  const validated = validateFlow(rest);
  const { id: _minted, createdAt, updatedAt, ...body } = validated;
  return body;
}

function uniqueFlowName(existingNames, baseName) {
  const base = String(baseName || "Flow nhập").trim().slice(0, 100) || "Flow nhập";
  const names = new Set(existingNames || []);
  if (!names.has(base)) return base;
  for (let i = 2; i < 1000; i += 1) {
    const candidate = `${base} (${i})`.slice(0, 120);
    if (!names.has(candidate)) return candidate;
  }
  return `${base} ${randomUUID().slice(0, 8)}`.slice(0, 120);
}

module.exports = {
  STEP_TYPES, BRANCH_TYPES, LOOP_TYPES, REENTRANT_LOOP_TYPES, MULTI_OUT_TYPES, GROUP_FORBIDDEN,
  ERROR_PORT_FORBIDDEN, allowsErrorPort,
  FLOW_EXPORT_FORMAT, FLOW_EXPORT_VERSION,
  validateFlow, validateStep, exportFlowPackage, parseFlowImport, uniqueFlowName
};
