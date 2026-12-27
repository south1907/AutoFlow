"use strict";

const COMMON = ["description", "disableBlock", "breakpoint"];
const SELECTOR = ["findBy", "selector", "waitForSelector", "waitSelectorTimeout"];
const VAR_OUT = ["assignVariable", "variableName"];
const AFTER = ["delay", "stepRetryCount", "stepRetryDelayMs", "continueOnError", "enableErrorBranch", "errorVariable"];
const specs = {
  navigate: { label: "Mở URL", icon: "↗", category: "Trình duyệt", fields: [...COMMON, "url", "waitForNavigation", "waitTabLoaded", "active", ...AFTER], outs: ["out"] },
  new_tab: { label: "Mở tab mới", icon: "▣", category: "Trình duyệt", fields: [...COMMON, "url", "waitForNavigation", ...AFTER], outs: ["out"] },
  select_tab: { label: "Chọn tab", icon: "☰", category: "Trình duyệt", fields: [...COMMON, "index", ...AFTER], outs: ["out"] },
  close_tab: { label: "Đóng tab", icon: "✕", category: "Trình duyệt", fields: [...COMMON, "index", ...AFTER], outs: ["out"] },
  back: { label: "Quay lại", icon: "←", category: "Trình duyệt", fields: [...COMMON, ...AFTER], outs: ["out"] },
  forward: { label: "Tiến tới", icon: "→", category: "Trình duyệt", fields: [...COMMON, ...AFTER], outs: ["out"] },
  reload: { label: "Tải lại trang", icon: "↻", category: "Trình duyệt", fields: [...COMMON, ...AFTER], outs: ["out"] },
  stop_browser: { label: "Đóng trình duyệt", icon: "■", category: "Trình duyệt", fields: [...COMMON], outs: ["out"] },
  switch_frame: { label: "Chuyển frame", icon: "⧉", category: "Trình duyệt", fields: [...COMMON, "findBy", "selector", ...AFTER], outs: ["out"] },
  handle_dialog: { label: "Xử lý dialog", icon: "◇", category: "Trình duyệt", fields: [...COMMON, "accept", "prompt_text", "timeout", ...AFTER], outs: ["out"] },
  zoom: { label: "Zoom trang", icon: "⊕", category: "Trình duyệt", fields: [...COMMON, "factor", ...AFTER], outs: ["out"] },
  cookies: { label: "Cookie runtime", icon: "◎", category: "Trình duyệt", fields: [...COMMON, "mode", "useJson", "cookiesJson", "cookieName", "cookieValue", "cookieUrl", "cookieDomain", "cookiePath", "httpOnly", "secure", "sameSite", ...VAR_OUT, ...AFTER], outs: ["out"] },
  click: { label: "Nhấp phần tử", icon: "◎", category: "Tương tác", fields: [...COMMON, ...SELECTOR, "selectOption", "clickDelay", "humanClick", ...AFTER], outs: ["out"] },
  click_at: { label: "Nhấp tọa độ", icon: "⌖", category: "Tương tác", fields: [...COMMON, "x", "y", "humanClick", ...AFTER], outs: ["out"] },
  hover: { label: "Hover phần tử", icon: "⌒", category: "Tương tác", fields: [...COMMON, ...SELECTOR, "humanHover", ...AFTER], outs: ["out"] },
  scroll: { label: "Cuộn trang", icon: "↕", category: "Tương tác", fields: [...COMMON, "findBy", "selector", "delta_x", "delta_y", "x", "y", "humanScroll", ...AFTER], outs: ["out"] },
  mouse_move: { label: "Di chuyển chuột", icon: "⌖", category: "Tương tác", fields: [...COMMON, "x", "y", "steps", "bezier", ...AFTER], outs: ["out"] },
  type: { label: "Nhập văn bản", icon: "⌨", category: "Tương tác", fields: [...COMMON, ...SELECTOR, "text", "clearValue", "submit", "typingDelay", "humanType", "humanTypos", ...AFTER], outs: ["out"] },
  keyboard: { label: "Gõ vào focus", icon: "⌥", category: "Tương tác", fields: [...COMMON, "text", "typingDelay", "humanType", "humanTypos", ...AFTER], outs: ["out"] },
  press: { label: "Nhấn phím", icon: "⏎", category: "Tương tác", fields: [...COMMON, "key", ...AFTER], outs: ["out"] },
  wait: { label: "Chờ phần tử", icon: "⏱", category: "Tương tác", fields: [...COMMON, ...SELECTOR, ...AFTER], outs: ["out"] },
  evaluate: { label: "Chạy JS (Trang)", icon: "{ }", category: "Tương tác", fields: [...COMMON, "expression", ...VAR_OUT, ...AFTER], outs: ["out"] },
  js_code: { label: "Chạy JS (Node)", icon: "JS", category: "Dữ liệu", fields: [...COMMON, "code", ...VAR_OUT, ...AFTER], outs: ["out"] },
  upload: { label: "Upload file", icon: "⬆", category: "Tương tác", fields: [...COMMON, ...SELECTOR, "path", ...VAR_OUT, ...AFTER], outs: ["out"] },
  text: { label: "Lấy văn bản", icon: "¶", category: "Dữ liệu", fields: [...COMMON, ...SELECTOR, "regex", "prefixText", "suffixText", "useTextContent", "multiple", "saveData", "dataColumn", "storageTable", ...VAR_OUT, ...AFTER], outs: ["out"] },
  attribute: { label: "Lấy attribute", icon: "@", category: "Dữ liệu", fields: [...COMMON, ...SELECTOR, "name", "multiple", "saveData", "dataColumn", "storageTable", ...VAR_OUT, ...AFTER], outs: ["out"] },
  screenshot: { label: "Chụp màn hình", icon: "⌂", category: "Dữ liệu", fields: [...COMMON, ...AFTER], outs: ["out"] },
  set_variable: { label: "Gán biến", icon: "𝑥", category: "Dữ liệu", fields: [...COMMON, "variableName", "value", ...AFTER], outs: ["out"] },
  increase_variable: { label: "Tăng biến", icon: "+", category: "Dữ liệu", fields: [...COMMON, "variableName", "amount", ...AFTER], outs: ["out"] },
  slice_variable: { label: "Cắt chuỗi biến", icon: "✂", category: "Dữ liệu", fields: [...COMMON, "variableName", "start", "end", "output", ...AFTER], outs: ["out"] },
  regex_variable: { label: "Regex biến", icon: ".*", category: "Dữ liệu", fields: [...COMMON, "variableName", "pattern", "output", "flags", ...AFTER], outs: ["out"] },
  random: { label: "Random", icon: "?", category: "Dữ liệu", fields: [...COMMON, "min", "max", "length", "charset", ...VAR_OUT, ...AFTER], outs: ["out"] },
  generate_2fa: { label: "Mã 2FA", icon: "#", category: "Dữ liệu", fields: [...COMMON, "secret", ...VAR_OUT, ...AFTER], outs: ["out"] },
  clipboard_read: { label: "Đọc clipboard", icon: "▾", category: "Dữ liệu", fields: [...COMMON, ...VAR_OUT, ...AFTER], outs: ["out"] },
  clipboard_write: { label: "Ghi clipboard", icon: "▴", category: "Dữ liệu", fields: [...COMMON, "text", ...AFTER], outs: ["out"] },
  http_request: { label: "HTTP request", icon: "⇄", category: "Dữ liệu", fields: [...COMMON, "method", "url", "body", ...VAR_OUT, ...AFTER], outs: ["out"] },
  split_data: { label: "Tách dữ liệu", icon: "⟂", category: "Dữ liệu", fields: [...COMMON, "source", "separator", ...VAR_OUT, ...AFTER], outs: ["out"] },
  sort_data: { label: "Sắp xếp dữ liệu", icon: "⇅", category: "Dữ liệu", fields: [...COMMON, "source", "key", "order", ...VAR_OUT, ...AFTER], outs: ["out"] },
  insert_data: { label: "Thêm phần tử", icon: "＋", category: "Dữ liệu", fields: [...COMMON, "source", "value", "index", ...AFTER], outs: ["out"] },
  delete_data: { label: "Xóa phần tử", icon: "−", category: "Dữ liệu", fields: [...COMMON, "source", "index", ...AFTER], outs: ["out"] },
  read_file: { label: "Đọc file", icon: "▤", category: "File", fields: [...COMMON, "path", ...VAR_OUT, ...AFTER], outs: ["out"] },
  write_file: { label: "Ghi file", icon: "▥", category: "File", fields: [...COMMON, "path", "content", ...AFTER], outs: ["out"] },
  get_file_path: { label: "Đường dẫn file", icon: "▦", category: "File", fields: [...COMMON, "path", ...VAR_OUT, ...AFTER], outs: ["out"] },
  excel_read: { label: "Đọc Excel", icon: "▣", category: "File", fields: [...COMMON, "path", "sheet", ...VAR_OUT, ...AFTER], outs: ["out"] },
  excel_write: { label: "Ghi Excel", icon: "▣", category: "File", fields: [...COMMON, "path", "sheet", "source", ...AFTER], outs: ["out"] },
  file_action: { label: "Thao tác file", icon: "▤", category: "File", fields: [...COMMON, "action", "path", "destPath", "content", ...VAR_OUT, ...AFTER], outs: ["out"] },
  zip: { label: "Zip / Unzip", icon: "▣", category: "File", fields: [...COMMON, "action", "sourcePath", "outputZip", "zipFilePath", "destDir", ...VAR_OUT, ...AFTER], outs: ["out"] },
  export_data: { label: "Xuất dữ liệu", icon: "⇪", category: "Dữ liệu", fields: [...COMMON, "source", "format", "path", ...VAR_OUT, ...AFTER], outs: ["out"] },
  data_mapping: { label: "Map dữ liệu", icon: "⇄", category: "Dữ liệu", fields: [...COMMON, "source", "mapping", ...VAR_OUT, ...AFTER], outs: ["out"] },
  send_telegram: { label: "Gửi Telegram", icon: "✈", category: "Dữ liệu", fields: [...COMMON, "botToken", "chatId", "text", "parseMode", ...VAR_OUT, ...AFTER], outs: ["out"] },
  tab_url: { label: "Lấy URL tab", icon: "🔗", category: "Trình duyệt", fields: [...COMMON, "tabMode", ...VAR_OUT, ...AFTER], outs: ["out"] },
  emulate: { label: "Emulate thiết bị", icon: "📱", category: "Trình duyệt", fields: [...COMMON, "deviceModel", ...AFTER], outs: ["out"] },
  network_toggle: { label: "Bật/tắt mạng", icon: "⏻", category: "Trình duyệt", fields: [...COMMON, "offline", ...AFTER], outs: ["out"] },
  resource_block: { label: "Chặn tài nguyên", icon: "⊘", category: "Trình duyệt", fields: [...COMMON, "enabled", "resourceTypes", "urlPatterns", ...AFTER], outs: ["out"] },
  network_sniffer: { label: "Bắt XHR / API", icon: "📡", category: "Dữ liệu", fields: [...COMMON, "mode", "urlPattern", "method", "resourceTypes", "parseJson", "clear", ...VAR_OUT, ...AFTER], outs: ["out"] },
  wait_response: { label: "Chờ API Response", icon: "⌛", category: "Tương tác", fields: [...COMMON, "urlPattern", "method", "statusCode", "timeout", "parseJson", ...VAR_OUT, ...AFTER], outs: ["out"] },
  tab_loaded: { label: "Chờ tab load", icon: "⏳", category: "Trình duyệt", fields: [...COMMON, "waitForNavigation", "timeout", ...AFTER], outs: ["out"] },
  window_state: { label: "Trạng thái cửa sổ", icon: "⬜", category: "Trình duyệt", fields: [...COMMON, "windowState", ...AFTER], outs: ["out"] },
  create_element: { label: "Tạo element", icon: "</>", category: "Tương tác", fields: [...COMMON, ...SELECTOR, "html", "css", "insertAt", ...AFTER], outs: ["out"] },
  browser_request: { label: "Browser request", icon: "⇄", category: "Tương tác", fields: [...COMMON, "method", "url", "headers", "body", "timeout", ...VAR_OUT, ...AFTER], outs: ["true", "false"] },
  browser_event: { label: "Chờ browser event", icon: "⚡", category: "Tương tác", fields: [...COMMON, ...SELECTOR, "timeout", ...AFTER], outs: ["out"] },
  save_assets: { label: "Lưu asset", icon: "⬇", category: "Tương tác", fields: [...COMMON, ...SELECTOR, "url", "path", ...VAR_OUT, ...AFTER], outs: ["out"] },
  chatgpt: { label: "ChatGPT", icon: "✦", category: "AI", fields: [...COMMON, "apiKey", "model", "baseUrl", "system", "prompt", "temperature", "timeout", ...VAR_OUT, ...AFTER], outs: ["out"] },
  mcp_client: { label: "MCP Client", icon: "⬡", category: "AI", fields: [...COMMON, "endpoint", "tool", "arguments", "token", "timeout", ...VAR_OUT, ...AFTER], outs: ["out"] },
  google_sheets: { label: "Google Sheets", icon: "▦", category: "Cloud", fields: [...COMMON, "accessToken", "spreadsheetId", "range", "sheetAction", "values", ...VAR_OUT, ...AFTER], outs: ["out"] },
  google_drive: { label: "Google Drive", icon: "☁", category: "Cloud", fields: [...COMMON, "accessToken", "driveAction", "fileId", "path", "query", "fileName", ...VAR_OUT, ...AFTER], outs: ["out"] },
  google_sheets_drive: { label: "Sheets + Drive", icon: "☁", category: "Cloud", fields: [...COMMON, "accessToken", "spreadsheetId", "range", "sheetAction", "values", ...VAR_OUT, ...AFTER], outs: ["out"] },
  command: { label: "Chạy lệnh", icon: ">_", category: "Chung", fields: [...COMMON, "command", "regex", "timeout", "throwOnError", ...VAR_OUT, ...AFTER], outs: ["out"] },
  log: { label: "Ghi log", icon: "≡", category: "Chung", fields: [...COMMON, "message", ...AFTER], outs: ["out"] },
  webhook: { label: "Webhook", icon: "☁", category: "Chung", fields: [...COMMON, "method", "url", "body", ...AFTER], outs: ["out"] },
  delay: { label: "Tạm dừng", icon: "…", category: "Chung", fields: [...COMMON, "milliseconds"], outs: ["out"] },
  blocks_group: { label: "Nhóm node", icon: "▣", category: "Chung", fields: [...COMMON, "name", "blocks", ...AFTER], outs: ["out"] },
  block_package: { label: "Block package", icon: "📦", category: "Chung", fields: [...COMMON, "name", "blocks", ...AFTER], outs: ["out"] },
  trigger: { label: "Trigger", icon: "▶", category: "Logic", fields: [...COMMON, "triggerData", ...AFTER], outs: ["out"] },
  end_flow: { label: "Kết thúc flow", icon: "■", category: "Logic", fields: [...COMMON], outs: ["out"] },
  throw_error: { label: "Phát lỗi (Throw)", icon: "!", category: "Logic", fields: [...COMMON, "message", ...AFTER], outs: ["out"] },
  execute_workflow: { label: "Chạy workflow khác", icon: "↗", category: "Logic", fields: [...COMMON, "workflowId", "isolateVariables", "inputMapping", "outputMapping", ...VAR_OUT, ...AFTER], outs: ["out"] },
  workflow_state: { label: "Workflow state", icon: "⚙", category: "Logic", fields: [...COMMON, "stateAction", ...AFTER], outs: ["out"] },
  wait_connections: { label: "Chờ kết nối", icon: "◷", category: "Logic", fields: [...COMMON, "milliseconds", ...AFTER], outs: ["out"] },
  conditions: { label: "Điều kiện", icon: "◇", category: "Logic", fields: [...COMMON, "rules", "retryConditions", "retryCount", "retryTimeout", ...AFTER], outs: ["true", "false"] },
  element_exists: { label: "Phần tử tồn tại", icon: "?", category: "Logic", fields: [...COMMON, ...SELECTOR, "tryCount", "waitBetweenRetries", "throwError", ...AFTER], outs: ["true", "false"] },
  while_loop: { label: "Vòng while", icon: "⟳", category: "Logic", fields: [...COMMON, "rules", "loopId", "maxIterations", ...AFTER], outs: ["out"] },
  repeat_task: { label: "Lặp N lần", icon: "↻", category: "Logic", fields: [...COMMON, "repeatFor", "loopId", ...AFTER], outs: ["out"] },
  loop_data: { label: "Lặp dữ liệu", icon: "▦", category: "Logic", fields: [...COMMON, "source", "itemVariable", "loopId", "maxIterations", "reverseLoop", ...AFTER], outs: ["out"] },
  loop_elements: {
    label: "Lặp phần tử", icon: "☰", category: "Logic",
    fields: [
      ...COMMON, ...SELECTOR, "loopId", "itemVariable", "maxIterations", "reverseLoop",
      "loadMoreAction", "actionElSelector", "actionElMaxWaitTime", "actionPageMaxWaitTime", ...AFTER
    ],
    outs: ["out"]
  },
  loop_breakpoint: {
    label: "Kết thúc vòng lặp", icon: "▮", category: "Logic",
    fields: [...COMMON, "loopId", "clearLoop"], outs: ["out"]
  }
};

const FIELD_META = {
  description: { label: "Mô tả", type: "text", section: "Chung", wide: true },
  disableBlock: { label: "Tắt block", type: "runFlag", section: "Chạy", flag: "disable" },
  breakpoint: { label: "Debug", type: "runFlag", section: "Chạy", flag: "debug" },
  delay: { label: "Delay sau bước (ms)", type: "number", section: "Chạy" },
  findBy: { label: "Tìm bằng", type: "select", section: "Selector", options: [
    { value: "cssSelector", label: "CSS Selector" }, { value: "xpath", label: "XPath" }, { value: "text", label: "Text" }
  ] },
  selector: { label: "Selector", type: "text", section: "Selector", wide: true, placeholder: "button.submit · //button · Login" },
  waitForSelector: { label: "Chờ selector xuất hiện", type: "checkbox", section: "Selector" },
  waitSelectorTimeout: { label: "Timeout chờ selector (ms)", type: "number", section: "Selector" },
  assignVariable: { label: "Gán vào biến", type: "checkbox", section: "Biến" },
  variableName: { label: "Tên biến", type: "text", section: "Biến", placeholder: "result" },
  variable: { label: "Tên biến", type: "text", section: "Biến" },
  url: { label: "URL", type: "text", section: "Cấu hình", wide: true, placeholder: "https://example.com" },
  waitForNavigation: { label: "Chờ navigation", type: "select", section: "Cấu hình", options: [
    { value: "load", label: "load" }, { value: "domcontentloaded", label: "domcontentloaded" },
    { value: "networkidle", label: "networkidle" }, { value: "commit", label: "commit" }
  ] },
  waitTabLoaded: { label: "Chờ tab load xong", type: "checkbox", section: "Cấu hình" },
  active: { label: "Tab active", type: "checkbox", section: "Cấu hình" },
  text: { label: "Văn bản", type: "textarea", section: "Cấu hình", wide: true },
  key: { label: "Phím", type: "text", section: "Cấu hình", placeholder: "Enter" },
  timeout: { label: "Timeout (ms)", type: "number", section: "Cấu hình" },
  milliseconds: { label: "Thời gian (ms)", type: "number", section: "Cấu hình" },
  index: { label: "Chỉ số", type: "number", section: "Cấu hình" },
  submit: { label: "Nhấn Enter sau khi gõ", type: "checkbox", section: "Cấu hình" },
  clear: { label: "Xóa nội dung cũ", type: "checkbox", section: "Cấu hình" },
  clearValue: { label: "Xóa nội dung cũ (clear)", type: "checkbox", section: "Cấu hình" },
  typingDelay: { label: "Typing delay (ms/ký tự)", type: "number", section: "Cấu hình" },
  selectOption: { label: "Kiểu click", type: "select", section: "Cấu hình", options: [
    { value: "leftClick", label: "Click trái" }, { value: "rightClick", label: "Click phải" }, { value: "doubleClick", label: "Double click" }
  ] },
  clickDelay: { label: "Click delay (ms)", type: "number", section: "Cấu hình" },
  humanClick: { label: "Human click", type: "checkbox", section: "Cấu hình" },
  multiple: { label: "Lấy nhiều phần tử", type: "checkbox", section: "Dữ liệu" },
  saveData: { label: "Lưu vào Storage", type: "checkbox", section: "Dữ liệu" },
  dataColumn: { label: "Cột Storage", type: "text", section: "Dữ liệu", placeholder: "value" },
  storageTable: { label: "Bảng Storage", type: "text", section: "Dữ liệu", placeholder: "Scraped" },
  rules: { label: "Điều kiện", type: "rules", section: "Điều kiện" },
  blocks: { label: "Bước trong nhóm", type: "blocks", section: "Nhóm" },
  accept: { label: "Chấp nhận dialog", type: "checkbox", section: "Cấu hình" },
  prompt_text: { label: "Prompt text", type: "text", section: "Cấu hình" },
  x: { label: "X", type: "number", section: "Cấu hình" },
  y: { label: "Y", type: "number", section: "Cấu hình" },
  steps: { label: "Steps", type: "number", section: "Cấu hình" },
  delta_x: { label: "Delta X", type: "number", section: "Cấu hình" },
  delta_y: { label: "Delta Y", type: "number", section: "Cấu hình" },
  expression: { label: "Biểu thức / JS (Trang)", type: "textarea", section: "Cấu hình", wide: true },
  code: { label: "Code JS (Node · RefData / SetVariable)", type: "textarea", section: "Cấu hình", wide: true, placeholder: "const v = RefData('variables', 'x'); SetVariable('out', v);" },
  value: { label: "Giá trị", type: "textarea", section: "Cấu hình", wide: true },
  method: { label: "Method", type: "select", section: "Cấu hình", options: ["GET", "POST", "PUT", "PATCH", "DELETE"].map(v => ({ value: v, label: v })) },
  body: { label: "Body", type: "textarea", section: "Cấu hình", wide: true },
  message: { label: "Nội dung log", type: "textarea", section: "Cấu hình", wide: true },
  maxIterations: { label: "Max iterations (0 = không giới hạn)", type: "number", section: "Cấu hình" },
  source: { label: "Nguồn", type: "text", section: "Cấu hình", wide: true, placeholder: "storage.Users" },
  itemVariable: { label: "Biến phần tử", type: "text", section: "Cấu hình", placeholder: "item" },
  loopId: { label: "Loop ID", type: "text", section: "Cấu hình", placeholder: "trùng giữa Lặp phần tử và Kết thúc vòng lặp" },
  clearLoop: { label: "Thoát vòng lặp ngay (không lặp tiếp)", type: "checkbox", section: "Cấu hình" },
  reverseLoop: { label: "Đảo ngược thứ tự", type: "checkbox", section: "Cấu hình" },
  loadMoreAction: {
    label: "Load more", type: "select", section: "Cấu hình",
    options: [
      { value: "none", label: "Không" },
      { value: "scroll", label: "Scroll xuống" },
      { value: "scroll-up", label: "Scroll lên" },
      { value: "click-element", label: "Click phần tử" },
      { value: "click-link", label: "Click link" }
    ]
  },
  actionElSelector: { label: "Selector load more", type: "text", section: "Cấu hình", wide: true, placeholder: "button.load-more" },
  actionElMaxWaitTime: { label: "Chờ sau click (giây)", type: "number", section: "Cấu hình" },
  actionPageMaxWaitTime: { label: "Chờ trang sau click-link (giây)", type: "number", section: "Cấu hình" },
  name: { label: "Tên", type: "text", section: "Cấu hình", placeholder: "href" },
  factor: { label: "Zoom", type: "number", section: "Cấu hình" },
  mode: { label: "Mode", type: "select", section: "Cookie", options: [{ value: "get", label: "Get" }, { value: "set", label: "Set" }] },
  useJson: { label: "Dùng JSON", type: "checkbox", section: "Cookie" },
  cookiesJson: { label: "Cookies JSON", type: "textarea", section: "Cookie", wide: true },
  cookieName: { label: "Tên cookie", type: "text", section: "Cookie" },
  cookieValue: { label: "Giá trị cookie", type: "text", section: "Cookie" },
  cookieUrl: { label: "URL cookie", type: "text", section: "Cookie" },
  cookieDomain: { label: "Domain", type: "text", section: "Cookie" },
  cookiePath: { label: "Path cookie", type: "text", section: "Cookie" },
  httpOnly: { label: "httpOnly", type: "checkbox", section: "Cookie" },
  secure: { label: "secure", type: "checkbox", section: "Cookie" },
  sameSite: { label: "sameSite", type: "select", section: "Cookie", options: [
    { value: "", label: "(mặc định)" }, { value: "Lax", label: "Lax" }, { value: "Strict", label: "Strict" }, { value: "None", label: "None" }
  ] },
  amount: { label: "Số cộng", type: "number", section: "Cấu hình" },
  start: { label: "Start", type: "number", section: "Cấu hình" },
  end: { label: "End", type: "number", section: "Cấu hình" },
  output: { label: "Biến output", type: "text", section: "Biến" },
  pattern: { label: "Pattern", type: "text", section: "Cấu hình" },
  flags: { label: "Flags", type: "text", section: "Cấu hình" },
  min: { label: "Min", type: "number", section: "Cấu hình" },
  max: { label: "Max", type: "number", section: "Cấu hình" },
  length: { label: "Độ dài chuỗi", type: "number", section: "Cấu hình" },
  charset: { label: "Charset", type: "text", section: "Cấu hình" },
  secret: { label: "Secret 2FA", type: "text", section: "Cấu hình", wide: true },
  path: { label: "Đường dẫn (data/files)", type: "text", section: "Cấu hình", wide: true, browse: true },
  pattern: { label: "Lọc tên file (substring)", type: "text", section: "Cấu hình", placeholder: ".mp4" },
  destPath: { label: "Đích (copy/move)", type: "text", section: "Cấu hình", wide: true, browse: true },
  sourcePath: { label: "Nguồn zip", type: "text", section: "Cấu hình", wide: true, browse: true },
  outputZip: { label: "File zip xuất", type: "text", section: "Cấu hình", wide: true, placeholder: "out.zip", browse: true },
  zipFilePath: { label: "File zip nguồn", type: "text", section: "Cấu hình", wide: true, browse: true },
  destDir: { label: "Thư mục giải nén", type: "text", section: "Cấu hình", wide: true, browse: "dir" },
  content: { label: "Nội dung", type: "textarea", section: "Cấu hình", wide: true },
  sheet: { label: "Sheet", type: "text", section: "Cấu hình" },
  separator: { label: "Separator", type: "text", section: "Cấu hình" },
  order: { label: "Order", type: "select", section: "Cấu hình", options: [{ value: "asc", label: "asc" }, { value: "desc", label: "desc" }] },
  key: { label: "Key sort", type: "text", section: "Cấu hình" },
  regex: { label: "Regex lọc text", type: "text", section: "Cấu hình" },
  prefixText: { label: "Prefix", type: "text", section: "Cấu hình" },
  suffixText: { label: "Suffix", type: "text", section: "Cấu hình" },
  useTextContent: { label: "Dùng textContent", type: "checkbox", section: "Cấu hình" },
  tryCount: { label: "Số lần thử", type: "number", section: "Cấu hình" },
  waitBetweenRetries: { label: "Chờ giữa lần thử (ms)", type: "number", section: "Cấu hình" },
  throwError: { label: "Ném lỗi nếu không thấy", type: "checkbox", section: "Cấu hình" },
  retryConditions: { label: "Retry điều kiện", type: "checkbox", section: "Cấu hình" },
  retryCount: { label: "Retry count", type: "number", section: "Cấu hình" },
  retryTimeout: { label: "Retry timeout (ms)", type: "number", section: "Cấu hình" },
  action: { label: "Action", type: "select", section: "Cấu hình", options: [
    { value: "list", label: "List" }, { value: "copy", label: "Copy" }, { value: "move", label: "Move" },
    { value: "delete", label: "Delete" }, { value: "mkdir", label: "Mkdir" }, { value: "append", label: "Append" },
    { value: "zip", label: "Zip" }, { value: "unzip", label: "Unzip" }
  ] },
  format: { label: "Định dạng", type: "select", section: "Cấu hình", options: [
    { value: "json", label: "JSON" }, { value: "csv", label: "CSV" }
  ] },
  mapping: { label: "Mapping (from=>to mỗi dòng)", type: "textarea", section: "Cấu hình", wide: true, placeholder: "name=>fullName\nid=>userId" },
  botToken: { label: "Bot token", type: "text", section: "Cấu hình", wide: true },
  chatId: { label: "Chat ID", type: "text", section: "Cấu hình" },
  parseMode: { label: "Parse mode", type: "select", section: "Cấu hình", options: [
    { value: "HTML", label: "HTML" }, { value: "Markdown", label: "Markdown" }, { value: "MarkdownV2", label: "MarkdownV2" }, { value: "", label: "(none)" }
  ] },
  tabMode: { label: "Tab", type: "select", section: "Cấu hình", options: [
    { value: "active-tab", label: "Tab đang active" }, { value: "all", label: "Tất cả tabs" }
  ] },
  command: { label: "Lệnh shell", type: "textarea", section: "Cấu hình", wide: true, placeholder: "ls -la" },
  throwOnError: { label: "Ném lỗi nếu exit ≠ 0", type: "checkbox", section: "Cấu hình" },
  repeatFor: { label: "Số lần lặp", type: "number", section: "Cấu hình" },
  deviceModel: { label: "Thiết bị emulate", type: "select", section: "Cấu hình", options: [
    { value: "iPhone 11", label: "iPhone 11" }, { value: "iPhone 12", label: "iPhone 12" },
    { value: "iPhone 14", label: "iPhone 14" }, { value: "Pixel 5", label: "Pixel 5" },
    { value: "iPad", label: "iPad" }, { value: "Desktop 1280", label: "Desktop 1280" },
    { value: "Desktop 1920", label: "Desktop 1920" }
  ] },
  model: { label: "Model LLM", type: "text", section: "Cấu hình", placeholder: "gpt-4o-mini" },
  offline: { label: "Offline (cắt mạng)", type: "checkbox", section: "Cấu hình" },
  windowState: { label: "Trạng thái cửa sổ", type: "select", section: "Cấu hình", options: [
    { value: "maximized", label: "Maximized" }, { value: "normal", label: "Normal" },
    { value: "minimized", label: "Minimized" }, { value: "fullscreen", label: "Fullscreen" }
  ] },
  html: { label: "HTML", type: "textarea", section: "Cấu hình", wide: true },
  css: { label: "CSS", type: "textarea", section: "Cấu hình", wide: true },
  insertAt: { label: "Chèn tại", type: "select", section: "Cấu hình", options: [
    { value: "after", label: "After" }, { value: "before", label: "Before" },
    { value: "append", label: "Append" }, { value: "prepend", label: "Prepend" },
    { value: "replace", label: "Replace" }
  ] },
  headers: { label: "Headers JSON", type: "textarea", section: "Cấu hình", wide: true },
  apiKey: { label: "API key", type: "text", section: "Cấu hình", wide: true },
  baseUrl: { label: "Base URL API", type: "text", section: "Cấu hình", wide: true, placeholder: "https://api.openai.com/v1" },
  system: { label: "System prompt", type: "textarea", section: "Cấu hình", wide: true },
  prompt: { label: "Prompt", type: "textarea", section: "Cấu hình", wide: true },
  temperature: { label: "Temperature", type: "number", section: "Cấu hình" },
  endpoint: { label: "MCP endpoint", type: "text", section: "Cấu hình", wide: true },
  tool: { label: "Tool name", type: "text", section: "Cấu hình" },
  arguments: { label: "Arguments JSON", type: "textarea", section: "Cấu hình", wide: true },
  token: { label: "Bearer token", type: "text", section: "Cấu hình", wide: true },
  accessToken: { label: "OAuth access token", type: "text", section: "Cấu hình", wide: true },
  spreadsheetId: { label: "Spreadsheet ID", type: "text", section: "Cấu hình", wide: true },
  range: { label: "Range", type: "text", section: "Cấu hình", placeholder: "Sheet1!A1:Z" },
  sheetAction: { label: "Sheets action", type: "select", section: "Cấu hình", options: [
    { value: "get", label: "Get" }, { value: "update", label: "Update" }
  ] },
  values: { label: "Values JSON", type: "textarea", section: "Cấu hình", wide: true },
  driveAction: { label: "Drive action", type: "select", section: "Cấu hình", options: [
    { value: "list", label: "List" }, { value: "download", label: "Download" }, { value: "upload", label: "Upload" }
  ] },
  fileId: { label: "File ID", type: "text", section: "Cấu hình" },
  query: { label: "Drive query", type: "text", section: "Cấu hình", wide: true },
  fileName: { label: "Tên file upload", type: "text", section: "Cấu hình" },
  workflowId: { label: "Workflow con", type: "select", section: "Cấu hình", wide: true, options: [] },
  isolateVariables: { label: "Cô lập biến (chỉ truyền inputMapping)", type: "checkbox", section: "Cấu hình" },
  inputMapping: { label: "Input Mapping (JSON)", type: "textarea", section: "Cấu hình", wide: true, placeholder: '{"url":"{{variables.targetUrl}}"}' },
  outputMapping: { label: "Output Mapping (JSON)", type: "textarea", section: "Cấu hình", wide: true, placeholder: '{"childResult":"parentVar"}' },
  humanHover: { label: "Di chuột Bézier tự nhiên", type: "checkbox", section: "Cấu hình" },
  humanScroll: { label: "Cuộn quán tính tự nhiên", type: "checkbox", section: "Cấu hình" },
  bezier: { label: "Di chuyển đường cong Bézier", type: "checkbox", section: "Cấu hình" },
  humanType: { label: "Gõ phím tốc độ người thật", type: "checkbox", section: "Cấu hình" },
  humanTypos: { label: "Mô phỏng gõ nhầm + Backspace (~3%)", type: "checkbox", section: "Cấu hình" },
  enabled: { label: "Bật chặn tài nguyên", type: "checkbox", section: "Cấu hình" },
  resourceTypes: { label: "Loại tài nguyên", type: "text", section: "Cấu hình", wide: true, placeholder: "image, media, font, stylesheet" },
  urlPatterns: { label: "URL patterns (mỗi dòng 1 mẫu)", type: "textarea", section: "Cấu hình", wide: true, placeholder: "*google-analytics*\n*doubleclick*" },
  urlPattern: { label: "URL Pattern (chuỗi, * hoặc /regex/)", type: "text", section: "Cấu hình", wide: true, placeholder: "/api/v1/products" },
  statusCode: { label: "HTTP Status (0 = bất kỳ)", type: "number", section: "Cấu hình", placeholder: "200" },
  parseJson: { label: "Tự parse JSON response", type: "checkbox", section: "Cấu hình" },
  clear: { label: "Xóa buffer khi bắt đầu/đọc", type: "checkbox", section: "Cấu hình" },
  triggerData: { label: "Trigger payload JSON", type: "textarea", section: "Cấu hình", wide: true },
  stateAction: { label: "State action", type: "select", section: "Cấu hình", options: [
    { value: "stop-current", label: "Stop current" }, { value: "stop-all", label: "Stop all" }, { value: "list", label: "List runs" }
  ] },
  stepRetryCount: { label: "Thử lại khi lỗi (số lần)", type: "number", section: "Chạy", placeholder: "0" },
  stepRetryDelayMs: { label: "Nghỉ giữa các lần thử (ms)", type: "number", section: "Chạy", placeholder: "1000" },
  continueOnError: { label: "Bỏ qua lỗi và chạy tiếp", type: "checkbox", section: "Chạy" },
  enableErrorBranch: { label: "Bật nhánh bắt lỗi (cổng error đỏ)", type: "checkbox", section: "Chạy" },
  errorVariable: { label: "Biến lưu lỗi (ngoài $lastError)", type: "text", section: "Chạy", placeholder: "lastErr" }
};

const RULE_OP_OPTIONS = [
  { value: "==", label: "Bằng" },
  { value: "!=", label: "Khác" },
  { value: "eq_i", label: "Bằng (không phân biệt hoa thường)" },
  { value: "contains", label: "Chứa" },
  { value: "contains_i", label: "Chứa (không phân biệt hoa thường)" },
  { value: "not_contains", label: "Không chứa" },
  { value: "not_contains_i", label: "Không chứa (không phân biệt hoa thường)" },
  { value: "starts_with", label: "Bắt đầu bằng" },
  { value: "ends_with", label: "Kết thúc bằng" },
  { value: "empty", label: "Trống" },
  { value: "not_empty", label: "Không trống" },
  { value: "truthy", label: "Đúng / có giá trị" },
  { value: "falsy", label: "Sai / rỗng" },
  { value: "regex", label: "Khớp RegEx" },
  { value: "<", label: "Nhỏ hơn" },
  { value: "<=", label: "Nhỏ hơn hoặc bằng" },
  { value: ">", label: "Lớn hơn" },
  { value: ">=", label: "Lớn hơn hoặc bằng" }
];
const UNARY_RULE_OPS = new Set(["empty", "not_empty", "truthy", "falsy"]);
const RULE_OP_LABEL = Object.fromEntries(RULE_OP_OPTIONS.map(opt => [opt.value, opt.label]));

function rulesToExpr(rules, match = "all") {
  if (!Array.isArray(rules) || !rules.length) return "";
  const mode = String(match || "all").toLowerCase();
  const atoms = rules.map(rule => {
    const left = String(rule.left ?? "").trim() || '""';
    const right = String(rule.right ?? "").trim();
    const op = String(rule.op || "==");
    if (op === "empty") return `(${left} == "")`;
    if (op === "not_empty") return `(${left} != "")`;
    if (op === "truthy") return left;
    if (op === "falsy") return `!(${left})`;
    if (op === "contains" || op === "contains_i") return `${left} contains ${right}`;
    if (op === "not_contains" || op === "not_contains_i") return `!(${left} contains ${right})`;
    if (op === "starts_with" || op === "ends_with" || op === "eq_i" || op === "regex") return `${left} == ${right}`;
    return `${left} ${op} ${right}`;
  });
  if (mode === "any") return atoms.join(" || ");
  if (mode === "all") return atoms.join(" && ");
  return rules.map((rule, index) => {
    const atom = atoms[index];
    if (index === 0) return atom;
    return `${String(rule.join || "and").toLowerCase() === "or" ? "||" : "&&"} ${atom}`;
  }).join(" ");
}

function rulesSummary(rules, match = "all") {
  if (!Array.isArray(rules) || !rules.length) return "";
  const joinLabel = String(match || "all").toLowerCase() === "any" ? "HOẶC" : "VÀ";
  return rules.map((rule, index) => {
    const left = String(rule.left || "?").trim() || "?";
    const op = RULE_OP_LABEL[rule.op] || rule.op || "Bằng";
    const right = UNARY_RULE_OPS.has(rule.op) ? "" : ` ${String(rule.right ?? "").trim() || "…"}`;
    const prefix = index === 0 ? "" : ` ${joinLabel} `;
    return `${prefix}${left} ${op}${right}`;
  }).join("");
}

function fieldVisible(step, name) {
  if (name === "waitSelectorTimeout") return step.waitForSelector === true;
  if (name === "variableName") return step.assignVariable !== false;
  if (name === "retryCount" || name === "retryTimeout") return step.retryConditions === true;
  if (name === "dataColumn" || name === "storageTable") return step.saveData === true;
  if (name === "useJson") return step.mode === "set";
  if (name === "cookiesJson") return step.mode === "set" && step.useJson === true;
  if (["cookieName", "cookieValue", "cookieUrl", "cookieDomain", "cookiePath", "httpOnly", "secure", "sameSite"].includes(name)) {
    return step.mode === "set" && step.useJson !== true;
  }
  if (step.type === "file_action") {
    if (name === "destPath") return ["copy", "move"].includes(step.action);
    if (name === "content") return step.action === "append";
  }
  if (step.type === "zip") {
    if (name === "sourcePath" || name === "outputZip") return step.action !== "unzip";
    if (name === "zipFilePath" || name === "destDir") return step.action === "unzip";
  }
  if (step.type === "google_drive") {
    if (name === "fileId") return step.driveAction === "download";
    if (name === "path") return step.driveAction !== "list";
    if (name === "query") return step.driveAction === "list";
    if (name === "fileName") return step.driveAction === "upload";
  }
  if (step.type === "google_sheets" || step.type === "google_sheets_drive") {
    if (name === "values") return step.sheetAction === "update";
  }
  if (name === "expression" && (step.type === "conditions" || step.type === "while_loop")) return false;
  return true;
}

const labels = Object.fromEntries(Object.entries(FIELD_META).map(([k, v]) => [k, v.label]));
const placeholders = Object.fromEntries(Object.entries(FIELD_META).filter(([, v]) => v.placeholder).map(([k, v]) => [k, v.placeholder]));

const stepBase = { description: "", disableBlock: false, breakpoint: false, delay: 0 };
const stepSel = { findBy: "cssSelector", selector: "", waitForSelector: false, waitSelectorTimeout: 5000 };
const stepVar = { assignVariable: true, variableName: "result" };
const defaults = {
  navigate: { ...stepBase, url: "https://example.com", waitForNavigation: "load", waitTabLoaded: false, active: true },
  new_tab: { ...stepBase, url: "https://example.com", waitForNavigation: "load" },
  select_tab: { ...stepBase, index: 0 }, close_tab: { ...stepBase, index: 0 },
  back: { ...stepBase }, forward: { ...stepBase }, reload: { ...stepBase }, stop_browser: { description: "", disableBlock: false, delay: 0 },
  switch_frame: { ...stepBase, findBy: "cssSelector", selector: "" },
  handle_dialog: { ...stepBase, accept: true, prompt_text: "", timeout: 0 },
  zoom: { ...stepBase, factor: 1 },
  cookies: { ...stepBase, mode: "get", useJson: false, cookiesJson: "[]", cookieName: "", cookieValue: "", cookieUrl: "", cookieDomain: "", cookiePath: "/", httpOnly: false, secure: false, sameSite: "", ...stepVar, variableName: "cookies" },
  click: { ...stepBase, ...stepSel, selector: "button", selectOption: "leftClick", clickDelay: 0, humanClick: false },
  click_at: { ...stepBase, x: 100, y: 100 },
  hover: { ...stepBase, ...stepSel, selector: "button" },
  scroll: { ...stepBase, findBy: "cssSelector", selector: "", delta_x: 0, delta_y: 400, x: "", y: "" },
  mouse_move: { ...stepBase, x: 100, y: 100, steps: 1 },
  type: { ...stepBase, ...stepSel, selector: "input", text: "", clearValue: true, submit: false, typingDelay: 0 },
  keyboard: { ...stepBase, text: "" }, press: { ...stepBase, key: "Enter" },
  wait: { ...stepBase, ...stepSel, selector: "body", waitForSelector: true },
  evaluate: { ...stepBase, expression: "document.title", ...stepVar, variableName: "title" },
  js_code: { ...stepBase, code: "const v = RefData('variables', 'x');\nSetVariable('result', v);", assignVariable: false, variableName: "" },
  text: { ...stepBase, ...stepSel, selector: "body", regex: "", prefixText: "", suffixText: "", useTextContent: false, multiple: false, saveData: false, dataColumn: "value", storageTable: "Scraped", assignVariable: true, variableName: "text" },
  attribute: { ...stepBase, ...stepSel, selector: "a", name: "href", multiple: false, saveData: false, dataColumn: "value", storageTable: "Scraped", ...stepVar, variableName: "attr" },
  screenshot: { ...stepBase },
  set_variable: { ...stepBase, variableName: "x", value: "" },
  increase_variable: { ...stepBase, variableName: "i", amount: 1 },
  slice_variable: { ...stepBase, variableName: "text", start: 0, end: 10, output: "sliced" },
  regex_variable: { ...stepBase, variableName: "text", pattern: "(\\d+)", output: "num", flags: "" },
  random: { ...stepBase, min: 0, max: 100, length: 0, charset: "", ...stepVar, variableName: "random" },
  generate_2fa: { ...stepBase, secret: "", ...stepVar, variableName: "otp" },
  clipboard_read: { ...stepBase, ...stepVar, variableName: "clip" }, clipboard_write: { ...stepBase, text: "" },
  http_request: { ...stepBase, method: "GET", url: "https://httpbin.org/get", body: "", ...stepVar, variableName: "response" },
  split_data: { ...stepBase, source: "variables.csv", separator: ",", ...stepVar, variableName: "parts" },
  sort_data: { ...stepBase, source: "variables.list", key: "", order: "asc", ...stepVar, variableName: "sorted" },
  insert_data: { ...stepBase, source: "variables.list", value: "", index: -1 },
  delete_data: { ...stepBase, source: "variables.list", index: 0 },
  read_file: { ...stepBase, path: "notes.txt", ...stepVar, variableName: "file" },
  write_file: { ...stepBase, path: "notes.txt", content: "" },
  get_file_path: { ...stepBase, path: "notes.txt", ...stepVar, variableName: "absPath" },
  excel_read: { ...stepBase, path: "data.xlsx", sheet: "Sheet1", ...stepVar, variableName: "rows" },
  excel_write: { ...stepBase, path: "out.xlsx", sheet: "Sheet1", source: "variables.rows" },
  file_action: { ...stepBase, action: "list", path: "tests", destPath: "", content: "", ...stepVar, variableName: "files" },
  zip: { ...stepBase, action: "zip", sourcePath: "tests", outputZip: "out.zip", zipFilePath: "out.zip", destDir: "unzipped", ...stepVar, variableName: "zipPath" },
  export_data: { ...stepBase, source: "variables.rows", format: "json", path: "export.json", ...stepVar, variableName: "exportPath" },
  data_mapping: { ...stepBase, source: "variables.rows", mapping: "name=>title\nvalue=>amount", ...stepVar, variableName: "mapped" },
  send_telegram: { ...stepBase, botToken: "", chatId: "", text: "Hello from AutoFlow", parseMode: "HTML", assignVariable: false, variableName: "telegram" },
  tab_url: { ...stepBase, tabMode: "active-tab", ...stepVar, variableName: "tabUrl" },
  emulate: { ...stepBase, deviceModel: "iPhone 11" },
  network_toggle: { ...stepBase, offline: false },
  resource_block: { ...stepBase, enabled: true, resourceTypes: "image, media, font", urlPatterns: "" },
  network_sniffer: { ...stepBase, mode: "start", urlPattern: "", method: "", resourceTypes: "xhr,fetch", parseJson: true, clear: false, ...stepVar, variableName: "networkEntries" },
  wait_response: { ...stepBase, urlPattern: "/api/", method: "", statusCode: 0, timeout: 15000, parseJson: true, ...stepVar, variableName: "apiResponse" },
  tab_loaded: { ...stepBase, waitForNavigation: "load", timeout: 30000 },
  window_state: { ...stepBase, windowState: "maximized" },
  create_element: { ...stepBase, ...stepSel, selector: "body", html: "<div class='fox'>Hi</div>", css: "", insertAt: "append" },
  browser_request: { ...stepBase, method: "GET", url: "https://example.com", headers: "{}", body: "", timeout: 10000, ...stepVar, variableName: "browserResponse" },
  browser_event: { ...stepBase, ...stepSel, selector: "body", timeout: 5000 },
  save_assets: { ...stepBase, ...stepSel, selector: "img", url: "", path: "assets/file.bin", ...stepVar, variableName: "assetPath" },
  chatgpt: { ...stepBase, apiKey: "", model: "gpt-4o-mini", baseUrl: "https://api.openai.com/v1", system: "", prompt: "Hello", temperature: 0.2, timeout: 60000, assignVariable: true, variableName: "aiText" },
  mcp_client: { ...stepBase, endpoint: "http://127.0.0.1:3000/mcp", tool: "tools/list", arguments: "{}", token: "", timeout: 60000, ...stepVar, variableName: "mcpResult" },
  google_sheets: { ...stepBase, accessToken: "", spreadsheetId: "", range: "Sheet1!A1:Z", sheetAction: "get", values: "[]", ...stepVar, variableName: "sheetValues" },
  google_drive: { ...stepBase, accessToken: "", driveAction: "list", fileId: "", path: "drive/file.bin", query: "", fileName: "", ...stepVar, variableName: "driveFiles" },
  google_sheets_drive: { ...stepBase, accessToken: "", spreadsheetId: "", range: "Sheet1!A1:Z", sheetAction: "get", values: "[]", ...stepVar, variableName: "sheetValues" },
  command: { ...stepBase, command: "echo autoflow", regex: "", timeout: 30000, throwOnError: true, ...stepVar, variableName: "cmdOut" },
  log: { ...stepBase, message: "Log" }, webhook: { ...stepBase, method: "POST", url: "https://httpbin.org/post", body: "{}" },
  delay: { description: "", disableBlock: false, delay: 0, milliseconds: 1000 },
  blocks_group: { ...stepBase, name: "Nhóm", collapsed: false, blocks: [] },
  block_package: { ...stepBase, name: "Package", collapsed: false, blocks: [] },
  trigger: { ...stepBase, triggerData: "{\"source\":\"manual\"}" },
  end_flow: { ...stepBase },
  throw_error: { ...stepBase, message: "Có lỗi xảy ra" },
  execute_workflow: { ...stepBase, workflowId: "", isolateVariables: false, inputMapping: "{}", outputMapping: "{}", assignVariable: false, variableName: "subResult" },
  workflow_state: { ...stepBase, stateAction: "list" },
  wait_connections: { ...stepBase, milliseconds: 0 },
  conditions: {
    ...stepBase,
    match: "all",
    rules: [{ left: "{{variables.x}}", op: "==", right: "", join: "and" }],
    expression: "",
    retryConditions: false,
    retryCount: 0,
    retryTimeout: 1000,
    _showAdvancedExpr: false
  },
  element_exists: { ...stepBase, ...stepSel, selector: "body", waitSelectorTimeout: 3000, tryCount: 1, waitBetweenRetries: 0, throwError: false },
  while_loop: {
    ...stepBase,
    match: "all",
    rules: [{ left: "{{variables.i}}", op: "<", right: "3", join: "and" }],
    expression: "",
    loopId: "while1",
    maxIterations: 10,
    _showAdvancedExpr: false
  },
  repeat_task: { ...stepBase, repeatFor: 3, loopId: "repeat1" },
  loop_data: { ...stepBase, source: "storage.Sample", itemVariable: "item", loopId: "data1", maxIterations: 0, reverseLoop: false },
  loop_elements: {
    ...stepBase, ...stepSel, selector: "a", itemVariable: "item", loopId: "loop1", maxIterations: 0,
    reverseLoop: false, loadMoreAction: "none", actionElSelector: "", actionElMaxWaitTime: 5, actionPageMaxWaitTime: 10
  },
  loop_breakpoint: { description: "", disableBlock: false, delay: 0, loopId: "loop1", clearLoop: false }
};

const $ = id => document.getElementById(id);
const savedZoom = Number(localStorage.getItem("autoflow.canvasZoom"));
const NODE_WIDTH = 300;
const CANVAS_MIN_WIDTH = 16000;
const CANVAS_MIN_HEIGHT = 10000;
const MAX_NODE_COORDINATE = 50000;
const CANVAS_CENTER = { x: CANVAS_MIN_WIDTH / 2, y: CANVAS_MIN_HEIGHT / 2 };
const SVG_NS = "http://www.w3.org/2000/svg";
const state = {
  view: "profiles", flows: [], flow: null, dirty: false, profiles: [], proxies: [], schedules: [], tables: [], logs: [], extensions: [],
  run: null, batch: null, poll: null, pane: "run", selectedStepId: null, selectedChildId: null, drag: null, connectDrag: null,
  zoom: savedZoom >= .5 && savedZoom <= 1.5 ? savedZoom : 1, selectedProfiles: new Set(), activeTableId: null,
  debugResult: null, debugCtxTab: "variables", debugCtxEntry: null, logView: "user",
  scheduleHistoryId: null, activeLogId: null, logsDetailView: "user", logsDetailCtx: "entries",
  recordActive: false, recordedSteps: [], recordPoll: null,
  followRun: localStorage.getItem("autoflow.followRun") !== "0",
  lastFollowedStepId: null,
  runSelectedProfiles: new Set(
    (() => {
      try {
        const raw = JSON.parse(localStorage.getItem("autoflow.runProfiles") || "[]");
        return Array.isArray(raw) ? raw.map(String) : [];
      } catch { return []; }
    })()
  ),
  runProfilesCleared: false
};

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) },
    ...options,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });
  const type = response.headers.get("content-type") || "";
  const data = type.includes("application/json") ? await response.json() : await response.text();
  if (!response.ok) throw new Error(data?.error || data?.detail || response.statusText);
  return data;
}
function showToast(message, error = false) {
  const el = $("toast"); el.textContent = message; el.className = `toast visible${error ? " error" : ""}`;
  clearTimeout(showToast.timer); showToast.timer = setTimeout(() => el.classList.remove("visible"), 3200);
}
function make(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}
function clone(value) { return JSON.parse(JSON.stringify(value)); }

function safeDownloadName(name) {
  const base = String(name || "flow").trim().replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, "-").slice(0, 80);
  return `${base || "flow"}.autoflow.json`;
}

function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildFlowExportPackage(flow) {
  const copy = clone(flow || {});
  delete copy.id;
  delete copy.createdAt;
  delete copy.updatedAt;
  return {
    format: "autoflow-flow",
    version: 1,
    exportedAt: new Date().toISOString(),
    flow: copy
  };
}

async function exportFlowById(flowId, fallbackName) {
  const cached = state.flows.find(flow => flow.id === flowId);
  const flow = cached || await api(`/api/flows/${flowId}`);
  if (!flow) throw new Error("Không tìm thấy flow");
  const pack = buildFlowExportPackage(flow);
  downloadJson(safeDownloadName(pack.flow?.name || fallbackName || flow.name), pack);
  showToast("Đã xuất flow");
}

async function exportCurrentFlow() {
  if (!state.flow) return showToast("Chưa có flow", true);
  if (state.flow.id && !state.dirty) {
    return exportFlowById(state.flow.id, state.flow.name);
  }
  const pack = buildFlowExportPackage({
    ...state.flow,
    name: ($("flow-name")?.value || state.flow.name || "Flow").trim(),
    description: $("flow-description")?.value ?? state.flow.description ?? ""
  });
  try {
    syncFlowVariablesFromEditor();
    pack.flow.variables = state.flow.variables;
  } catch {
    /* keep pack variables as-is */
  }
  downloadJson(safeDownloadName(pack.flow.name), pack);
  showToast(state.dirty ? "Đã xuất bản nháp (chưa lưu)" : "Đã xuất flow");
}

async function importFlowFromFile(file) {
  if (!file) return;
  let payload;
  try {
    payload = JSON.parse(await file.text());
  } catch {
    throw new Error("File JSON không hợp lệ");
  }
  const saved = await api("/api/flows/import", { method: "POST", body: payload });
  showToast(`Đã nhập “${saved.name}”`);
  await loadFlowsList();
  navigate(`/workflows/${saved.id}`);
}

function freshFlow() {
  return {
    id: null,
    name: "Flow mới",
    description: "",
    socialLabels: [],
    steps: [],
    connections: [],
    variables: {},
    terminalPositions: {
      start: { x: CANVAS_CENTER.x - 420, y: CANVAS_CENTER.y - 25 },
      end: { x: CANVAS_CENTER.x + 220, y: CANVAS_CENTER.y - 25 }
    }
  };
}

function normalizeFlowLabels(list) {
  const allowed = new Set(SOCIAL_TYPES.map(t => t.id));
  const seen = new Set();
  const out = [];
  for (const item of Array.isArray(list) ? list : []) {
    const id = String(item || "").trim().toLowerCase();
    if (!allowed.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return SOCIAL_TYPES.map(t => t.id).filter(id => seen.has(id));
}

function socialStatusLabel(status) {
  if (status === "block") return "bị block";
  if (status === "created") return "đã tạo";
  return "chưa tạo";
}

/** Flow có nhãn social → profile phải có tài khoản tương ứng status=created. */
function collectFlowSocialMismatches(flow, profileNames) {
  const labels = normalizeFlowLabels(flow?.socialLabels || flow?.labels);
  if (!labels.length) return [];
  const names = [...new Set((Array.isArray(profileNames) ? profileNames : [profileNames]).map(n => String(n || "").trim()).filter(Boolean))];
  const byName = new Map((state.profiles || []).map(p => [p.name, p]));
  const issues = [];
  for (const name of names) {
    const profile = byName.get(name);
    if (profile && profile.socialEnabled === false) {
      issues.push(`Profile “${name}” chưa bật Social`);
      continue;
    }
    for (const typeId of labels) {
      const type = SOCIAL_TYPES.find(t => t.id === typeId);
      const status = profile ? socialStatusOf(profile, typeId) : "not_created";
      if (status === "created") continue;
      issues.push(`Profile “${name}” · ${type?.label || typeId} ${socialStatusLabel(status)}`);
    }
  }
  return issues;
}

function assertSelectedProfilesMatchFlow(flow, profileNames) {
  const issues = collectFlowSocialMismatches(flow, profileNames);
  if (!issues.length) return;
  throw new Error(`${issues.join("; ")} — cần tài khoản đã tạo (không block)`);
}

function renderFlowLabelChips(labels, { interactive = false, onToggle } = {}) {
  const wrap = make("div", interactive ? "flow-labels" : "flow-labels-cell");
  const selected = new Set(normalizeFlowLabels(labels));
  if (!interactive && !selected.size) {
    wrap.append(make("span", "muted", "—"));
    return wrap;
  }
  for (const type of SOCIAL_TYPES) {
    if (!interactive && !selected.has(type.id)) continue;
    if (interactive) {
      const chip = make("button", `flow-label-chip${selected.has(type.id) ? " active" : ""}`, type.label);
      chip.type = "button";
      chip.dataset.type = type.id;
      chip.title = type.label;
      chip.onclick = event => {
        event.preventDefault();
        event.stopPropagation();
        onToggle?.(type.id);
      };
      wrap.append(chip);
    } else {
      const chip = make("span", `flow-label-chip active`, type.label);
      chip.dataset.type = type.id;
      chip.title = type.label;
      wrap.append(chip);
    }
  }
  return wrap;
}

function renderFlowLabelsEditor() {
  const root = $("flow-labels");
  if (!root || !state.flow) return;
  if (!Array.isArray(state.flow.socialLabels)) state.flow.socialLabels = [];
  root.replaceChildren();
  const chips = renderFlowLabelChips(state.flow.socialLabels, {
    interactive: true,
    onToggle: id => {
      const set = new Set(normalizeFlowLabels(state.flow.socialLabels));
      if (set.has(id)) set.delete(id);
      else set.add(id);
      state.flow.socialLabels = normalizeFlowLabels([...set]);
      markDirty();
      renderFlowLabelsEditor();
    }
  });
  // chips already has class flow-labels; move children into root
  root.replaceChildren(...chips.childNodes);
}
function markDirty() { state.dirty = true; if ($("save-state")) $("save-state").textContent = "Chưa lưu"; }

const ROUTES = {
  profiles: { path: "/profiles", view: "profiles", title: "Profiles", nav: "profiles" },
  browser: { path: "/browser", view: "browser", title: "Browser Live", nav: "browser" },
  social: { path: "/social", view: "social", title: "Social", nav: "social" },
  proxies: { path: "/proxies", view: "proxies", title: "Proxies", nav: "proxies" },
  flows: { path: "/workflows", view: "flows", title: "Workflows", nav: "workflows" },
  editor: { path: "/workflows", view: "workflows", title: "Editor", nav: "workflows" },
  schedule: { path: "/schedule", view: "schedule", title: "Schedule", nav: "schedule" },
  storage: { path: "/storage", view: "storage", title: "Storage", nav: "storage" },
  dashboard: { path: "/dashboard", view: "dashboard", title: "Dashboard", nav: "dashboard" },
  crawler: { path: "/crawler", view: "crawler", title: "Crawler Studio", nav: "crawler" },
  logs: { path: "/logs", view: "logs", title: "Logs", nav: "logs" },
  extensions: { path: "/extensions", view: "extensions", title: "Extensions", nav: "extensions" },
  developer: { path: "/developer", view: "developer", title: "Developer", nav: "developer" },
  settings: { path: "/settings", view: "settings", title: "Settings", nav: "settings" }
};

function parseLocation() {
  const raw = location.pathname.replace(/\/+$/, "") || "/";
  if (raw === "/dashboard") return { name: "dashboard" };
  if (raw === "/" || raw === "/profiles") return { name: "profiles" };
  if (raw === "/browser") return { name: "browser" };
  if (raw === "/social") return { name: "social" };
  if (raw === "/proxies") return { name: "proxies" };
  if (raw === "/workflows") return { name: "flows" };
  if (raw === "/workflows/new") return { name: "editor", flowId: "new" };
  const edit = raw.match(/^\/workflows\/([a-zA-Z0-9_-]+)$/);
  if (edit) return { name: "editor", flowId: edit[1] };
  if (raw === "/crawler") return { name: "crawler" };
  if (raw === "/schedule") return { name: "schedule" };
  if (raw === "/storage") return { name: "storage" };
  if (raw === "/logs") return { name: "logs" };
  if (raw === "/extensions") return { name: "extensions" };
  if (raw === "/developer") return { name: "developer" };
  if (raw === "/settings") return { name: "settings" };
  return { name: "profiles" };
}

function navigate(path, { replace = false } = {}) {
  const url = path.startsWith("/") ? path : `/${path}`;
  if (replace) history.replaceState(null, "", url);
  else if (location.pathname !== url) history.pushState(null, "", url);
  return applyRoute();
}

async function applyRoute() {
  const route = parseLocation();
  const meta = ROUTES[route.name] || ROUTES.profiles;
  state.view = meta.view;
  state.route = route;

  document.querySelectorAll(".nav-item").forEach(link => {
    link.classList.toggle("active", link.dataset.route === meta.nav);
  });
  document.querySelectorAll(".view").forEach(section => {
    section.classList.toggle("active", section.id === `view-${meta.view}`);
  });
  document.querySelector(".app-shell")?.classList.toggle("workflows-focus", meta.view === "workflows");
  document.title = `${meta.title} · AutoFlow`;

  if (meta.view !== "workflows") {
    $("view-workflows")?.classList.remove("canvas-wide", "library-hidden", "detail-hidden");
    syncPanelToggleUi();
  }

  if (route.name === "dashboard") await refreshDashboard();
  if (route.name === "profiles") await refreshProfilesPage();
  if (route.name === "browser") await refreshBrowserLivePage();
  if (route.name === "social") await refreshSocialPage();
  if (route.name === "proxies") await refreshProxies();
  if (route.name === "flows") await loadFlowsList();
  if (route.name === "editor") {
    await openEditorRoute(route.flowId);
    await refreshProfiles();
  }
  if (route.name === "crawler") await refreshCrawlerPage();
  if (route.name === "schedule") await refreshSchedules();
  if (route.name === "storage") await refreshStorage();
  if (route.name === "logs") await refreshLogs();
  if (route.name === "extensions") await refreshExtensions();
  if (route.name === "developer") await refreshDeveloper();
  if (route.name === "settings") await loadSettings();
}

function setView(view) {
  const map = {
    dashboard: "/dashboard", profiles: "/profiles", browser: "/browser", social: "/social", proxies: "/proxies", workflows: "/workflows", flows: "/workflows",
    crawler: "/crawler", schedule: "/schedule", storage: "/storage", logs: "/logs", extensions: "/extensions",
    developer: "/developer", settings: "/settings"
  };
  return navigate(map[view] || "/profiles");
}

async function refreshConnection() {
  try {
    const health = await api("/api/health");
    $("connection-dot").className = `connection-dot ${health.connected ? "online" : "offline"}`;
    const runCnt = health.engine?.runningCount ?? 0;
    const total = health.engine?.profilesTotal ?? 0;
    if (health.engine?.hostOs) state.hostOs = health.engine.hostOs;
    $("connection-label").textContent = health.connected ? `Sẵn sàng (${runCnt}/${total})` : "Mất kết nối";
    if ($("connection-sub")) {
      $("connection-sub").textContent = "Local Chrome Engine";
      $("connection-sub").title = "";
    }
  } catch {
    $("connection-dot").className = "connection-dot offline";
    $("connection-label").textContent = "Mất kết nối";
  }
}

async function openFormDialog(title, fields, onSave) {
  $("form-dialog-title").textContent = title;
  const body = $("form-dialog-body"); body.replaceChildren();
  const values = {};
  for (const field of fields) {
    const label = make("label", "", field.label);
    if (field.type === "multiselect") {
      const box = make("div", "multi-check");
      const selected = new Set(Array.isArray(field.value) ? field.value : []);
      const options = field.options || [];
      if (!options.length) {
        box.append(make("div", "field-hint", field.emptyText || "Không có lựa chọn"));
      } else {
        for (const opt of options) {
          const row = make("label", "multi-check-item");
          const check = document.createElement("input");
          check.type = "checkbox";
          check.value = opt.value;
          check.checked = selected.has(opt.value) || (selected.size === 0 && opt.value === options[0]?.value);
          row.append(check, document.createTextNode(` ${opt.label}`));
          if (opt.hint) row.append(make("small", "muted", ` · ${opt.hint}`));
          box.append(row);
        }
      }
      label.append(box);
      body.append(label);
      values[field.name] = { type: "multiselect", root: box };
      continue;
    }
    let input;
    if (field.type === "textarea") { input = make("textarea", "input"); input.rows = field.rows || 4; }
    else if (field.type === "select") {
      input = make("select", "input");
      for (const opt of field.options || []) {
        const option = make("option", "", opt.label); option.value = opt.value; input.append(option);
      }
      if (field.value !== undefined) input.value = field.value;
    } else if (field.type === "checkbox") {
      label.className = "checkbox-row";
      input = document.createElement("input"); input.type = "checkbox"; input.checked = Boolean(field.value);
      input.name = field.name;
      label.replaceChildren(input, document.createTextNode(` ${field.label}`));
      body.append(label);
      values[field.name] = input;
      continue;
    } else {
      input = make("input", "input"); input.type = field.type || "text";
    }
    input.name = field.name;
    if (field.value !== undefined && field.type !== "checkbox" && field.type !== "select") input.value = field.value;
    if (field.type === "select" && field.value !== undefined) input.value = field.value;
    if (field.placeholder) input.placeholder = field.placeholder;
    if (field.hint) label.append(make("span", "field-hint", field.hint));
    label.append(input); body.append(label);
    values[field.name] = input;
  }
  const save = async () => {
    const payload = {};
    for (const [name, input] of Object.entries(values)) {
      if (input?.type === "multiselect") {
        payload[name] = [...input.root.querySelectorAll("input[type=checkbox]:checked")].map(el => el.value);
      } else {
        payload[name] = input.type === "checkbox" ? input.checked : input.value;
      }
    }
    await onSave(payload);
    $("form-dialog").close();
  };
  $("form-dialog-save").onclick = () => save().catch(error => showToast(error.message, true));
  $("form-dialog").showModal();
}

/* -------- Profiles -------- */
async function refreshProfilesPage() {
  try {
    const data = await api("/api/profiles");
    state.profiles = data.profiles || [];
    renderProfilesTable();
    syncProfileSelect();
  } catch (error) { showToast(error.message, true); }
}
function persistRunProfiles() {
  const names = [...state.runSelectedProfiles];
  localStorage.setItem("autoflow.runProfiles", JSON.stringify(names));
  if (names[0]) localStorage.setItem("autoflow.profile", names[0]);
}

function persistRunBatchOptions() {
  const concurrency = Number($("run-concurrency")?.value) || 2;
  const delaySec = Number($("run-batch-delay")?.value) || 0;
  const closeAfter = $("run-close-profile")?.checked === true;
  localStorage.setItem("autoflow.runConcurrency", String(Math.max(1, Math.min(20, concurrency))));
  localStorage.setItem("autoflow.runBatchDelaySec", String(Math.max(0, Math.min(3600, delaySec))));
  localStorage.setItem("autoflow.runCloseProfile", closeAfter ? "1" : "0");
}

function loadRunBatchOptions() {
  const concurrency = Number(localStorage.getItem("autoflow.runConcurrency"));
  const delaySec = Number(localStorage.getItem("autoflow.runBatchDelaySec"));
  if ($("run-concurrency") && Number.isFinite(concurrency) && concurrency >= 1) {
    $("run-concurrency").value = String(Math.min(20, concurrency));
  }
  if ($("run-batch-delay") && Number.isFinite(delaySec) && delaySec >= 0) {
    $("run-batch-delay").value = String(delaySec);
  }
  if ($("run-close-profile")) {
    // Default on; only explicit "0" turns it off.
    $("run-close-profile").checked = localStorage.getItem("autoflow.runCloseProfile") !== "0";
  }
}

function getSelectedRunProfiles() {
  return [...state.runSelectedProfiles].filter(name => state.profiles.some(p => p.name === name));
}

function updateRunProfilesCount() {
  const el = $("run-profiles-count");
  if (!el) return;
  const n = getSelectedRunProfiles().length;
  const total = state.profiles.length;
  el.textContent = total ? `${n}/${total}` : "0";
}

function selectAllRunProfiles() {
  state.runProfilesCleared = false;
  for (const profile of state.profiles) state.runSelectedProfiles.add(profile.name);
  persistRunProfiles();
  renderRunProfileList();
  renderRun();
}

function clearRunProfiles() {
  state.runSelectedProfiles.clear();
  state.runProfilesCleared = true;
  persistRunProfiles();
  renderRunProfileList();
  renderRun();
}

function toggleRunProfile(name, selected) {
  if (selected) {
    state.runSelectedProfiles.add(name);
    state.runProfilesCleared = false;
  } else {
    state.runSelectedProfiles.delete(name);
    // Allow empty selection (even with only 1 profile) — do not auto-reselect.
    state.runProfilesCleared = state.runSelectedProfiles.size === 0;
  }
  persistRunProfiles();
  renderRunProfileList();
  renderRun();
}

async function stopRunProfile(name, event) {
  event?.stopPropagation?.();
  event?.preventDefault?.();
  try {
    await api(`/api/profiles/${encodeURIComponent(name)}/stop`, { method: "POST" });
    showToast(`Đã đóng ${name}`);
    await refreshProfiles();
  } catch (error) {
    showToast(error.message, true);
  }
}

function renderRunProfileList() {
  const list = $("run-profile-list");
  if (!list) return;
  const known = new Set(state.profiles.map(p => p.name));
  for (const name of [...state.runSelectedProfiles]) {
    if (!known.has(name)) state.runSelectedProfiles.delete(name);
  }
  if (!state.runSelectedProfiles.size && !state.runProfilesCleared) {
    const remembered = localStorage.getItem("autoflow.profile");
    const fallback = state.profiles.find(p => p.name === remembered) || state.profiles.find(p => p.is_running) || state.profiles[0];
    if (fallback) state.runSelectedProfiles.add(fallback.name);
  }
  list.replaceChildren();
  if (!state.profiles.length) {
    list.append(make("div", "run-profile-empty", "Chưa có profile. Tạo ở trang Profiles."));
    updateRunProfilesCount();
    return;
  }
  for (const profile of state.profiles) {
    const selected = state.runSelectedProfiles.has(profile.name);
    const row = make("div", `run-profile-row${selected ? " selected" : ""}${profile.is_running ? " is-open" : ""}`);
    row.setAttribute("role", "option");
    row.setAttribute("aria-selected", selected ? "true" : "false");
    const check = document.createElement("input");
    check.type = "checkbox";
    check.checked = selected;
    check.tabIndex = -1;
    check.onchange = event => {
      event.stopPropagation();
      toggleRunProfile(profile.name, check.checked);
    };
    const nameEl = make("span", "run-profile-name", profile.name);
    nameEl.title = profile.name;
    const status = make(
      "span",
      `run-profile-status ${profile.is_running ? "open" : "closed"}`,
      profile.is_running ? "● Đang mở" : "Đã đóng"
    );
    const closeBtn = make("button", "run-profile-close", "■");
    closeBtn.type = "button";
    closeBtn.title = profile.is_running ? `Đóng ${profile.name}` : "Profile chưa mở";
    closeBtn.disabled = !profile.is_running;
    closeBtn.onclick = event => stopRunProfile(profile.name, event);
    row.onclick = event => {
      if (event.target === check || event.target === closeBtn) return;
      toggleRunProfile(profile.name, !selected);
    };
    row.append(check, nameEl, status, closeBtn);
    list.append(row);
  }
  persistRunProfiles();
  updateRunProfilesCount();
}

function syncProfileSelect() {
  renderRunProfileList();
}

const SOCIAL_TYPES = [
  { id: "gmail", label: "Gmail" },
  { id: "facebook", label: "Facebook" },
  { id: "tiktok", label: "TikTok" },
  { id: "instagram", label: "Instagram" },
  { id: "threads", label: "Threads" },
  { id: "pinterest", label: "Pinterest" }
];
const SOCIAL_STATUSES = [
  { id: "not_created", label: "Chưa tạo" },
  { id: "created", label: "Đã tạo" },
  { id: "block", label: "Block" }
];
const SOCIAL_STATUS_LABEL = Object.fromEntries(SOCIAL_STATUSES.map(s => [s.id, s.label]));
let socialEditor = { profile: null, active: "gmail", common: {}, accounts: {} };

function emptySocialCommon() {
  return { email: "", full_name: "", password: "", birthday: "", note: "" };
}

function emptySocialAccount(type) {
  return {
    type,
    status: "not_created",
    username: "",
    password: "",
    detail: "",
    note: ""
  };
}

function socialStatusOf(profile, typeId) {
  const accounts = profile.socialAccounts || {};
  return accounts[typeId]?.status || "not_created";
}

function commonOf(profile) {
  return { ...emptySocialCommon(), ...(profile.socialCommon || {}) };
}

function accountOf(profile, typeId) {
  const accounts = profile.socialAccounts || {};
  return accounts[typeId] || emptySocialAccount(typeId);
}

function appendSocialFields(grid, fields) {
  const field = (name, label, opts = {}) => {
    const lab = make("label", opts.wide ? "wide" : "", label);
    let input;
    if (opts.type === "select") {
      input = make("select", "input");
      for (const opt of opts.options || []) {
        const option = make("option", "", opt.label);
        option.value = opt.value;
        input.append(option);
      }
      input.value = opts.value ?? "";
    } else if (opts.type === "textarea") {
      input = make("textarea", "input");
      input.rows = opts.rows || 2;
      input.value = opts.value ?? "";
    } else {
      input = make("input", "input");
      input.type = opts.type || "text";
      input.value = opts.value ?? "";
      if (opts.placeholder) input.placeholder = opts.placeholder;
    }
    input.name = name;
    if (opts.prefix) input.dataset.prefix = opts.prefix;
    lab.append(input);
    grid.append(lab);
  };
  for (const item of fields) field(item.name, item.label, item);
}

function readFieldsFrom(root, names, prefix) {
  const out = {};
  for (const name of names) {
    const el = prefix
      ? root.querySelector(`[data-prefix="${prefix}"][name="${name}"]`)
      : root.querySelector(`[name="${name}"]`);
    if (el) out[name] = el.value;
  }
  return out;
}

function renderSocialCommonEditor() {
  const root = $("social-accounts-common");
  if (!root) return;
  root.replaceChildren();
  root.append(make("div", "social-common-title", "Thông tin chung (profile)"));
  const grid = make("div", "social-fields");
  const c = socialEditor.common || emptySocialCommon();
  appendSocialFields(grid, [
    { name: "email", label: "Email", value: c.email || "", placeholder: "user@gmail.com", prefix: "common" },
    { name: "full_name", label: "Họ tên", value: c.full_name || "", prefix: "common" },
    { name: "password", label: "Password chung", type: "password", value: c.password || "", prefix: "common" },
    { name: "birthday", label: "Ngày sinh", value: c.birthday || "", placeholder: "DD/MM/YYYY", prefix: "common" },
    { name: "note", label: "Ghi chú chung", type: "textarea", wide: true, value: c.note || "", prefix: "common" }
  ]);
  grid.append(make("p", "field-hint wide", "Flow: {{common.email}}, {{common.full_name}}, {{common.password}}, {{common.birthday}}"));
  root.append(grid);
}

function readSocialCommonFields() {
  const root = $("social-accounts-common");
  if (!root) return;
  socialEditor.common = {
    ...emptySocialCommon(),
    ...readFieldsFrom(root, ["email", "full_name", "password", "birthday", "note"], "common")
  };
}

function readSocialPanelFields() {
  const panel = $("social-accounts-panel");
  if (!panel || !socialEditor.active) return;
  const account = {
    ...emptySocialAccount(socialEditor.active),
    ...(socialEditor.accounts[socialEditor.active] || {}),
    ...readFieldsFrom(panel, ["status", "username", "password", "detail", "note"])
  };
  account.type = socialEditor.active;
  socialEditor.accounts[socialEditor.active] = account;
}

function renderSocialTabs() {
  const tabs = $("social-accounts-tabs");
  if (!tabs) return;
  tabs.replaceChildren();
  for (const type of SOCIAL_TYPES) {
    const account = socialEditor.accounts[type.id] || emptySocialAccount(type.id);
    const btn = make("button", `social-tab${socialEditor.active === type.id ? " active" : ""}`, "");
    btn.type = "button";
    btn.setAttribute("role", "tab");
    btn.dataset.type = type.id;
    const dot = make("span", `social-tab-dot ${account.status || "not_created"}`);
    btn.append(dot, document.createTextNode(type.label));
    btn.onclick = () => {
      readSocialCommonFields();
      readSocialPanelFields();
      socialEditor.active = type.id;
      renderSocialTabs();
      renderSocialPanel();
    };
    tabs.append(btn);
  }
}

function renderSocialPanel() {
  const panel = $("social-accounts-panel");
  if (!panel) return;
  const type = SOCIAL_TYPES.find(t => t.id === socialEditor.active) || SOCIAL_TYPES[0];
  const account = socialEditor.accounts[type.id] || emptySocialAccount(type.id);
  panel.replaceChildren();
  const grid = make("div", "social-fields");
  appendSocialFields(grid, [
    {
      name: "status", label: "Trạng thái", type: "select",
      value: account.status || "not_created",
      options: SOCIAL_STATUSES.map(s => ({ value: s.id, label: s.label }))
    },
    { name: "username", label: "Username", value: account.username || "" },
    { name: "password", label: "Password (riêng, để trống = dùng chung)", type: "password", value: account.password || "" },
    { name: "detail", label: "Link / chi tiết", wide: true, value: account.detail || "", placeholder: "https://…" },
    { name: "note", label: "Ghi chú", type: "textarea", wide: true, value: account.note || "" }
  ]);
  grid.append(make(
    "p",
    "field-hint wide",
    `Riêng ${type.label}: {{social.${type.id}.status}}, {{social.${type.id}.username}}, {{social.${type.id}.password}} · email/họ tên lấy từ {{common.*}}`
  ));
  panel.append(grid);
}

async function openSocialAccounts(profile) {
  const name = typeof profile === "string" ? profile : profile?.name;
  if (!name) throw new Error("Thiếu tên profile");
  if (typeof profile === "object" && !isProfileSocialEnabled(profile)) {
    throw new Error("Profile không bật Social — bật trong Sửa profile");
  }
  let common = { ...emptySocialCommon(), ...(typeof profile === "object" ? (profile.socialCommon || {}) : {}) };
  let accounts = { ...(typeof profile === "object" ? (profile.socialAccounts || {}) : {}) };
  try {
    const data = await api(`/api/profiles/${encodeURIComponent(name)}/social-accounts`);
    if (data?.common) common = { ...emptySocialCommon(), ...data.common };
    if (data?.accounts) accounts = data.accounts;
  } catch (error) {
    if (!Object.keys(accounts).length && !common.email) throw error;
  }
  socialEditor = { profile: name, active: "gmail", common, accounts: { ...accounts } };
  for (const type of SOCIAL_TYPES) {
    if (!socialEditor.accounts[type.id]) socialEditor.accounts[type.id] = emptySocialAccount(type.id);
  }
  const title = $("social-accounts-title");
  const dialog = $("social-accounts-dialog");
  if (!title || !dialog) throw new Error("Thiếu dialog social — tải lại trang (Ctrl+F5)");
  title.textContent = `Social · ${name}`;
  renderSocialCommonEditor();
  renderSocialTabs();
  renderSocialPanel();
  dialog.showModal();
}

async function saveSocialAccounts() {
  if (!socialEditor.profile) return;
  readSocialCommonFields();
  readSocialPanelFields();
  await api(`/api/profiles/${encodeURIComponent(socialEditor.profile)}/social-accounts`, {
    method: "PUT",
    body: { common: socialEditor.common, accounts: socialEditor.accounts }
  });
  $("social-accounts-dialog").close();
  showToast("Đã lưu social");
  refreshProfilesPage();
  if (state.view === "social") refreshSocialPage();
}

let socialCellEditor = { profile: null, type: null, account: null, common: null };

function socialCellPrimary(account) {
  return account.username || "";
}

function renderSocialMatrixCell(profile, type) {
  const account = accountOf(profile, type.id);
  const status = account.status || "not_created";
  const btn = make("button", `social-cell ${status}`);
  btn.type = "button";
  btn.title = `${profile.name} · ${type.label} · ${SOCIAL_STATUS_LABEL[status] || status}`;
  const statusEl = make("span", "social-cell-status", SOCIAL_STATUS_LABEL[status] || status);
  const primary = socialCellPrimary(account);
  const primaryEl = make("span", "social-cell-primary", primary || "—");
  if (!primary) primaryEl.classList.add("empty");
  btn.append(statusEl, primaryEl);
  if (account.detail) btn.append(make("span", "social-cell-detail", account.detail));
  btn.onclick = () => openSocialCell(profile, type.id).catch(e => showToast(e.message, true));
  return btn;
}

function renderSocialCellCommonReadonly(common) {
  const root = $("social-cell-common");
  if (!root) return;
  const c = { ...emptySocialCommon(), ...(common || {}) };
  root.replaceChildren();
  const title = make("div", "");
  const strong = make("strong", "", "Thông tin chung");
  title.append(strong, document.createTextNode(" (chỉ đọc — sửa qua Chi tiết)"));
  root.append(title);
  root.append(document.createTextNode(
    `Email: ${c.email || "—"} · Họ tên: ${c.full_name || "—"} · NS: ${c.birthday || "—"}`
  ));
}

function renderSocialCellForm(account, typeId) {
  const panel = $("social-cell-panel");
  if (!panel) return;
  panel.replaceChildren();
  const grid = make("div", "social-fields");
  appendSocialFields(grid, [
    {
      name: "status", label: "Trạng thái", type: "select",
      value: account.status || "not_created",
      options: SOCIAL_STATUSES.map(s => ({ value: s.id, label: s.label }))
    },
    { name: "username", label: "Username", value: account.username || "" },
    { name: "password", label: "Password (riêng, để trống = dùng chung)", type: "password", value: account.password || "" },
    { name: "detail", label: "Link / chi tiết", wide: true, value: account.detail || "", placeholder: "https://…" },
    { name: "note", label: "Ghi chú", type: "textarea", wide: true, value: account.note || "" }
  ]);
  grid.append(make(
    "p",
    "field-hint wide",
    `{{social.${typeId}.status}} · {{social.${typeId}.username}} · {{social.${typeId}.password}} · email từ {{common.email}}`
  ));
  panel.append(grid);
}

function readSocialCellForm() {
  const panel = $("social-cell-panel");
  if (!panel || !socialCellEditor.type) return null;
  return {
    ...emptySocialAccount(socialCellEditor.type),
    ...(socialCellEditor.account || {}),
    ...readFieldsFrom(panel, ["status", "username", "password", "detail", "note"]),
    type: socialCellEditor.type
  };
}

async function openSocialCell(profile, typeId) {
  const name = typeof profile === "string" ? profile : profile?.name;
  if (!name) throw new Error("Thiếu tên profile");
  if (typeof profile === "object" && !isProfileSocialEnabled(profile)) {
    throw new Error("Profile không bật Social — bật trong Sửa profile");
  }
  const type = SOCIAL_TYPES.find(t => t.id === typeId) || { id: typeId, label: typeId };
  let common = commonOf(typeof profile === "object" ? profile : {});
  let account = { ...emptySocialAccount(typeId), ...accountOf(typeof profile === "object" ? profile : {}, typeId) };
  try {
    const data = await api(`/api/profiles/${encodeURIComponent(name)}/social-accounts/${encodeURIComponent(typeId)}`);
    if (data?.common) common = { ...emptySocialCommon(), ...data.common };
    if (data?.account) account = { ...emptySocialAccount(typeId), ...data.account };
    else if (data && data.type) account = { ...emptySocialAccount(typeId), ...data };
  } catch (error) {
    if (!account.username && account.status === "not_created" && !common.email) throw error;
  }
  socialCellEditor = { profile: name, type: typeId, account, common };
  const title = $("social-cell-title");
  const hint = $("social-cell-hint");
  const dialog = $("social-cell-dialog");
  if (!title || !dialog) throw new Error("Thiếu dialog social — tải lại trang (Ctrl+F5)");
  title.textContent = `${type.label} · ${name}`;
  if (hint) hint.textContent = "Chỉ cấu hình riêng nền tảng này. Email / họ tên / ngày sinh lấy từ thông tin chung.";
  renderSocialCellCommonReadonly(common);
  renderSocialCellForm(account, typeId);
  dialog.showModal();
}

async function saveSocialCell() {
  if (!socialCellEditor.profile || !socialCellEditor.type) return;
  const account = readSocialCellForm();
  await api(`/api/profiles/${encodeURIComponent(socialCellEditor.profile)}/social-accounts/${encodeURIComponent(socialCellEditor.type)}`, {
    method: "PUT",
    body: account
  });
  $("social-cell-dialog").close();
  showToast("Đã lưu");
  await refreshSocialPage();
}

function visibleSocialColumns() {
  const platform = ($("social-platform-filter")?.value || "").trim();
  if (platform) return SOCIAL_TYPES.filter(t => t.id === platform);
  return SOCIAL_TYPES;
}

function isProfileSocialEnabled(profile) {
  if (!profile || typeof profile !== "object") return true;
  return profile.socialEnabled !== false;
}

function profileMatchesSocialFilters(profile) {
  if (!isProfileSocialEnabled(profile)) return false;
  const query = ($("social-search")?.value || "").toLocaleLowerCase("vi");
  const statusFilter = ($("social-status-filter")?.value || "").trim();
  const platformFilter = ($("social-platform-filter")?.value || "").trim();
  const columns = platformFilter ? SOCIAL_TYPES.filter(t => t.id === platformFilter) : SOCIAL_TYPES;

  if (statusFilter) {
    const hit = columns.some(type => socialStatusOf(profile, type.id) === statusFilter);
    if (!hit) return false;
  }

  if (!query) return true;
  if (profile.name.toLocaleLowerCase("vi").includes(query)) return true;
  const common = commonOf(profile);
  const commonBlob = [common.email, common.full_name, common.note].filter(Boolean).join(" ").toLocaleLowerCase("vi");
  if (commonBlob.includes(query)) return true;
  for (const type of SOCIAL_TYPES) {
    const account = accountOf(profile, type.id);
    const blob = [type.label, account.username, account.detail, account.note]
      .filter(Boolean).join(" ").toLocaleLowerCase("vi");
    if (blob.includes(query)) return true;
  }
  return false;
}

function renderSocialMatrix() {
  const table = $("social-matrix");
  const empty = $("social-empty");
  if (!table) return;
  const thead = table.querySelector("thead");
  const tbody = table.querySelector("tbody");
  thead.replaceChildren();
  tbody.replaceChildren();

  const columns = visibleSocialColumns();
  const head = make("tr");
  head.append(make("th", "social-sticky", "Profile"));
  for (const type of columns) {
    const th = make("th", `social-col-${type.id}`, type.label);
    head.append(th);
  }
  const thAct = make("th", "", "");
  head.append(thAct);
  thead.append(head);

  const socialProfiles = state.profiles.filter(isProfileSocialEnabled);
  const rows = socialProfiles.filter(profileMatchesSocialFilters);
  if (empty) {
    if (!state.profiles.length) {
      empty.hidden = false;
      empty.textContent = "Chưa có profile. Tạo ở trang Profiles.";
    } else if (!socialProfiles.length) {
      empty.hidden = false;
      empty.textContent = "Không có profile bật Social. Bật trong Sửa profile.";
    } else if (!rows.length) {
      empty.hidden = false;
      empty.textContent = "Không có profile khớp bộ lọc.";
    } else {
      empty.hidden = true;
    }
  }

  for (const profile of rows) {
    const tr = make("tr");
    const tdName = make("td", "social-sticky");
    const nameBtn = make("button", "social-profile-link", profile.name);
    nameBtn.type = "button";
    nameBtn.title = "Sửa thông tin chung + social";
    nameBtn.onclick = () => openSocialAccounts(profile).catch(e => showToast(e.message, true));
    tdName.append(nameBtn);
    const common = commonOf(profile);
    if (common.email || common.full_name) {
      tdName.append(make("span", "social-profile-meta", common.full_name || common.email));
    }
    tr.append(tdName);
    for (const type of columns) {
      const td = make("td", `social-col-${type.id}`);
      td.append(renderSocialMatrixCell(profile, type));
      tr.append(td);
    }
    const tdAct = make("td");
    const allBtn = make("button", "button button-ghost", "Chi tiết");
    allBtn.type = "button";
    allBtn.onclick = () => openSocialAccounts(profile).catch(e => showToast(e.message, true));
    tdAct.append(allBtn);
    tr.append(tdAct);
    tbody.append(tr);
  }
}

async function refreshSocialPage() {
  try {
    const data = await api("/api/profiles");
    state.profiles = data.profiles || [];
    renderSocialMatrix();
  } catch (error) {
    showToast(error.message, true);
  }
}

function renderProfilesTable() {
  const tbody = $("profiles-table").querySelector("tbody"); tbody.replaceChildren();
  const query = ($("profile-search").value || "").toLocaleLowerCase("vi");
  const filter = $("profile-filter").value;
  const tagSelect = $("profile-tag-filter");
  const prevTag = tagSelect ? tagSelect.value : "";
  if (tagSelect) {
    const allTags = [...new Set(state.profiles.flatMap(p => Array.isArray(p.tags) ? p.tags : []))].sort();
    tagSelect.replaceChildren(new Option("Tất cả tag", ""), ...allTags.map(t => new Option(`#${t}`, t)));
    if (allTags.includes(prevTag)) tagSelect.value = prevTag;
  }
  const activeTag = tagSelect ? tagSelect.value : "";
  const rows = state.profiles.filter(profile => {
    const tags = Array.isArray(profile.tags) ? profile.tags : [];
    if (query && !profile.name.toLocaleLowerCase("vi").includes(query) && !tags.some(t => t.toLocaleLowerCase("vi").includes(query))) return false;
    if (filter === "running" && !profile.is_running) return false;
    if (filter === "stopped" && profile.is_running) return false;
    if (filter === "proxy" && !profile.proxy) return false;
    if (activeTag && !tags.includes(activeTag)) return false;
    return true;
  });
  for (const profile of rows) {
    const tr = make("tr");
    const check = document.createElement("input"); check.type = "checkbox"; check.checked = state.selectedProfiles.has(profile.name);
    check.onchange = () => { if (check.checked) state.selectedProfiles.add(profile.name); else state.selectedProfiles.delete(profile.name); updateBulkBar(); };
    const actions = make("div", "row-actions");
    const mk = (label, fn, title) => {
      const b = make("button", "icon-button", label);
      b.type = "button";
      if (title) b.title = title;
      b.onclick = () => fn().catch(e => showToast(e.message, true));
      return b;
    };
    actions.append(
      mk(profile.is_running ? "■" : "▶", () => api(`/api/profiles/${encodeURIComponent(profile.name)}/${profile.is_running ? "stop" : "launch"}`, { method: "POST" }).then((r) => { if (r?.warnings?.length) showToast(r.warnings.map(w => w.message).join(" · "), true); else if (r?.message) showToast(r.message); refreshProfilesPage(); refreshConnection(); }), profile.is_running ? "Dừng trình duyệt" : "Mở trình duyệt"),
      mk("◎", () => { state.browserLiveProfile = profile.name; return navigate("/browser"); }, "Browser Live Inspector"),
      mk("⌖", () => openProfileIpCheckDialog(profile), "Check IP · timezone/locale theo proxy"),
      mk("⇄", async () => {
        const r = await api(`/api/profiles/${encodeURIComponent(profile.name)}/rotate-proxy`, { method: "POST", body: {} });
        showToast(`Đã xoay proxy (${r.mode}): ${r.proxy}`);
        refreshProfilesPage();
      }, "Xoay nhanh sang proxy khỏe từ pool"),
      mk("⌘", () => openProfileFingerprintDialog(profile), "Xem / Tạo mới Fingerprint"),
      mk("◈", () => openProfileCookiesDialog(profile), "Export / Import Cookies"),
      mk("✎", () => editProfile(profile), "Sửa profile"),
      mk("×", async () => { if (!confirm(`Xóa profile ${profile.name}?`)) return; await api(`/api/profiles/${encodeURIComponent(profile.name)}`, { method: "DELETE" }); refreshProfilesPage(); refreshConnection(); }, "Xóa profile")
    );
    const tdCheck = make("td"); tdCheck.append(check);
    const tdName = make("td");
    tdName.append(document.createTextNode(profile.name));
    if (isProfileSocialEnabled(profile)) {
      tdName.append(make("span", "social-enabled-badge", "Social"));
    }
    for (const tag of (Array.isArray(profile.tags) ? profile.tags : [])) {
      tdName.append(make("span", "profile-tag-pill", `#${tag}`));
    }
    const warnings = (profile.fingerprint_warnings || []).filter(w => w.level === "warn");
    if (warnings.length) {
      const badge = make("span", "fp-warn-badge", "⚠");
      badge.title = warnings.map(w => w.message).join("\n");
      tdName.append(badge);
    }
    const tdEngine = make("td", "", `Chrome${profile.headless ? " (headless)" : ""}${profile.turnstile ? " · TS" : ""}${profile.human_mode ? " · Human" : ""}${profile.auto_rotate_proxy ? " · AutoPX" : ""}`);
    const tdProxy = make("td", "", profile.proxy_masked || profile.proxy || "—");
    const geoText = (() => {
      if (profile.effective_geo) return `${profile.effective_geo.timezone} · ${profile.effective_geo.locale}`;
      if (profile.timezone && profile.locale) return `${profile.timezone} · ${profile.locale}`;
      if (profile.geo?.timezone) return `auto → ${profile.geo.timezone}${profile.geo.country_code ? ` (${profile.geo.country_code})` : ""}`;
      return profile.proxy ? "auto theo IP proxy" : "auto theo máy";
    })();
    const tdOs = make("td");
    tdOs.append(make("div", "", profile.os_type || "windows"), make("small", "muted", geoText));
    const tdStatus = make("td"); tdStatus.append(make("span", `status-pill ${profile.is_running ? "on" : "off"}`, profile.is_running ? "Running" : "Stopped"));
    const tdCreated = make("td", "muted", formatDateTime(profile.createdAt || profile.created_at));
    const tdAct = make("td"); tdAct.append(actions);
    tr.replaceChildren(tdCheck, tdName, tdEngine, tdProxy, tdOs, tdStatus, tdCreated, tdAct);
    tbody.append(tr);
  }
  updateBulkBar();
}
function updateBulkBar() {
  const bar = $("profile-bulk");
  const count = state.selectedProfiles.size;
  bar.hidden = count === 0;
  $("profile-selected-count").textContent = `${count} đã chọn`;
}
async function openProfileFingerprintDialog(profile) {
  const dlg = $("profile-tools-dialog");
  $("profile-tools-title").textContent = `Fingerprint · ${profile.name}`;
  $("profile-tools-hint").textContent = "Device fingerprint ổn định được áp dụng cho profile Chrome này.";
  const body = $("profile-tools-body");
  const actions = $("profile-tools-actions");
  body.replaceChildren(make("div", "field-hint", "Đang tải..."));
  actions.replaceChildren();
  dlg.showModal();
  const loadFp = async () => {
    const fp = await api(`/api/profiles/${encodeURIComponent(profile.name)}/fingerprint`);
    const pre = make("pre", "developer-pre", JSON.stringify(fp, null, 2));
    pre.style.maxHeight = "360px";
    body.replaceChildren(pre);
  };
  await loadFp();
  const regen = make("button", "button button-outline", "↻ Tạo mới Fingerprint");
  regen.type = "button";
  regen.onclick = async () => {
    try {
      await api(`/api/profiles/${encodeURIComponent(profile.name)}/fingerprint`, { method: "DELETE" });
      await loadFp();
      showToast("Đã tạo fingerprint mới");
    } catch (e) { showToast(e.message, true); }
  };
  const closeBtn = make("button", "button button-primary", "Đóng");
  closeBtn.type = "button";
  closeBtn.onclick = () => dlg.close();
  actions.replaceChildren(regen, closeBtn);
}

async function openProfileCookiesDialog(profile) {
  const dlg = $("profile-tools-dialog");
  $("profile-tools-title").textContent = `Cookies · ${profile.name}`;
  $("profile-tools-hint").textContent = "Hỗ trợ xuất/nhập định dạng JSON hoặc Netscape (áp dụng ngay nếu đang chạy hoặc tự nạp khi mở).";
  const body = $("profile-tools-body");
  const actions = $("profile-tools-actions");
  const formatSel = make("select", "input");
  formatSel.innerHTML = `<option value="json">JSON</option><option value="netscape">Netscape</option>`;
  const area = make("textarea", "code-area");
  area.style.minHeight = "240px";
  area.placeholder = "Dán JSON array hoặc Netscape cookies để import...";
  const loadBtn = make("button", "button button-outline", "↓ Export Cookies");
  loadBtn.type = "button";
  loadBtn.onclick = async () => {
    try {
      const data = await api(`/api/profiles/${encodeURIComponent(profile.name)}/cookies?format=${formatSel.value}`);
      area.value = data.content || JSON.stringify(data.cookies || [], null, 2);
      showToast(`Đã xuất ${data.count || 0} cookies`);
    } catch (e) { showToast(e.message, true); }
  };
  const importBtn = make("button", "button button-primary", "↑ Import Cookies");
  importBtn.type = "button";
  importBtn.onclick = async () => {
    try {
      const res = await api(`/api/profiles/${encodeURIComponent(profile.name)}/cookies`, { method: "POST", body: { content: area.value } });
      showToast(`Đã nhập ${res.imported} cookies (${res.applied})`);
    } catch (e) { showToast(e.message, true); }
  };
  const closeBtn = make("button", "button button-ghost", "Đóng");
  closeBtn.type = "button";
  closeBtn.onclick = () => dlg.close();
  const row = make("div", "bl-row");
  row.append(formatSel, loadBtn);
  body.replaceChildren(row, area);
  actions.replaceChildren(closeBtn, importBtn);
  dlg.showModal();
  loadBtn.click();
}

async function openProfileIpCheckDialog(profile) {
  const dlg = $("profile-tools-dialog");
  $("profile-tools-title").textContent = `Check IP · ${profile.name}`;
  $("profile-tools-hint").textContent = profile.proxy
    ? "Tra vị trí IP thoát của proxy và timezone/locale profile sẽ dùng khi mở."
    : "Profile không dùng proxy: timezone/locale theo máy này (trừ khi đã ghim).";
  const body = $("profile-tools-body");
  const actions = $("profile-tools-actions");
  body.replaceChildren(make("div", "field-hint", "Đang kiểm tra..."));
  const closeBtn = make("button", "button button-primary", "Đóng");
  closeBtn.type = "button";
  closeBtn.onclick = () => dlg.close();
  actions.replaceChildren(closeBtn);
  dlg.showModal();
  try {
    const r = await api(`/api/profiles/${encodeURIComponent(profile.name)}/ip-check`);
    const rows = [
      ["IP thoát", r.ip || r.exit_ip || "—"],
      ["Quốc gia", [r.country, r.country_code].filter(Boolean).join(" · ") || "—"],
      ["Thành phố", r.city || "—"],
      ["ISP", r.isp || "—"],
      ["Timezone của IP", r.ip_timezone || "—"],
      ["Timezone sẽ dùng", r.effective_timezone || r.timezone || "—"],
      ["Locale sẽ dùng", r.effective_locale || r.locale || "—"],
      ["Nguồn", ({ proxy: "IP proxy (vừa tra)", "proxy-cache": "IP proxy (đã lưu)", pinned: "Đã ghim tay", system: "Máy này", fallback: "Dự phòng" })[r.source] || r.source || "—"]
    ];
    const table = make("table", "data-table");
    const tbody = make("tbody");
    for (const [k, v] of rows) {
      const tr = make("tr");
      tr.append(make("td", "muted", k), make("td", "", String(v)));
      tbody.append(tr);
    }
    table.append(tbody);
    const children = [table];
    const warns = Array.isArray(r.warnings) ? r.warnings : [];
    for (const w of warns) {
      children.push(make("div", w.level === "warn" ? "run-error" : "field-hint", typeof w === "string" ? w : w.message));
    }
    if (!warns.length) children.push(make("div", "field-hint", "✓ Không phát hiện chênh lệch."));
    body.replaceChildren(...children);
    refreshProfilesPage();
  } catch (e) {
    body.replaceChildren(make("div", "run-error", e.message));
  }
}

async function editProfile(profile = null) {
  let savedProxies = [];
  try {
    const px = await api("/api/proxies");
    savedProxies = px.proxies || [];
  } catch {}
  const hostOs = state.hostOs || "windows";
  const proxyHint = savedProxies.length ? ` (hoặc chọn từ kho: ${savedProxies.slice(0, 2).map(p => p.name).join(", ")})` : "";
  const osLabel = (v, l) => ({ value: v, label: v === hostOs ? `${l} (giống máy này — khuyên dùng)` : l });
  await openFormDialog(profile ? "Sửa profile" : "Tạo profile", [
    { name: "name", label: "Tên profile", value: profile?.name || "" },
    ...(savedProxies.length ? [{
      name: "proxyPreset",
      label: "Chọn nhanh từ kho Proxies (tuỳ chọn)",
      type: "select",
      value: "",
      options: [{ value: "", label: "-- Nhập thủ công bên dưới --" }, ...savedProxies.map(p => ({ value: p.value, label: `${p.name} (${p.value})` }))]
    }] : []),
    { name: "proxy", label: `Proxy${proxyHint}`, value: profile?.proxy || "", placeholder: "http://user:pass@host:port · socks5://... · host:port:user:pass" },
    { name: "os_type", label: "OS Fingerprint", type: "select", value: profile?.os_type || hostOs, options: [
      osLabel("windows", "Windows"), osLabel("macos", "macOS"), osLabel("linux", "Linux")
    ]},
    { name: "timezone", label: "Timezone (IANA) — để trống = tự theo IP proxy", value: profile?.timezone || "", placeholder: "auto · ví dụ Asia/Ho_Chi_Minh" },
    { name: "locale", label: "Locale — để trống = tự theo quốc gia của IP", value: profile?.locale || "", placeholder: "auto · ví dụ vi-VN" },
    { name: "tags", label: "Nhóm / Tags (cách nhau bằng dấu phẩy)", value: Array.isArray(profile?.tags) ? profile.tags.join(", ") : "", placeholder: "facebook, team-a, vip" },
    { name: "headless", label: "Chạy Headless (ẩn cửa sổ)", type: "checkbox", value: Boolean(profile?.headless) },
    { name: "turnstile", label: "Bật Turnstile solver tự động", type: "checkbox", value: Boolean(profile?.turnstile) },
    { name: "human_mode", label: "Chế độ người thật mặc định (chuột Bézier, gõ phím & cuộn tự nhiên)", type: "checkbox", value: Boolean(profile?.human_mode) },
    { name: "auto_rotate_proxy", label: "Tự động xoay Proxy nóng từ pool khi gặp lỗi", type: "checkbox", value: Boolean(profile?.auto_rotate_proxy) },
    { name: "restore_tabs", label: "Khôi phục các tab phiên trước khi mở lại", type: "checkbox", value: profile ? profile.restore_tabs !== false : true },
    { name: "socialEnabled", label: "Social — quản lý trên màn Social", type: "checkbox", value: profile ? profile.socialEnabled !== false : true }
  ], async payload => {
    if (payload.proxyPreset) payload.proxy = payload.proxyPreset;
    delete payload.proxyPreset;
    if (profile) {
      await api(`/api/profiles/${encodeURIComponent(profile.name)}`, { method: "PATCH", body: payload });
    } else {
      await api("/api/profiles", { method: "POST", body: payload });
    }
    showToast("Đã lưu profile");
    refreshProfilesPage();
    refreshConnection();
    if (state.view === "social") refreshSocialPage();
  });
  const form = $("form-dialog-body");
  for (const select of form.querySelectorAll("select")) {
    if (select.name === "os_type") select.value = profile?.os_type || hostOs;
    if (select.name === "proxyPreset") {
      select.onchange = () => {
        const proxyInput = form.querySelector('input[name="proxy"]');
        if (proxyInput && select.value) proxyInput.value = select.value;
      };
    }
  }
}

/* -------- Proxies / Schedule / Storage / Logs / Extensions / Settings -------- */
async function refreshProxies() {
  const data = await api("/api/proxies"); state.proxies = data.proxies || [];
  const tbody = $("proxies-table").querySelector("tbody"); tbody.replaceChildren();
  for (const proxy of state.proxies) {
    const tr = make("tr");
    const actions = make("div", "row-actions");
    const checkBtn = make("button", "icon-button", "✓"); checkBtn.type = "button";
    checkBtn.onclick = () => api("/api/proxies/check", { method: "POST", body: { id: proxy.id, value: proxy.value } }).then(() => { showToast("Đã kiểm tra proxy"); refreshProxies(); }).catch(e => showToast(e.message, true));
    const editBtn = make("button", "icon-button", "✎"); editBtn.type = "button";
    editBtn.onclick = () => openFormDialog("Sửa proxy", [
      { name: "name", label: "Tên", value: proxy.name }, { name: "value", label: "Giá trị", value: proxy.value }, { name: "notes", label: "Ghi chú", value: proxy.notes || "" }
    ], async body => { await api(`/api/proxies/${proxy.id}`, { method: "PUT", body }); refreshProxies(); });
    const delBtn = make("button", "icon-button", "×"); delBtn.type = "button";
    delBtn.onclick = async () => { await api(`/api/proxies/${proxy.id}`, { method: "DELETE" }); refreshProxies(); };
    actions.append(checkBtn, editBtn, delBtn);
    const tdA = make("td"); tdA.append(actions);
    const lc = proxy.lastCheck?.check || proxy.lastCheck;
    const lastCheckText = !lc ? "—"
      : lc.ok
        ? `✓ ${lc.latency_ms ?? "?"}ms · ${lc.ip || "OK"}${lc.country_code ? ` (${lc.country_code}${lc.city ? ` · ${lc.city}` : ""})` : ""}`
        : `✕ ${lc.error || "Lỗi kết nối"}`;
    const maskedVal = String(proxy.value || "").replace(/:\/\/([^:@]+):([^@]+)@/, "://$1:***@").replace(/^([^:]+):(\d+):([^:]+):.+$/, "$1:$2:$3:***");
    const tdHealth = make("td");
    const hStatus = proxy.status || "unknown";
    const hLabel = hStatus === "healthy" ? "Khỏe" : hStatus === "degraded" ? "Chậm" : hStatus === "dead" ? "Lỗi" : "Chưa KT";
    const hMeta = proxy.lastLatencyMs != null ? ` · ${proxy.lastLatencyMs}ms` : "";
    const cooldownActive = proxy.disabledUntil && Date.parse(proxy.disabledUntil) > Date.now();
    tdHealth.append(make("span", `proxy-health ${hStatus}`, `${hLabel}${hMeta}${cooldownActive ? " (cooldown)" : ""}`));
    tr.append(
      make("td", "", proxy.name),
      make("td", "", maskedVal),
      tdHealth,
      make("td", "", lastCheckText),
      make("td", "muted", formatDateTime(proxy.createdAt)),
      tdA
    );
    tbody.append(tr);
  }
}
async function openScheduleHistory(schedule) {
  if (!schedule?.id) return;
  state.scheduleHistoryId = schedule.id;
  const dialog = $("schedule-history-dialog");
  $("schedule-history-title").textContent = `Lịch sử · ${schedule.name || "Lịch"}`;
  $("schedule-history-meta").textContent = "Đang tải...";
  $("schedule-history-list").replaceChildren(make("div", "empty-log", "Đang tải lịch sử..."));
  dialog?.showModal();
  await refreshScheduleHistory();
}

async function refreshScheduleHistory() {
  const id = state.scheduleHistoryId;
  if (!id) return;
  const data = await api(`/api/schedules/${id}/history`);
  const schedule = data.schedule || {};
  const runs = data.runs || [];
  $("schedule-history-meta").textContent = [
    schedule.enabled === false ? "Đang tắt" : "Đang bật",
    schedule.lastStatus ? `Trạng thái: ${schedule.lastStatus}` : null,
    schedule.lastRunAt ? `Lần gần nhất: ${formatDateTime(schedule.lastRunAt)}` : "Chưa chạy",
    `${runs.length} bản ghi`
  ].filter(Boolean).join(" · ");
  const list = $("schedule-history-list");
  list.replaceChildren();
  if (!runs.length) {
    list.append(make("div", "empty-log", "Chưa có lần chạy nào cho lịch này."));
    return;
  }
  for (const run of runs) {
    const item = make("div", "history-item");
    const top = make("div", "history-top");
    top.append(
      make("strong", "", run.kind === "batch" ? `Batch · ${(run.profile || "").slice(0, 40) || "nhiều profile"}` : (run.profile || run.flowName || run.id.slice(0, 8))),
      make("span", `badge ${run.status || "idle"}`, statusLabel(run.status) || run.status || "—")
    );
    item.append(
      top,
      make("small", "", `${formatDateTime(run.startedAt)}${run.finishedAt ? ` → ${formatDateTime(run.finishedAt)}` : ""}${run.entryCount ? ` · ${run.entryCount} bước` : ""}`)
    );
    if (run.error) item.append(make("div", "history-error", String(run.error).slice(0, 200)));
    item.onclick = async () => {
      try {
        if (run.kind === "batch") {
          state.batch = await api(`/api/batches/${run.id}`);
          state.run = state.batch.runIds?.length
            ? await api(`/api/runs/${state.batch.runIds.at(-1)}`)
            : null;
        } else {
          state.run = await api(`/api/runs/${run.id}`);
          state.batch = null;
        }
        $("schedule-history-dialog")?.close();
        const flowId = state.run?.flowId || schedule.flowId;
        if (flowId) await navigate(`/workflows/${flowId}`);
        showRightTab("debug");
        renderRun();
        renderSteps();
      } catch (error) {
        showToast(error.message || "Không mở được lần chạy", true);
      }
    };
    list.append(item);
  }
}

async function openScheduleDialog(schedule = null) {
  if (!state.flows.length) await loadFlows();
  if (!state.profiles.length) await refreshProfiles();
  if (!crawlerState.list.length) {
    try { crawlerState.list = (await api("/api/crawlers")).crawlers || []; } catch {}
  }
  const flowOptions = state.flows.map(flow => ({
    value: flow.id,
    label: flow.name || flow.id
  }));
  const crawlerOptions = crawlerState.list.map(c => ({
    value: c.id,
    label: c.name || c.id
  }));
  const profileOptions = state.profiles.map(profile => ({
    value: profile.name,
    label: profile.name,
    hint: profile.is_running ? "đang mở" : ""
  }));
  if (!flowOptions.length && !crawlerOptions.length) {
    showToast("Chưa có flow hoặc crawler — hãy tạo trước", true);
    return;
  }
  const editing = Boolean(schedule?.id);
  const initialTargetType = schedule?.targetType === "crawler" || (!flowOptions.length && crawlerOptions.length) ? "crawler" : "flow";
  const defaultProfiles = editing
    ? (schedule.profiles || [])
    : (getSelectedRunProfiles().length ? getSelectedRunProfiles() : (profileOptions[0] ? [profileOptions[0].value] : []));
  await openFormDialog(editing ? "Sửa lịch" : "Thêm lịch", [
    { name: "name", label: "Tên", value: schedule?.name || "Lịch mới" },
    {
      name: "targetType",
      label: "Loại mục tiêu",
      type: "select",
      value: initialTargetType,
      options: [
        { value: "flow", label: "Workflow" },
        { value: "crawler", label: "Visual Crawler" }
      ]
    },
    {
      name: "flowId",
      label: "Workflow",
      type: "select",
      value: schedule?.flowId || state.flow?.id || flowOptions[0]?.value || "",
      options: flowOptions.length ? flowOptions : [{ value: "", label: "(Chưa có workflow)" }]
    },
    {
      name: "crawlerId",
      label: "Crawler",
      type: "select",
      value: schedule?.crawlerId || crawlerOptions[0]?.value || "",
      options: crawlerOptions.length ? crawlerOptions : [{ value: "", label: "(Chưa có crawler)" }]
    },
    {
      name: "profiles",
      label: "Profile (bắt buộc với Workflow; tuỳ chọn ghi đè pool với Crawler)",
      type: "multiselect",
      value: defaultProfiles,
      options: profileOptions,
      emptyText: "Không có profile"
    },
    {
      name: "kind",
      label: "Loại lịch",
      type: "select",
      value: schedule?.kind || "interval",
      options: [{ value: "interval", label: "Interval (mỗi N phút)" }, { value: "cron", label: "Cron (5 trường / @daily / MON-FRI)" }]
    },
    { name: "intervalMinutes", label: "Phút (interval)", value: String(schedule?.intervalMinutes ?? 60) },
    { name: "cron", label: "Cron (vd: */15 9-17 * * MON-FRI hoặc @hourly)", value: schedule?.cron || "0 * * * *" },
    { name: "catchUp", label: "Chạy bù khi app mở lại", type: "checkbox", value: schedule?.catchUp !== false },
    { name: "closeProfileAfter", label: "Đóng profile sau khi chạy xong", type: "checkbox", value: schedule ? schedule.closeProfileAfter !== false : true },
    { name: "retryCount", label: "Số lần thử lại", type: "number", value: String(schedule?.retryCount ?? 2) },
    { name: "retryBackoffSeconds", label: "Backoff ban đầu (giây)", type: "number", value: String(schedule?.retryBackoffSeconds ?? 30) },
    { name: "enabled", label: "Bật", type: "checkbox", value: schedule ? schedule.enabled !== false : true }
  ], async body => {
    const targetType = body.targetType === "crawler" ? "crawler" : "flow";
    const profiles = Array.isArray(body.profiles) ? body.profiles.filter(Boolean) : [];
    if (targetType === "crawler") {
      if (!body.crawlerId) throw new Error("Chọn Crawler");
    } else {
      if (!body.flowId) throw new Error("Chọn Workflow");
      if (!profiles.length) throw new Error("Chọn ít nhất một profile");
      const flow = state.flows.find(f => f.id === body.flowId) || (state.flow?.id === body.flowId ? state.flow : null);
      if (flow && body.enabled !== false) assertSelectedProfilesMatchFlow(flow, profiles);
    }
    const payload = {
      ...body,
      targetType,
      profiles,
      intervalMinutes: Number(body.intervalMinutes) || 60,
      retryCount: Number(body.retryCount) || 0,
      retryBackoffSeconds: Number(body.retryBackoffSeconds) || 30
    };
    if (editing) {
      await api(`/api/schedules/${schedule.id}`, { method: "PUT", body: payload });
      showToast("Đã cập nhật lịch");
    } else {
      await api("/api/schedules", { method: "POST", body: payload });
      showToast("Đã thêm lịch");
    }
    refreshSchedules();
  });
  const form = $("form-dialog-body");
  const typeSel = form.querySelector('select[name="targetType"]');
  const flowWrap = form.querySelector('select[name="flowId"]')?.closest("label");
  const crawlWrap = form.querySelector('select[name="crawlerId"]')?.closest("label");
  const cronInput = form.querySelector('input[name="cron"]');
  const syncTarget = () => {
    const isCrawler = typeSel?.value === "crawler";
    if (flowWrap) flowWrap.hidden = isCrawler;
    if (crawlWrap) crawlWrap.hidden = !isCrawler;
  };
  if (typeSel) {
    typeSel.onchange = syncTarget;
    syncTarget();
  }
  if (cronInput) {
    const hint = make("div", "field-hint", "");
    cronInput.closest("label")?.append(hint);
    const checkCron = async () => {
      try {
        const res = await api("/api/cron/validate", { method: "POST", body: { cron: cronInput.value } });
        hint.textContent = res.valid
          ? `✓ Hợp lệ · Lần chạy kế tiếp: ${res.nextRunAt ? formatDateTime(res.nextRunAt) : "—"}`
          : `✕ ${res.error}`;
      } catch {}
    };
    cronInput.oninput = () => checkCron();
    checkCron();
  }
}

function getFilteredSchedules() {
  const query = ($("schedule-search")?.value || "").trim().toLocaleLowerCase("vi");
  const enabledFilter = $("schedule-filter-enabled")?.value || "all";
  const kindFilter = $("schedule-filter-kind")?.value || "all";
  const statusFilter = $("schedule-filter-status")?.value || "all";
  return (state.schedules || []).filter(item => {
    const enabled = item.enabled !== false;
    if (enabledFilter === "on" && !enabled) return false;
    if (enabledFilter === "off" && enabled) return false;
    if (kindFilter !== "all" && (item.kind || "interval") !== kindFilter) return false;
    const lastStatus = item.lastStatus || "never";
    if (statusFilter !== "all" && lastStatus !== statusFilter) return false;
    if (!query) return true;
    const flow = state.flows.find(f => f.id === item.flowId);
    const hay = [
      item.name,
      flow?.name,
      item.flowId,
      ...(item.profiles || []),
      item.cron,
      item.lastError
    ].filter(Boolean).join(" ").toLocaleLowerCase("vi");
    return hay.includes(query);
  });
}

function renderSchedulesTable() {
  const filtered = getFilteredSchedules();
  const countEl = $("schedule-filter-count");
  if (countEl) {
    const total = state.schedules.length;
    countEl.textContent = total ? `${filtered.length}/${total}` : "0";
  }
  const tbody = $("schedules-table")?.querySelector("tbody");
  if (!tbody) return;
  tbody.replaceChildren();
  if (!filtered.length) {
    const tr = make("tr");
    const td = make("td", "muted", state.schedules.length ? "Không có lịch khớp bộ lọc." : "Chưa có lịch.");
    td.colSpan = 9;
    tr.append(td);
    tbody.append(tr);
    return;
  }
  for (const item of filtered) {
    const isCrawler = item.targetType === "crawler";
    const flow = state.flows.find(f => f.id === item.flowId);
    const crawler = crawlerState.list.find(c => c.id === item.crawlerId);
    const targetLabel = isCrawler ? `[Crawler] ${crawler?.name || item.crawlerId || "—"}` : (flow?.name || item.flowId);
    const tr = make("tr");
    const actions = make("div", "row-actions");
    const enabled = item.enabled !== false;
    const toggle = make("button", `icon-button schedule-toggle${enabled ? " is-on" : " is-off"}`, enabled ? "⏻" : "⭘");
    toggle.type = "button";
    toggle.title = enabled ? "Tắt lịch" : "Bật lịch";
    toggle.setAttribute("aria-label", enabled ? "Tắt lịch" : "Bật lịch");
    toggle.setAttribute("aria-pressed", enabled ? "true" : "false");
    toggle.onclick = async () => {
      try {
        await api(`/api/schedules/${item.id}`, {
          method: "PUT",
          body: { ...item, enabled: !enabled }
        });
        showToast(enabled ? `Đã tắt “${item.name}”` : `Đã bật “${item.name}”`);
        refreshSchedules();
      } catch (error) { showToast(error.message, true); }
    };
    const run = make("button", "icon-button", "▶"); run.type = "button"; run.title = "Chạy ngay";
    run.onclick = async () => {
      try {
        await api(`/api/schedules/${item.id}/run`, { method: "POST" });
        showToast("Đã chạy lịch");
        refreshSchedules();
      } catch (error) { showToast(error.message, true); }
    };
    const hist = make("button", "icon-button", "☰"); hist.type = "button"; hist.title = "Lịch sử chạy";
    hist.onclick = () => openScheduleHistory(item).catch(error => showToast(error.message, true));
    const edit = make("button", "icon-button", "✎"); edit.type = "button"; edit.title = "Sửa lịch";
    edit.onclick = () => openScheduleDialog(item).catch(error => showToast(error.message, true));
    const del = make("button", "icon-button", "×"); del.type = "button"; del.title = "Xóa lịch";
    del.onclick = async () => {
      if (!confirm(`Xóa lịch “${item.name}”?`)) return;
      await api(`/api/schedules/${item.id}`, { method: "DELETE" });
      refreshSchedules();
    };
    actions.append(toggle, run, hist, edit, del);
    const tdAct = make("td"); tdAct.append(actions);
    tr.append(
      make("td", "", item.name), make("td", "", targetLabel), make("td", "", (item.profiles || []).join(", ") || (isCrawler ? "(pool crawler)" : "—")),
      make("td", "", item.kind === "cron" ? item.cron : `Mỗi ${item.intervalMinutes} phút`),
      make("td", "muted", item.nextRunAt ? formatDateTime(item.nextRunAt) : "—"),
      make("td", "", `${enabled ? "Bật" : "Tắt"} · ${item.lastStatus || "never"}${item.lastError ? ` · ${item.lastError}` : ""}`),
      make("td", "", `${item.retryAttempt || 0}/${item.retryCount || 0}${item.retryAt ? ` · ${new Date(item.retryAt).toLocaleTimeString()}` : ""}`),
      make("td", "muted", formatDateTime(item.createdAt)),
      tdAct
    );
    tbody.append(tr);
  }
}

async function refreshSchedules() {
  const [schedules, flows] = await Promise.all([api("/api/schedules"), api("/api/flows")]);
  state.schedules = schedules.schedules || [];
  state.flows = flows.flows || [];
  renderSchedulesTable();
}
async function refreshStorage() {
  const data = await api("/api/storage"); state.tables = data.tables || [];
  const tbody = $("storage-table").querySelector("tbody"); tbody.replaceChildren();
  for (const table of state.tables) {
    const tr = make("tr"); tr.style.cursor = "pointer";
    tr.onclick = () => selectTable(table);
    const del = make("button", "icon-button", "×"); del.type = "button";
    del.onclick = async event => { event.stopPropagation(); await api(`/api/storage/${table.id}`, { method: "DELETE" }); if (state.activeTableId === table.id) state.activeTableId = null; refreshStorage(); };
    const tdAct = make("td"); tdAct.append(del);
    tr.append(
      make("td", "", table.name),
      make("td", "", String(table.rows?.length || 0)),
      make("td", "muted", formatDateTime(table.createdAt)),
      tdAct
    );
    tbody.append(tr);
  }
  if (state.activeTableId) {
    const active = state.tables.find(t => t.id === state.activeTableId);
    if (active) selectTable(active);
  }
}
function selectTable(table) {
  state.activeTableId = table.id;
  $("storage-editor-title").textContent = table.name;
  $("storage-rows").disabled = false; $("save-table-rows").disabled = false;
  $("storage-rows").value = JSON.stringify(table.rows || [], null, 2);
}
function getFilteredLogs() {
  const query = ($("logs-search")?.value || "").trim().toLocaleLowerCase("vi");
  const status = $("logs-filter-status")?.value || "all";
  const source = $("logs-filter-source")?.value || "all";
  return (state.logs || []).filter(run => {
    if (status !== "all" && run.status !== status) return false;
    if (source === "schedule" && !run.scheduleId) return false;
    if (source === "manual" && run.scheduleId) return false;
    if (!query) return true;
    const hay = `${run.flowName || ""} ${run.profile || ""} ${run.error || ""} ${run.id || ""}`.toLocaleLowerCase("vi");
    return hay.includes(query);
  });
}

function renderLogsTable() {
  const filtered = getFilteredLogs();
  const countEl = $("logs-filter-count");
  if (countEl) {
    const total = state.logs.length;
    countEl.textContent = total ? `${filtered.length}/${total}` : "0";
  }
  const tbody = $("logs-table")?.querySelector("tbody");
  if (!tbody) return;
  tbody.replaceChildren();
  if (!filtered.length) {
    const tr = make("tr");
    const td = make("td", "muted", state.logs.length ? "Không có log khớp bộ lọc." : "Chưa có logs.");
    td.colSpan = 5;
    tr.append(td);
    tbody.append(tr);
  } else {
    for (const run of filtered) {
      const tr = make("tr");
      tr.dataset.runId = run.id;
      tr.style.cursor = "pointer";
      tr.classList.toggle("selected", state.activeLogId === run.id);
      tr.onclick = () => selectLogRun(run.id);
      tr.append(
        make("td", "muted", formatDateTime(run.startedAt)),
        make("td", "", run.flowName || "—"),
        make("td", "", run.profile || "—"),
        make("td", "", statusLabel(run.status) || run.status || "—"),
        make("td", "", String(run.entryCount || run.entries?.length || 0))
      );
      if (run.error) tr.title = run.error;
      tbody.append(tr);
    }
  }
  if (state.activeLogId && !state.logs.some(run => run.id === state.activeLogId)) {
    state.activeLogId = null;
  }
  if (state.activeLogId && !filtered.some(run => run.id === state.activeLogId)) {
    // Keep selection in detail, but don't force a visible row when filtered out.
  }
  if (state.activeLogId) renderLogsDetail();
  else resetLogsDetail();
}

async function refreshLogs() {
  const data = await api("/api/logs");
  state.logs = data.runs || [];
  renderLogsTable();
}

function resetLogsDetail() {
  $("logs-detail-title").textContent = "Chọn lần chạy";
  $("logs-detail-meta").textContent = "Chọn một dòng bên trái để xem nhật ký bước, lỗi và context.";
  $("logs-detail-error").hidden = true;
  $("logs-detail-error").textContent = "";
  $("logs-detail-tabs").hidden = true;
  $("logs-detail-view-toggle").hidden = true;
  $("logs-open-flow").hidden = true;
  $("logs-detail-entries").hidden = true;
  $("logs-detail-entries").replaceChildren();
  $("logs-detail-json").hidden = true;
  $("logs-detail-json").textContent = "";
}

function getActiveLogRun() {
  return (state.logs || []).find(run => run.id === state.activeLogId) || null;
}

function selectLogRun(id) {
  state.activeLogId = id;
  state.logsDetailCtx = "entries";
  document.querySelectorAll("#logs-table tbody tr").forEach(tr => {
    tr.classList.toggle("selected", tr.dataset.runId === id);
  });
  renderLogsDetail();
}

function renderLogsDetail() {
  const run = getActiveLogRun();
  if (!run) return resetLogsDetail();
  $("logs-detail-title").textContent = run.flowName || "Lần chạy";
  $("logs-detail-meta").textContent = [
    statusLabel(run.status) || run.status,
    run.profile,
    run.startedAt ? formatDateTime(run.startedAt) : null,
    run.finishedAt ? `→ ${formatDateTime(run.finishedAt)}` : null,
    `${run.entryCount || run.entries?.length || 0} bước`,
    run.scheduleId ? `schedule ${run.scheduleId.slice(0, 8)}` : null
  ].filter(Boolean).join(" · ");
  const err = run.error || "";
  const errEl = $("logs-detail-error");
  errEl.hidden = !err;
  errEl.textContent = err;
  errEl.classList.toggle("is-cancelled", run.status === "cancelled");
  $("logs-detail-tabs").hidden = false;
  $("logs-open-flow").hidden = !run.flowId;
  document.querySelectorAll("#logs-detail-tabs .debug-ctx-tab").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.logsCtx === state.logsDetailCtx);
  });
  const ctx = state.logsDetailCtx || "entries";
  const entriesEl = $("logs-detail-entries");
  const jsonEl = $("logs-detail-json");
  if (ctx === "entries") {
    $("logs-detail-view-toggle").hidden = false;
    document.querySelectorAll("#logs-detail-view-toggle .log-view-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.logsView === state.logsDetailView);
    });
    entriesEl.hidden = false;
    jsonEl.hidden = true;
    renderLogsDetailEntries(run);
    return;
  }
  $("logs-detail-view-toggle").hidden = true;
  entriesEl.hidden = true;
  jsonEl.hidden = false;
  let payload;
  if (ctx === "variables") payload = run.variables || run.context?.variables || {};
  else if (ctx === "loopData") payload = run.loopData || run.context?.loopData || {};
  else if (ctx === "storage") payload = run.storage || run.context?.storage || {};
  else if (ctx === "steps") payload = run.stepResults || run.context?.steps || {};
  else payload = run;
  try { jsonEl.textContent = JSON.stringify(payload, null, 2); }
  catch { jsonEl.textContent = String(payload); }
}

function renderLogsDetailEntries(run) {
  const list = $("logs-detail-entries");
  list.replaceChildren();
  const entries = Array.isArray(run.entries) ? run.entries : [];
  const view = state.logsDetailView === "json" ? "json" : "user";
  list.dataset.view = view;
  if (!entries.length) {
    if (run.error) {
      const banner = make("div", "log-entry error");
      const title = make("div", "log-title");
      title.append(make("span", "log-icon", "!"), make("span", "log-label", "Lỗi flow"), make("span", "log-status error", "error"));
      banner.append(title, make("div", "log-detail", run.error));
      list.append(banner);
    } else {
      list.append(make("div", "empty-log", "Không có sự kiện bước trong lần chạy này."));
    }
    return;
  }
  entries.forEach((entry, index) => {
    const stepLabel = specs[entry.type]?.label || entry.type || "bước";
    const icon = specs[entry.type]?.icon || "•";
    if (view === "json") {
      const item = make("div", `log-entry log-json ${entry.status || ""}`);
      const head = make("div", "log-json-head");
      head.append(
        make("span", "log-json-index", `#${index + 1}`),
        make("span", "", stepLabel),
        make("span", `log-status ${entry.status || ""}`, entry.status || "—")
      );
      const pre = make("pre", "log-json-body");
      try {
        pre.textContent = JSON.stringify({
          index: entry.index ?? index,
          stepId: entry.stepId,
          type: entry.type,
          status: entry.status,
          result: entry.result,
          error: entry.error || null,
          variablesAfter: entry.variablesAfter,
          loopData: entry.loopData,
          loop: entry.loop,
          input: entry.input
        }, null, 2);
      } catch { pre.textContent = String(entry.error || entry.result || ""); }
      item.append(head, pre);
      list.append(item);
      return;
    }
    const item = make("div", `log-entry log-user ${entry.status || ""}`);
    const title = make("div", "log-title");
    title.append(
      make("span", "log-icon", icon),
      make("span", "log-label", stepLabel),
      make("span", `log-status ${entry.status || ""}`, entry.status || "—")
    );
    item.append(title);
    const detail = formatLogDetail(entry);
    if (detail && detail !== "—") item.append(make("div", "log-detail", detail.slice(0, 800)));
    if (entry.startedAt) item.append(make("div", "log-meta", formatDateTime(entry.startedAt)));
    list.append(item);
  });
}
async function refreshExtensions() {
  const data = await api("/api/extensions");
  state.extensions = data.extensions || [];
  state.assignments = data.assignments || {};
  const tbody = $("extensions-table").querySelector("tbody"); tbody.replaceChildren();
  for (const ext of state.extensions) {
    const tr = make("tr");
    const del = make("button", "icon-button", "×"); del.type = "button";
    del.onclick = async () => { await api(`/api/extensions/${ext.id}`, { method: "DELETE" }); refreshExtensions(); };
    const assign = make("button", "icon-button", "⇢"); assign.type = "button"; assign.title = "Gán vào profile";
    assign.onclick = async () => {
      const profile = prompt("Gán extension này vào profile nào?", state.profiles[0]?.name || "");
      if (!profile) return;
      const current = await api(`/api/extensions/profile/${encodeURIComponent(profile)}`);
      const ids = [...new Set([...(current.extensions || []).map(item => item.id), ext.id])];
      const result = await api("/api/extensions/assign", { method: "POST", body: { profile, extensionIds: ids } });
      showToast(`Đã gán ${result.extensions.length} extension. Chrome args: --load-extension=${result.loadExtensionArg || "(trống)"}`);
      refreshExtensions();
    };
    const tdAct = make("div", "row-actions"); tdAct.append(assign, del);
    const tdA = make("td"); tdA.append(tdAct);
    const usedBy = Object.entries(state.assignments).filter(([, ids]) => (ids || []).includes(ext.id)).map(([name]) => name).join(", ") || "—";
    tr.append(
      make("td", "", ext.name),
      make("td", "", ext.path),
      make("td", "", `${ext.notes || ""} · profiles: ${usedBy}`),
      make("td", "muted", formatDateTime(ext.createdAt)),
      tdA
    );
    tbody.append(tr);
  }
}
async function loadSettings() {
  const data = await api("/api/settings");
  const form = $("settings-form");
  form.chromeExecutablePath.value = data.chromeExecutablePath || "";
  form.concurrency.value = data.concurrency || 2;
  form.defaultHeadless.checked = Boolean(data.defaultHeadless);
  form.defaultTurnstile.checked = Boolean(data.defaultTurnstile);
  if (form.autoRecoverCrash) form.autoRecoverCrash.checked = Boolean(data.autoRecoverCrash);
  if (form.telegramBotToken) form.telegramBotToken.value = data.hasTelegramBotToken ? "••••••••" : "";
  if (form.telegramChatId) form.telegramChatId.value = data.telegramChatId || "";
  if (form.discordWebhookUrl) form.discordWebhookUrl.value = data.discordWebhookUrl || "";
  if (form.webhookUrl) form.webhookUrl.value = data.webhookUrl || "";
  if (form.notifyOnSuccess) form.notifyOnSuccess.checked = Boolean(data.notifyOnSuccess);
  if (form.notifyOnError) form.notifyOnError.checked = data.notifyOnError !== false;
  if (form.notifyOnCrash) form.notifyOnCrash.checked = data.notifyOnCrash !== false;
  $("settings-hint").textContent = "Chế độ Web Standalone · Local Chrome (puppeteer-real-browser + anti-detect v3.0).";
  refreshVaultStatus().catch(() => {});
}

async function refreshVaultStatus() {
  const el = $("vault-status-text");
  if (!el) return;
  try {
    const st = await api("/api/security/vault-status");
    const src = st.source === "env" ? "Biến môi trường AUTOFLOW_ENCRYPTION_KEY" : "File khóa data/.autoflow.key (0600)";
    el.textContent = `AES-256-GCM đang bật (${src}) · Đã mã hoá: ${st.totalEncrypted} trường · Chưa mã hoá (cũ): ${st.totalPlaintext} trường.`;
  } catch (err) {
    el.textContent = `Không đọc được trạng thái Vault: ${err.message}`;
  }
}

async function openWebhookDialog(hook = null) {
  if (!state.flows.length) await loadFlows();
  if (!crawlerState.list.length) {
    try { crawlerState.list = (await api("/api/crawlers")).crawlers || []; } catch {}
  }
  const flowOpts = state.flows.map(f => ({ value: f.id, label: f.name || f.id }));
  const crawlOpts = crawlerState.list.map(c => ({ value: c.id, label: c.name || c.id }));
  const editing = Boolean(hook?.id);
  const initialType = hook?.targetType === "crawler" || (!flowOpts.length && crawlOpts.length) ? "crawler" : "flow";
  await openFormDialog(editing ? "Sửa Webhook Trigger" : "Tạo Webhook Trigger", [
    { name: "name", label: "Tên webhook", value: hook?.name || "Trigger mới" },
    { name: "slug", label: "Slug URL (/api/hooks/<slug>)", value: hook?.slug || "", placeholder: "để trống để tự sinh" },
    { name: "targetType", label: "Loại đích", type: "select", value: initialType, options: [{ value: "flow", label: "Workflow" }, { value: "crawler", label: "Crawler" }] },
    { name: "flowId", label: "Workflow đích", type: "select", value: (hook?.targetType === "flow" ? hook.targetId : "") || flowOpts[0]?.value || "", options: flowOpts.length ? flowOpts : [{ value: "", label: "(Chưa có workflow)" }] },
    { name: "crawlerId", label: "Crawler đích", type: "select", value: (hook?.targetType === "crawler" ? hook.targetId : "") || crawlOpts[0]?.value || "", options: crawlOpts.length ? crawlOpts : [{ value: "", label: "(Chưa có crawler)" }] },
    { name: "profiles", label: "Profiles mặc định (cách nhau dấu phẩy)", value: (hook?.profiles || ["default"]).join(", "), placeholder: "default" },
    { name: "waitForResult", label: "Chờ chạy xong rồi trả JSON kết quả (tối đa 60s)", type: "checkbox", value: Boolean(hook?.waitForResult) },
    { name: "closeProfileAfter", label: "Đóng profile sau khi chạy xong", type: "checkbox", value: Boolean(hook?.closeProfileAfter) },
    { name: "enabled", label: "Đang bật", type: "checkbox", value: hook ? hook.enabled !== false : true }
  ], async body => {
    const targetType = body.targetType === "crawler" ? "crawler" : "flow";
    const targetId = targetType === "crawler" ? body.crawlerId : body.flowId;
    if (!targetId) throw new Error("Chọn Workflow hoặc Crawler đích");
    const payload = {
      name: body.name,
      slug: body.slug,
      targetType,
      targetId,
      profiles: String(body.profiles || "default").split(",").map(s => s.trim()).filter(Boolean),
      waitForResult: Boolean(body.waitForResult),
      closeProfileAfter: Boolean(body.closeProfileAfter),
      enabled: Boolean(body.enabled)
    };
    const saved = editing
      ? await api(`/api/webhooks/${hook.id}`, { method: "PUT", body: payload })
      : await api("/api/webhooks", { method: "POST", body: payload });
    showToast(saved.secret ? `Đã tạo webhook! Secret: ${saved.secret}` : "Đã cập nhật webhook");
    refreshWebhooks();
  });
  const form = $("form-dialog-body");
  const typeSel = form.querySelector('select[name="targetType"]');
  const fWrap = form.querySelector('select[name="flowId"]')?.closest("label");
  const cWrap = form.querySelector('select[name="crawlerId"]')?.closest("label");
  const sync = () => {
    const isC = typeSel?.value === "crawler";
    if (fWrap) fWrap.hidden = isC;
    if (cWrap) cWrap.hidden = !isC;
  };
  if (typeSel) { typeSel.onchange = sync; sync(); }
}

async function refreshWebhooks() {
  const tbody = $("webhooks-table")?.querySelector("tbody");
  if (!tbody) return;
  const base = `${location.protocol}//${location.host}`;
  const data = await api("/api/webhooks");
  const list = data.webhooks || [];
  tbody.replaceChildren();
  if (!list.length) {
    const tr = make("tr");
    const td = make("td", "muted", "Chưa có Webhook Trigger nào. Bấm ＋ Tạo Webhook để kích hoạt flow từ ngoài.");
    td.colSpan = 6;
    tr.append(td);
    tbody.append(tr);
    return;
  }
  for (const h of list) {
    const tr = make("tr");
    const actions = make("div", "row-actions");
    const mkBtn = (label, title, fn) => {
      const b = make("button", "icon-button", label);
      b.type = "button"; b.title = title;
      b.onclick = () => fn().catch(e => showToast(e.message, true));
      return b;
    };
    actions.append(
      mkBtn("📋", "Copy lệnh cURL (kèm secret)", async () => {
        const full = await api(`/api/webhooks/${h.id}?reveal=1`);
        const cmd = `curl -X POST '${base}/api/hooks/${h.slug}' -H 'Content-Type: application/json' -H 'X-AutoFlow-Secret: ${full.secret}' -d '{"variables":{"source":"webhook"}}'`;
        await navigator.clipboard?.writeText(cmd).catch(() => {});
        showToast(`Đã copy cURL cho /api/hooks/${h.slug}`);
      }),
      mkBtn("🔑", "Xoay khóa bí mật (Rotate Secret)", async () => {
        if (!confirm(`Xoay secret cho webhook "${h.name}"? Secret cũ sẽ mất hiệu lực.`)) return;
        const rot = await api(`/api/webhooks/${h.id}/rotate-secret`, { method: "POST" });
        await navigator.clipboard?.writeText(rot.secret || "").catch(() => {});
        showToast(`Đã xoay secret mới (đã copy): ${rot.secretMasked}`);
        refreshWebhooks();
      }),
      mkBtn("✎", "Sửa webhook", () => openWebhookDialog(h)),
      mkBtn("×", "Xóa webhook", async () => {
        if (!confirm(`Xóa webhook "${h.name}"?`)) return;
        await api(`/api/webhooks/${h.id}`, { method: "DELETE" });
        refreshWebhooks();
      })
    );
    const tdAct = make("td"); tdAct.append(actions);
    tr.append(
      make("td", "", h.name),
      make("td", "", `/api/hooks/${h.slug}`),
      make("td", "", `${h.targetType === "crawler" ? "Crawler" : "Flow"} · ${h.targetId.slice(0, 12)}`),
      make("td", "", `${h.enabled ? "Bật" : "Tắt"}${h.waitForResult ? " · Sync" : " · Async"}`),
      make("td", "", `${h.triggerCount || 0}${h.lastStatus ? ` (${h.lastStatus})` : ""}`),
      tdAct
    );
    tbody.append(tr);
  }
}

const DEVELOPER_ENDPOINTS = [
  ["GET", "/api/v2/status", "Trạng thái service"],
  ["GET", "/api/v2/profiles", "Danh sách profile"],
  ["POST", "/api/v2/profiles", "Tạo profile"],
  ["GET", "/api/v2/profiles/{id}", "Chi tiết profile"],
  ["POST", "/api/v2/profiles/{id}/start", "Mở browser"],
  ["POST", "/api/v2/profiles/{id}/stop", "Dừng browser"],
  ["GET", "/api/v2/profiles/{id}/social-accounts", "Social accounts của profile"],
  ["PUT", "/api/v2/profiles/{id}/social-accounts", "Ghi đè social accounts"],
  ["PATCH", "/api/v2/profiles/{id}/social-accounts/{type}", "Cập nhật 1 loại (gmail/facebook/…)"],
  ["GET", "/api/v2/social-account-types", "Loại + status + biến flow"],
  ["GET", "/api/v2/scripts", "Danh sách workflow/script"],
  ["POST", "/api/v2/scripts/{id}/run", "Chạy script"],
  ["POST", "/api/v2/scripts/{id}/stop", "Dừng script"],
  ["GET", "/api/v2/scripts/{id}/status", "Trạng thái script"],
  ["GET", "/api/v2/groups", "Nhóm profile"],
  ["GET", "/api/v2/browser-versions", "Engine / browser"],
  ["GET", "/api-docs", "Tài liệu HTML"]
];

async function refreshDeveloper() {
  const base = `${location.protocol}//${location.host}`;
  if ($("developer-base")) $("developer-base").textContent = base;
  const tbody = $("developer-endpoints")?.querySelector("tbody");
  if (tbody) {
    tbody.replaceChildren();
    for (const [method, path, desc] of DEVELOPER_ENDPOINTS) {
      const tr = make("tr");
      tr.append(make("td", "", method), make("td", "", path), make("td", "", desc));
      tbody.append(tr);
    }
  }
  if ($("developer-curl")) {
    $("developer-curl").textContent = [
      `curl -s ${base}/api/v2/status`,
      `curl -s ${base}/api/v2/profiles`,
      `curl -s ${base}/api/v2/profiles/Demo/social-accounts`,
      `curl -s -X PATCH ${base}/api/v2/profiles/Demo/social-accounts/facebook -H 'Content-Type: application/json' -d '{"status":"created","email":"a@b.c"}'`,
      `curl -s -X POST ${base}/api/v2/scripts/SCRIPT_ID/run -H 'Content-Type: application/json' -d '{"profile":"Demo"}'`
    ].join("\n");
  }
  try {
    const status = await api("/api/v2/status");
    const scripts = await api("/api/v2/scripts");
    const count = (scripts.data || scripts.scripts || []).length;
    $("developer-status").textContent = `OK · ${status.status || "running"} · ${count} script · ${status.runs || 0} run đang chạy`;
  } catch (error) {
    $("developer-status").textContent = `Lỗi: ${error.message}`;
  }
  refreshWebhooks().catch(() => {});
}

/* -------- Workflow list + canvas -------- */
async function loadFlows() {
  const data = await api("/api/flows");
  state.flows = data.flows || [];
  return state.flows;
}

async function loadFlowsList() {
  await loadFlows();
  renderFlowsTable();
}

function renderFlowsTable() {
  const tbody = $("flows-table")?.querySelector("tbody");
  const empty = $("flows-empty");
  if (!tbody) return;
  tbody.replaceChildren();
  const query = ($("flow-search")?.value || "").toLocaleLowerCase("vi");
  const labelFilter = ($("flow-label-filter")?.value || "").trim();
  const rows = state.flows.filter(flow => {
    const labels = normalizeFlowLabels(flow.socialLabels || flow.labels);
    if (labelFilter === "none") {
      if (labels.length) return false;
    } else if (labelFilter && !labels.includes(labelFilter)) {
      return false;
    }
    if (!query) return true;
    const hay = [
      flow.name,
      flow.description || "",
      ...labels.map(id => SOCIAL_TYPES.find(t => t.id === id)?.label || id)
    ].join(" ").toLocaleLowerCase("vi");
    return hay.includes(query);
  });
  if (empty) empty.hidden = rows.length > 0;
  for (const flow of rows) {
    const tr = make("tr");
    tr.style.cursor = "pointer";
    tr.onclick = () => navigate(`/workflows/${flow.id}`);
    const open = make("button", "button button-outline", "Mở"); open.type = "button";
    open.onclick = event => { event.stopPropagation(); navigate(`/workflows/${flow.id}`); };
    const exp = make("button", "button button-ghost", "Xuất"); exp.type = "button"; exp.title = "Xuất JSON";
    exp.onclick = event => {
      event.stopPropagation();
      exportFlowById(flow.id, flow.name).catch(error => showToast(error.message, true));
    };
    const del = make("button", "icon-button", "×"); del.type = "button"; del.title = "Xóa";
    del.onclick = async event => {
      event.stopPropagation();
      if (!confirm(`Xóa flow “${flow.name}”?`)) return;
      await api(`/api/flows/${flow.id}`, { method: "DELETE" });
      showToast("Đã xóa flow");
      await loadFlowsList();
    };
    const actions = make("div", "row-actions"); actions.append(open, exp, del);
    const tdAct = make("td"); tdAct.append(actions);
    const tdLabels = make("td");
    tdLabels.append(renderFlowLabelChips(flow.socialLabels || flow.labels));
    tr.append(
      make("td", "", flow.name),
      tdLabels,
      make("td", "", flow.description || "—"),
      make("td", "", String(flow.steps?.length || 0)),
      make("td", "", flow.id ? flow.id.slice(0, 8) : "—"),
      make("td", "muted", formatDateTime(flow.createdAt)),
      tdAct
    );
    tbody.append(tr);
  }
}

async function openEditorRoute(flowId) {
  await loadFlows();
  if (flowId === "new") {
    selectFlow(freshFlow(), false);
    centerCanvasOnFlow();
    return;
  }
  const found = state.flows.find(flow => flow.id === flowId);
  if (!found) {
    showToast("Không tìm thấy flow", true);
    return navigate("/workflows", { replace: true });
  }
  selectFlow(found, false);
  centerCanvasOnFlow();
}

function selectFlow(flow, ask = true) {
  if (ask && state.dirty && !confirm("Bỏ thay đổi chưa lưu?")) return false;
  state.flow = clone(flow); state.dirty = false; state.selectedStepId = null;
  if (!state.flow.variables || typeof state.flow.variables !== "object") state.flow.variables = {};
  state.flow.socialLabels = normalizeFlowLabels(state.flow.socialLabels || state.flow.labels);
  if ($("breadcrumb-name")) $("breadcrumb-name").textContent = state.flow.name;
  if ($("flow-name")) $("flow-name").value = state.flow.name;
  if ($("flow-description")) $("flow-description").value = state.flow.description || "";
  if ($("flow-variables")) $("flow-variables").value = JSON.stringify(state.flow.variables || {}, null, 2);
  if ($("save-state")) $("save-state").textContent = "";
  renderFlowLabelsEditor();
  if ($("view-workflows")?.classList.contains("active")) renderSteps();
  return true;
}

function syncFlowVariablesFromEditor() {
  try {
    const parsed = JSON.parse($("flow-variables").value || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Biến phải là object JSON");
    state.flow.variables = parsed;
  } catch (error) {
    throw new Error(`Biến flow không hợp lệ: ${error.message}`);
  }
}

async function saveFlow() {
  state.flow.name = $("flow-name").value.trim() || "Flow mới";
  state.flow.description = $("flow-description").value;
  state.flow.socialLabels = normalizeFlowLabels(state.flow.socialLabels);
  syncFlowVariablesFromEditor();
  const wasNew = !state.flow.id;
  const saved = state.flow.id
    ? await api(`/api/flows/${state.flow.id}`, { method: "PUT", body: state.flow })
    : await api("/api/flows", { method: "POST", body: state.flow });
  state.flow = saved; state.dirty = false; $("save-state").textContent = "Đã lưu";
  await loadFlows();
  selectFlow(saved, false);
  if (wasNew) navigate(`/workflows/${saved.id}`, { replace: true });
  showToast("Đã lưu flow");
}

function layoutPosition(index, origin = { x: CANVAS_CENTER.x - NODE_WIDTH / 2, y: CANVAS_CENTER.y - 60 }, columns = 3) {
  const col = index % columns, row = Math.floor(index / columns);
  return { x: Math.round(origin.x + col * 320), y: Math.round(origin.y + row * 140) };
}
function canvasViewportCenter() {
  const canvas = $("flow-canvas");
  if (!canvas || !canvas.clientWidth || !canvas.clientHeight) return { ...CANVAS_CENTER };
  return {
    x: (canvas.scrollLeft + canvas.clientWidth / 2) / state.zoom,
    y: (canvas.scrollTop + canvas.clientHeight / 2) / state.zoom
  };
}
function nextNodePosition() {
  const center = canvasViewportCenter();
  const base = { x: center.x - NODE_WIDTH / 2, y: center.y - 60 };
  const occupied = state.flow?.steps || [];
  const fits = candidate => !occupied.some(step => (
    Math.abs(step.position.x - candidate.x) < NODE_WIDTH + 28
    && Math.abs(step.position.y - candidate.y) < 138
  ));
  for (let radius = 0; radius <= 12; radius += 1) {
    for (let row = -radius; row <= radius; row += 1) {
      for (let col = -radius; col <= radius; col += 1) {
        if (radius && Math.abs(row) !== radius && Math.abs(col) !== radius) continue;
        const candidate = {
          x: Math.max(40, Math.min(MAX_NODE_COORDINATE, Math.round(base.x + col * (NODE_WIDTH + 34)))),
          y: Math.max(40, Math.min(MAX_NODE_COORDINATE, Math.round(base.y + row * 150)))
        };
        if (fits(candidate)) return candidate;
      }
    }
  }
  return base;
}
function flowContentCenter() {
  const points = [];
  for (const step of state.flow?.steps || []) points.push({ x: step.position.x + NODE_WIDTH / 2, y: step.position.y + 60 });
  const terminals = state.flow?.terminalPositions;
  if (terminals?.start) points.push({ x: terminals.start.x + 100, y: terminals.start.y + 28 });
  if (terminals?.end) points.push({ x: terminals.end.x + 100, y: terminals.end.y + 28 });
  if (!points.length) return { ...CANVAS_CENTER };
  return {
    x: (Math.min(...points.map(point => point.x)) + Math.max(...points.map(point => point.x))) / 2,
    y: (Math.min(...points.map(point => point.y)) + Math.max(...points.map(point => point.y))) / 2
  };
}
function centerCanvasOnFlow() {
  requestAnimationFrame(() => {
    updateSurfaceGeometry();
    const canvas = $("flow-canvas");
    if (!canvas) return;
    const center = flowContentCenter();
    canvas.scrollLeft = Math.max(0, center.x * state.zoom - canvas.clientWidth / 2);
    canvas.scrollTop = Math.max(0, center.y * state.zoom - canvas.clientHeight / 2);
  });
}
function ensurePositions() {
  state.flow.steps.forEach((step, index) => { if (!step.position) step.position = layoutPosition(index); });
}
function ensureConnections() {
  if (!Array.isArray(state.flow.connections)) {
    const ids = ["start", ...state.flow.steps.map(s => s.id), "end"];
    state.flow.connections = ids.slice(0, -1).map((from, i) => ({ from, to: ids[i + 1], handle: "out" }));
  } else {
    state.flow.connections = state.flow.connections.map(c => ({ from: c.from, to: c.to, handle: c.handle || "out" }));
  }
}
function ensureTerminalPositions() {
  if (!state.flow.terminalPositions) state.flow.terminalPositions = {
    start: { x: CANVAS_CENTER.x - 420, y: CANVAS_CENTER.y - 25 },
    end: { x: CANVAS_CENTER.x + 220, y: CANVAS_CENTER.y - 25 }
  };
}
function clearDropTargets() {
  document.body.classList.remove("is-dragging-node");
  $("flow-canvas")?.classList.remove("palette-drop-active");
}
function addStepAt(type, index, position) {
  const step = { id: crypto.randomUUID(), type, ...clone(defaults[type]), position: position || nextNodePosition() };
  state.flow.steps.splice(index, 0, step); selectStep(step.id, { renderCanvas: false }); markDirty(); renderSteps();
}
function stepSummary(step) {
  if (step.type === "blocks_group") {
    const n = Array.isArray(step.blocks) ? step.blocks.length : 0;
    return `${step.name || "Nhóm"} · ${n} bước`;
  }
  if ((step.type === "conditions" || step.type === "while_loop") && Array.isArray(step.rules) && step.rules.length) {
    return rulesSummary(step.rules, step.match || "all");
  }
  if (step.url) return step.url; if (step.path) return step.path; if (step.selector) return step.selector;
  if (step.expression) return step.expression; if (step.code) return step.code.split("\n")[0].slice(0, 60); if (step.message) return step.message;
  if (step.variable) return step.variable; if (step.source) return step.source;
  if (step.mode) return step.mode; if (step.key) return step.key;
  if (step.milliseconds != null) return `${step.milliseconds} ms`;
  return specs[step.type]?.label || step.type;
}
function refreshStepSummaries(step) {
  const text = stepSummary(step);
  document.querySelector(`.step-card.flow-node[data-step-id="${CSS.escape(step.id)}"] .node-summary`)?.replaceChildren(document.createTextNode(text));
  $("node-inspector")?.querySelector(".inspector-meta small")?.replaceChildren(document.createTextNode(text || specs[step.type]?.category || ""));
}

function syncRulesExpression(step) {
  if (!Array.isArray(step.rules) || !step.rules.length) return;
  if (!step.match) step.match = "all";
  step.expression = rulesToExpr(step.rules, step.match) || step.expression || "true";
}

function rulesField(step, { locked = false } = {}) {
  if (!Array.isArray(step.rules)) step.rules = [];
  if (!step.match) step.match = "all";
  const wrap = make("div", "field wide rules-field");
  wrap.append(make("label", "", step.type === "while_loop" ? "Lặp khi thỏa điều kiện" : "So sánh điều kiện"));
  wrap.append(make("p", "rules-hint", "Chọn biến / giá trị · toán tử · giá trị đối chiếu. Không cần viết JS."));

  const matchRow = make("div", "rules-match");
  for (const [value, text] of [["all", "Thỏa tất cả (VÀ)"], ["any", "Thỏa một (HOẶC)"]]) {
    const btn = make("button", `button button-ghost rules-match-btn${step.match === value ? " is-active" : ""}`, text);
    btn.type = "button";
    btn.disabled = locked;
    btn.onclick = () => {
      step.match = value;
      for (const rule of step.rules) rule.join = value === "any" ? "or" : "and";
      syncRulesExpression(step);
      markDirty();
      renderInspector();
    };
    matchRow.append(btn);
  }
  wrap.append(matchRow);

  const list = make("div", "rules-list");
  const renderRules = () => {
    list.replaceChildren();
    if (!step.rules.length) {
      list.append(make("div", "rules-empty", "Chưa có điều kiện. Bấm «Thêm điều kiện»."));
      return;
    }
    step.rules.forEach((rule, index) => {
      const row = make("div", "rule-row rule-row-v2");
      if (index > 0) {
        row.append(make("div", "rule-join-badge", step.match === "any" ? "HOẶC" : "VÀ"));
      }
      const left = document.createElement("input");
      left.className = "rule-left";
      left.placeholder = "{{variables.ten}} hoặc giá trị";
      left.value = rule.left || "";
      left.disabled = locked;
      left.oninput = () => { rule.left = left.value; syncRulesExpression(step); markDirty(); refreshStepSummaries(step); };
      const op = document.createElement("select");
      op.className = "rule-op";
      op.disabled = locked;
      for (const optMeta of RULE_OP_OPTIONS) {
        const opt = document.createElement("option");
        opt.value = optMeta.value;
        opt.textContent = optMeta.label;
        if ((rule.op || "==") === optMeta.value) opt.selected = true;
        op.append(opt);
      }
      const right = document.createElement("input");
      right.className = "rule-right";
      right.placeholder = "Giá trị so sánh";
      right.value = rule.right || "";
      right.disabled = locked;
      const syncRightVisibility = () => {
        right.hidden = UNARY_RULE_OPS.has(op.value);
        rightWrap.hidden = right.hidden;
        if (right.hidden) rule.right = "";
      };
      op.onchange = () => {
        rule.op = op.value;
        syncRightVisibility();
        syncRulesExpression(step);
        markDirty();
        refreshStepSummaries(step);
      };
      right.oninput = () => { rule.right = right.value; syncRulesExpression(step); markDirty(); refreshStepSummaries(step); };
      const leftWrap = make("div", "field has-var-suggest rule-field");
      leftWrap.append(left);
      const rightWrap = make("div", "field has-var-suggest rule-field rule-right-wrap");
      rightWrap.append(right);
      syncRightVisibility();
      if (!locked) {
        attachVarSuggest(left, "expression");
        attachVarSuggest(right, "value");
      }
      const remove = make("button", "icon-button rule-remove", "×");
      remove.type = "button";
      remove.title = "Xóa điều kiện";
      remove.disabled = locked;
      remove.onclick = () => {
        step.rules.splice(index, 1);
        syncRulesExpression(step);
        markDirty();
        renderInspector();
      };
      const cols = make("div", "rule-cols");
      cols.append(leftWrap, remove, op, rightWrap);
      row.append(cols);
      list.append(row);
    });
  };
  renderRules();

  const add = make("button", "button button-outline rules-add", "＋ Thêm điều kiện");
  add.type = "button";
  add.disabled = locked;
  add.onclick = () => {
    step.rules.push({
      left: "{{variables.x}}",
      op: "==",
      right: "",
      join: step.match === "any" ? "or" : "and"
    });
    syncRulesExpression(step);
    markDirty();
    renderInspector();
  };
  wrap.append(list, add);

  const advanced = make("details", "rules-advanced");
  if (step._showAdvancedExpr) advanced.open = true;
  const summary = make("summary", "", "Nâng cao · biểu thức thủ công (tuỳ chọn)");
  advanced.append(summary);
  const advHint = make("p", "rules-hint", "Chỉ dùng khi rules không đủ. Nếu có rules ở trên, runtime ưu tiên rules.");
  const expr = make("textarea", "input");
  expr.rows = 3;
  expr.placeholder = "{{variables.i}} < 3 && {{variables.ok}}";
  expr.value = step.expression || "";
  expr.disabled = locked;
  expr.oninput = () => {
    step.expression = expr.value;
    markDirty();
    refreshStepSummaries(step);
  };
  advanced.ontoggle = () => { step._showAdvancedExpr = advanced.open; };
  advanced.append(advHint, expr);
  wrap.append(advanced);
  return wrap;
}

const GROUP_NEST_FORBIDDEN = new Set([
  "blocks_group", "block_package", "conditions", "element_exists", "browser_request",
  "while_loop", "repeat_task", "loop_data", "loop_elements", "loop_breakpoint",
  "execute_workflow", "end_flow", "wait_connections"
]);

function nestableTypes() {
  return Object.keys(specs).filter(type => !GROUP_NEST_FORBIDDEN.has(type));
}

function blocksField(step, { locked = false } = {}) {
  if (!Array.isArray(step.blocks)) step.blocks = [];
  if (state.selectedChildId && !step.blocks.some(b => b.id === state.selectedChildId)) {
    state.selectedChildId = null;
  }
  const wrap = make("div", "field wide blocks-field");
  wrap.append(make("label", "", "Bước trong nhóm (chạy tuần tự)"));
  const list = make("div", "blocks-list");
  step.blocks.forEach((child, index) => {
    const row = make("div", `block-row${state.selectedChildId === child.id ? " selected" : ""}`);
    const childSpec = specs[child.type];
    const title = make("button", "block-row-main");
    title.type = "button";
    title.disabled = locked;
    title.append(
      make("span", "block-row-index", String(index + 1).padStart(2, "0")),
      make("span", "block-row-icon", childSpec?.icon || "?"),
      make("span", "block-row-label", childSpec?.label || child.type)
    );
    title.onclick = () => {
      state.selectedChildId = child.id;
      renderInspector();
    };
    const actions = make("div", "block-row-actions");
    const up = make("button", "icon-button", "↑");
    up.type = "button"; up.title = "Lên"; up.disabled = locked || index === 0;
    up.onclick = () => {
      const tmp = step.blocks[index - 1];
      step.blocks[index - 1] = child;
      step.blocks[index] = tmp;
      markDirty(); renderInspector(); refreshStepSummaries(step);
    };
    const down = make("button", "icon-button", "↓");
    down.type = "button"; down.title = "Xuống"; down.disabled = locked || index === step.blocks.length - 1;
    down.onclick = () => {
      const tmp = step.blocks[index + 1];
      step.blocks[index + 1] = child;
      step.blocks[index] = tmp;
      markDirty(); renderInspector(); refreshStepSummaries(step);
    };
    const remove = make("button", "icon-button", "×");
    remove.type = "button"; remove.title = "Xóa"; remove.disabled = locked;
    remove.onclick = () => {
      step.blocks.splice(index, 1);
      if (state.selectedChildId === child.id) state.selectedChildId = null;
      markDirty(); renderInspector(); refreshStepSummaries(step);
    };
    actions.append(up, down, remove);
    row.append(title, actions);
    list.append(row);
  });
  if (!step.blocks.length) list.append(make("div", "blocks-empty", "Chưa có bước con. Thêm bên dưới."));
  wrap.append(list);

  const addRow = make("div", "blocks-add-row");
  const select = document.createElement("select");
  select.disabled = locked;
  for (const type of nestableTypes()) {
    const opt = document.createElement("option");
    opt.value = type;
    opt.textContent = specs[type].label;
    select.append(opt);
  }
  const addBtn = make("button", "button button-outline", "Thêm bước");
  addBtn.type = "button"; addBtn.disabled = locked;
  addBtn.onclick = () => {
    const type = select.value;
    const child = { id: crypto.randomUUID(), type, ...clone(defaults[type] || {}) };
    delete child.position;
    step.blocks.push(child);
    state.selectedChildId = child.id;
    markDirty(); renderInspector(); refreshStepSummaries(step);
  };
  addRow.append(select, addBtn);
  wrap.append(addRow);

  const child = step.blocks.find(b => b.id === state.selectedChildId);
  if (child) {
    const childSpec = specs[child.type];
    const nested = make("div", "nested-inspector");
    nested.append(make("div", "inspector-section-title", `Cấu hình: ${childSpec?.label || child.type}`));
    for (const fieldName of (childSpec?.fields || [])) {
      if (fieldName === "blocks" || fieldName === "rules") continue;
      if (!fieldVisible(child, fieldName)) continue;
      nested.append(field(child, fieldName, { locked, rootStep: step }));
    }
    wrap.append(nested);
  }
  return wrap;
}

const VAR_SUGGEST_SKIP = new Set([
  "findBy", "waitForNavigation", "selectOption", "mode", "order", "format", "action", "driveAction",
  "sheetAction", "insertAt", "parseMode", "windowState", "deviceModel", "stateAction", "tabMode",
  "sameSite", "charset", "flags", "loadMoreAction"
]);
const VAR_NAME_FIELDS = new Set(["variableName", "variable", "output", "itemVariable", "loopId", "dataColumn", "storageTable"]);

function collectVarSuggestions() {
  const items = [];
  const seen = new Set();
  const push = (value, label, group) => {
    if (!value || seen.has(value)) return;
    seen.add(value);
    items.push({ value, label: label || value, group });
  };

  let flowVars = {};
  try { flowVars = JSON.parse($("flow-variables")?.value || "{}"); } catch { flowVars = state.flow?.variables || {}; }
  for (const key of Object.keys(flowVars || {})) {
    push(`{{variables.${key}}}`, `variables.${key}`, "Biến flow");
    push(key, key, "Tên biến");
  }

  for (const step of state.flow?.steps || []) {
    const assigned = step.variableName || step.variable;
    if (assigned && (step.assignVariable !== false || ["set_variable", "increase_variable", "slice_variable", "regex_variable"].includes(step.type))) {
      push(`{{variables.${assigned}}}`, `variables.${assigned}`, "Từ node");
      push(assigned, assigned, "Tên biến");
    }
    if (step.itemVariable) {
      push(`{{variables.${step.itemVariable}}}`, `variables.${step.itemVariable}`, "Vòng lặp");
      push(`{{variables.${step.itemVariable}.text}}`, `variables.${step.itemVariable}.text`, "Vòng lặp");
      push(`{{variables.${step.itemVariable}.selector}}`, `variables.${step.itemVariable}.selector`, "Vòng lặp");
    }
    if (step.loopId && ["while_loop", "repeat_task", "loop_data", "loop_elements"].includes(step.type)) {
      push(`{{loopData.${step.loopId}}}`, `loopData.${step.loopId}`, "Loop data");
      push(`{{loopData.${step.loopId}.data}}`, `loopData.${step.loopId}.data`, "Loop data");
      push(`{{loopData.${step.loopId}.$index}}`, `loopData.${step.loopId}.$index`, "Loop data");
      push(step.loopId, step.loopId, "Loop ID");
    }
  }

  for (const table of state.tables || []) {
    const name = table.name || table.id;
    if (!name) continue;
    push(`{{storage.${name}}}`, `storage.${name}`, "Storage");
    push(`{{table.${name}}}`, `table.${name}`, "Storage (alias table)");
  }

  push("{{loop.index}}", "loop.index", "Hệ thống");
  push("{{profile}}", "profile", "Hệ thống");
  for (const field of ["email", "full_name", "password", "birthday", "note"]) {
    push(`{{common.${field}}}`, `common.${field}`, "Thông tin chung");
  }
  for (const type of SOCIAL_TYPES) {
    for (const field of ["status", "username", "password", "detail", "note", "email", "full_name", "birthday"]) {
      push(`{{social.${type.id}.${field}}}`, `social.${type.id}.${field}`, "Social account");
    }
  }
  push("{{$date('dd/MM/yyyy')}}", "$date('dd/MM/yyyy')", "Hàm");
  push("{{$randint(1, 100)}}", "$randint(1, 100)", "Hàm");
  push("{{$randData('?l?l?l?d?d')}}", "$randData('?l?l?l?d?d')", "Hàm");
  push("{{$getLength(variables.list)}}", "$getLength(variables.list)", "Hàm");
  return items;
}

function hideVarSuggest() {
  document.querySelectorAll(".var-suggest").forEach(el => el.remove());
}

function attachVarSuggest(input, fieldName) {
  if (!input || input.disabled) return;
  const mode = VAR_NAME_FIELDS.has(fieldName) ? "name" : "expr";
  let activeIndex = -1;

  const ensureMenu = () => {
    let menu = input.parentElement?.querySelector(".var-suggest");
    if (!menu) {
      menu = make("div", "var-suggest");
      menu.hidden = true;
      input.parentElement?.append(menu);
    }
    return menu;
  };

  const filterItems = query => {
    const all = collectVarSuggestions().filter(item => {
      if (mode === "name") return !String(item.value).includes("{{");
      return String(item.value).includes("{{") || String(item.value).startsWith("$");
    });
    const q = String(query || "").toLowerCase();
    if (!q) return all.slice(0, 40);
    return all.filter(item => item.label.toLowerCase().includes(q) || item.value.toLowerCase().includes(q)).slice(0, 40);
  };

  const insertAtCursor = text => {
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    const before = input.value.slice(0, start);
    const after = input.value.slice(end);
    let replaceFrom = start;
    if (mode === "expr") {
      const open = before.lastIndexOf("{{");
      if (open >= 0 && !before.slice(open).includes("}}")) replaceFrom = open;
    } else {
      const m = before.match(/([A-Za-z_][\w.]*)$/);
      if (m) replaceFrom = start - m[1].length;
    }
    input.value = `${input.value.slice(0, replaceFrom)}${text}${after}`;
    const caret = replaceFrom + text.length;
    input.setSelectionRange(caret, caret);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    hideVarSuggest();
    input.focus();
  };

  const renderMenu = items => {
    const menu = ensureMenu();
    menu.replaceChildren();
    if (!items.length) { menu.hidden = true; return; }
    let lastGroup = "";
    items.forEach((item, index) => {
      if (item.group !== lastGroup) {
        lastGroup = item.group;
        menu.append(make("div", "var-suggest-group", item.group));
      }
      const btn = make("button", `var-suggest-item${index === activeIndex ? " active" : ""}`);
      btn.type = "button";
      btn.append(make("span", "var-suggest-label", item.label), make("span", "var-suggest-value", item.value));
      btn.onmousedown = event => { event.preventDefault(); insertAtCursor(item.value); };
      menu.append(btn);
    });
    menu.hidden = false;
  };

  const updateSuggest = () => {
    const pos = input.selectionStart ?? input.value.length;
    const before = input.value.slice(0, pos);
    if (mode === "expr") {
      const open = before.lastIndexOf("{{");
      const close = before.lastIndexOf("}}");
      if (open < 0 || open < close) { hideVarSuggest(); return; }
      const partial = before.slice(open + 2);
      if (partial.includes("\n")) { hideVarSuggest(); return; }
      activeIndex = 0;
      renderMenu(filterItems(partial.trim()));
      return;
    }
    const m = before.match(/(?:^|[^\w.])([A-Za-z_][\w.]*)$/);
    if (!m) {
      if (!before.trim()) {
        activeIndex = 0;
        renderMenu(filterItems(""));
        return;
      }
      hideVarSuggest();
      return;
    }
    activeIndex = 0;
    renderMenu(filterItems(m[1]));
  };

  input.addEventListener("input", updateSuggest);
  input.addEventListener("keydown", event => {
    const menu = input.parentElement?.querySelector(".var-suggest");
    if (!menu || menu.hidden) {
      if (event.key === "{" && mode === "expr" && input.value[input.selectionStart - 1] === "{") {
        setTimeout(updateSuggest, 0);
      }
      return;
    }
    const items = [...menu.querySelectorAll(".var-suggest-item")];
    if (event.key === "ArrowDown") {
      event.preventDefault();
      activeIndex = Math.min(items.length - 1, activeIndex + 1);
      items.forEach((el, i) => el.classList.toggle("active", i === activeIndex));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      activeIndex = Math.max(0, activeIndex - 1);
      items.forEach((el, i) => el.classList.toggle("active", i === activeIndex));
    } else if (event.key === "Enter" || event.key === "Tab") {
      const chosen = items[activeIndex];
      if (chosen) {
        event.preventDefault();
        insertAtCursor(chosen.querySelector(".var-suggest-value")?.textContent || chosen.textContent);
      }
    } else if (event.key === "Escape") {
      hideVarSuggest();
    }
  });
  input.addEventListener("blur", () => setTimeout(hideVarSuggest, 150));
  input.addEventListener("focus", () => {
    if (mode === "name" || input.value.includes("{{")) setTimeout(updateSuggest, 0);
  });
}

function runFlagCard(step, name, { locked = false, rootStep = null } = {}) {
  const isDisable = name === "disableBlock";
  const on = Boolean(step[name]);
  const card = make("button", `run-flag-card ${isDisable ? "flag-disable" : "flag-debug"}${on ? " is-on" : ""}`);
  card.type = "button";
  card.disabled = locked;
  const icon = make("span", "run-flag-icon", isDisable ? "⊘" : "●");
  const text = make("div", "run-flag-text");
  text.append(
    make("strong", "", isDisable ? "Tắt block" : "Dừng khi debug"),
    make("small", "", isDisable
      ? (on ? "Đang tắt · bỏ qua khi chạy" : "Đang bật · sẽ chạy bình thường")
      : (on ? "Đang debug · dừng tại node này" : "Tắt · chạy liên tục qua node"))
  );
  const stateEl = make("span", `run-flag-state${on ? " on" : ""}`, on ? (isDisable ? "TẮT" : "DEBUG") : "OFF");
  card.append(icon, text, stateEl);
  card.onclick = () => {
    if (locked) return;
    step[name] = !Boolean(step[name]);
    markDirty();
    refreshStepSummaries(step);
    if (rootStep) refreshStepSummaries(rootStep);
    renderInspector();
    renderSteps();
  };
  return card;
}

function field(step, name, { locked = false, rootStep = null } = {}) {
  const meta = FIELD_META[name] || { label: labels[name] || name, type: "text", section: "Cấu hình" };
  if (meta.type === "rules") return rulesField(step, { locked });
  if (meta.type === "blocks") return blocksField(step, { locked });
  if (meta.type === "runFlag") return runFlagCard(step, name, { locked, rootStep });
  const wrap = make("div", `field${meta.wide || meta.type === "textarea" ? " wide" : ""}`);
  const depends = ["waitForSelector", "assignVariable", "retryConditions", "saveData", "useJson", "mode", "action", "driveAction", "sheetAction"];
  if (meta.type === "checkbox") {
    const input = document.createElement("input"); input.type = "checkbox"; input.checked = Boolean(step[name]); input.disabled = locked;
    input.onchange = () => {
      step[name] = input.checked;
      if (name === "clearValue") step.clear = input.checked;
      if (name === "variableName" || name === "assignVariable") step.variable = step.variableName || step.variable;
      markDirty(); refreshStepSummaries(step);
      if (rootStep) refreshStepSummaries(rootStep);
      if (name === "enableErrorBranch") renderSteps();
      if (depends.includes(name)) renderInspector();
    };
    const label = make("label"); label.append(input, document.createTextNode(" " + meta.label));
    wrap.classList.add("checkbox"); wrap.append(label); return wrap;
  }
  let labelText = meta.label;
  if (name === "name" && step.type === "blocks_group") labelText = "Tên nhóm";
  else if (name === "name" && step.type === "attribute") labelText = "Tên attribute";
  const label = make("label", "", labelText);
  let input;
  if (meta.type === "select") {
    input = document.createElement("select");
    let options = meta.options || [];
    if (name === "action" && step.type === "file_action") {
      options = options.filter(opt => ["list", "copy", "move", "delete", "mkdir", "append"].includes(opt.value));
    } else if (name === "action" && step.type === "zip") {
      options = options.filter(opt => ["zip", "unzip"].includes(opt.value));
    } else if (name === "mode" && step.type === "network_sniffer") {
      options = [
        { value: "start", label: "Bắt đầu ghi (start)" },
        { value: "read", label: "Đọc kết quả (read)" },
        { value: "clear", label: "Xóa buffer (clear)" },
        { value: "stop", label: "Dừng ghi (stop)" }
      ];
    } else if (name === "workflowId") {
      const currentFlowId = state.flow?.id;
      const list = (state.flows || []).filter(f => f.id !== currentFlowId);
      options = [{ value: "", label: "-- Chọn workflow con --" }, ...list.map(f => ({ value: f.id, label: `${f.name} (${f.id.slice(0, 8)})` }))];
      if (step.workflowId && !options.some(o => o.value === step.workflowId)) {
        options.push({ value: step.workflowId, label: step.workflowId });
      }
    }
    for (const opt of options) {
      const option = document.createElement("option");
      option.value = opt.value; option.textContent = opt.label;
      if (String(step[name] ?? "") === String(opt.value)) option.selected = true;
      input.append(option);
    }
  } else if (meta.type === "textarea") {
    input = make("textarea", "");
    input.rows = name === "cookiesJson" || name === "content" || name === "expression" ? 5 : 3;
  } else {
    input = make("input", "");
    if (meta.type === "number") input.type = "number";
  }
  if (meta.type !== "select") input.value = step[name] ?? "";
  input.placeholder = name === "name" && step.type === "blocks_group"
    ? "Nhóm đăng nhập"
    : (meta.placeholder || placeholders[name] || "");
  input.disabled = locked;
  const commit = () => {
    if (meta.type === "checkbox") return;
    if (meta.type === "number") {
      if (input.value === "") step[name] = name === "end" ? undefined : "";
      else step[name] = Number(input.value);
    } else step[name] = input.value;
    if (name === "variableName") step.variable = input.value;
    if (name === "clearValue") step.clear = Boolean(step.clearValue);
    markDirty(); refreshStepSummaries(step);
    if (rootStep) refreshStepSummaries(rootStep);
    if (depends.includes(name)) renderInspector();
  };
  input.oninput = commit;
  input.onchange = commit;
  wrap.append(label);
  const browseMode = pathBrowseMode(step.type, name, meta);
  if (browseMode && !locked) {
    const row = make("div", "field-path-row");
    const browseBtn = make("button", "button button-outline", "📁");
    browseBtn.type = "button";
    browseBtn.title = browseMode === "dir" ? "Chọn thư mục trong data/files" : "Chọn file trong data/files";
    browseBtn.onclick = () => {
      openFilePicker({
        mode: browseMode,
        accept: browseAcceptFor(step.type, name),
        startPath: dirnameOfRelPath(step[name] || ""),
        title: browseMode === "dir" ? "Chọn thư mục" : (step.type?.startsWith("excel") ? "Chọn file Excel" : "Chọn file")
      }).then(picked => {
        if (!picked) return;
        input.value = picked;
        commit();
      }).catch(error => showToast(error.message, true));
    };
    row.append(input, browseBtn);
    wrap.append(row);
  } else {
    wrap.append(input);
  }
  if (!locked && meta.type !== "select" && meta.type !== "number" && !VAR_SUGGEST_SKIP.has(name)) {
    wrap.classList.add("has-var-suggest");
    if (!input.placeholder || input.placeholder === placeholders[name]) {
      if (VAR_NAME_FIELDS.has(name)) input.placeholder = input.placeholder || "tên biến";
      else if (!input.placeholder.includes("{{")) input.placeholder = `${input.placeholder || "giá trị"} · gõ {{ để gợi ý`;
    }
    attachVarSuggest(input, name);
  }
  return wrap;
}

function pathBrowseMode(stepType, fieldName, meta) {
  if (!meta?.browse) return null;
  if (meta.browse === "dir") return "dir";
  if (["path", "destPath", "sourcePath", "outputZip", "zipFilePath", "destDir"].includes(fieldName)) return meta.browse === true ? "file" : meta.browse;
  return null;
}

function browseAcceptFor(stepType, fieldName) {
  if (stepType === "excel_read" || stepType === "excel_write") return [".xlsx", ".xls", ".csv"];
  if (stepType === "zip" || fieldName === "outputZip" || fieldName === "zipFilePath") return [".zip"];
  if (stepType === "upload") return [".png", ".jpg", ".jpeg", ".gif", ".webp", ".mp4", ".mov"];
  return null;
}

function dirnameOfRelPath(rel) {
  const cleaned = String(rel || "").replace(/\\/g, "/").replace(/^\/+/, "");
  if (!cleaned || cleaned.includes("{{")) return "";
  const idx = cleaned.lastIndexOf("/");
  return idx >= 0 ? cleaned.slice(0, idx) : "";
}

function formatBytes(n) {
  if (n == null || !Number.isFinite(n)) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function openFilePicker({ mode = "file", accept = null, startPath = "", title = "Chọn file" } = {}) {
  return new Promise((resolve, reject) => {
    const dialog = $("file-picker-dialog");
    if (!dialog) return reject(new Error("Thiếu dialog chọn file"));
    let currentPath = String(startPath || "");
    let selected = null;
    const listEl = $("file-picker-list");
    const pathEl = $("file-picker-path");
    const upBtn = $("file-picker-up");
    const selectBtn = $("file-picker-select");
    $("file-picker-title").textContent = title;
    $("file-picker-hint").innerHTML = mode === "dir"
      ? "Chọn thư mục trong <code>data/files</code> (dblclick / Chọn)."
      : `Duyệt thư mục trong <code>data/files</code>${accept?.length ? ` · lọc ${accept.join(", ")}` : ""}.`;

    const finish = value => {
      cleanup();
      dialog.close();
      resolve(value);
    };
    const onCancel = () => finish(null);
    const onKey = event => {
      if (event.key === "Escape") onCancel();
    };
    function cleanup() {
      $("file-picker-close").onclick = null;
      $("file-picker-cancel").onclick = null;
      selectBtn.onclick = null;
      upBtn.onclick = null;
      document.removeEventListener("keydown", onKey);
    }

    async function load(rel) {
      selected = null;
      selectBtn.disabled = mode !== "dir";
      if (mode === "dir") {
        selected = rel || "";
        selectBtn.disabled = false;
      }
      pathEl.textContent = rel ? `/${rel}` : "/";
      upBtn.disabled = !rel;
      listEl.replaceChildren(make("div", "file-picker-empty", "Đang tải…"));
      try {
        const data = await api(`/api/files?path=${encodeURIComponent(rel || "")}`);
        currentPath = data.path || "";
        pathEl.textContent = currentPath ? `/${currentPath}` : "/";
        upBtn.disabled = !currentPath;
        const entries = (data.entries || []).filter(entry => {
          if (entry.type === "dir") return true;
          if (mode === "dir") return false;
          if (!accept?.length) return true;
          const lower = entry.name.toLowerCase();
          return accept.some(ext => lower.endsWith(ext.toLowerCase()));
        });
        listEl.replaceChildren();
        if (!entries.length) {
          listEl.append(make("div", "file-picker-empty", mode === "dir" ? "Không có thư mục con." : "Không có file phù hợp."));
          return;
        }
        for (const entry of entries) {
          const btn = make("button", `file-picker-item${entry.type === "dir" ? " is-dir" : ""}`);
          btn.type = "button";
          btn.setAttribute("role", "option");
          btn.append(
            make("span", "fp-icon", entry.type === "dir" ? "📁" : "📄"),
            make("span", "", entry.name)
          );
          if (entry.type === "file" && entry.size != null) {
            btn.append(make("span", "fp-meta", formatBytes(entry.size)));
          } else if (entry.type === "dir") {
            btn.append(make("span", "fp-meta", "thư mục"));
          }
          btn.onclick = () => {
            if (entry.type === "dir") {
              if (mode === "dir") {
                listEl.querySelectorAll(".file-picker-item.is-selected").forEach(el => el.classList.remove("is-selected"));
                btn.classList.add("is-selected");
                selected = entry.path;
                selectBtn.disabled = false;
              } else {
                load(entry.path).catch(error => showToast(error.message, true));
              }
              return;
            }
            listEl.querySelectorAll(".file-picker-item.is-selected").forEach(el => el.classList.remove("is-selected"));
            btn.classList.add("is-selected");
            selected = entry.path;
            selectBtn.disabled = false;
          };
          btn.ondblclick = () => {
            if (entry.type === "dir") {
              load(entry.path).catch(error => showToast(error.message, true));
            } else if (mode === "file") {
              finish(entry.path);
            }
          };
          listEl.append(btn);
        }
      } catch (error) {
        listEl.replaceChildren(make("div", "file-picker-empty", error.message));
      }
    }

    $("file-picker-close").onclick = onCancel;
    $("file-picker-cancel").onclick = onCancel;
    selectBtn.onclick = () => {
      if (selected == null) return;
      finish(selected);
    };
    upBtn.onclick = () => {
      const parent = currentPath.includes("/")
        ? currentPath.slice(0, currentPath.lastIndexOf("/"))
        : "";
      load(parent).catch(error => showToast(error.message, true));
    };
    document.addEventListener("keydown", onKey);
    dialog.showModal();
    load(currentPath).catch(error => {
      cleanup();
      dialog.close();
      reject(error);
    });
  });
}
function flowTerminal(kind, label, detail, position) {
  const node = make("div", `flow-terminal ${kind}`);
  node.dataset.connectorId = kind; node.style.left = `${position.x}px`; node.style.top = `${position.y}px`;
  const handle = make("div", "terminal-drag-handle", "⠿");
  node.append(handle, make("div", "terminal-dot"), make("div", "terminal-title", label), make("small", "", detail));
  if (kind === "start") node.append(connectionPort("output", "start", "out", "Kéo để nối"));
  else node.append(connectionPort("input", "end", null, "Cổng vào"));
  node.addEventListener("pointerdown", event => {
    if (event.target.closest(".connection-port") || ["running", "paused"].includes(state.run?.status) || event.button !== 0) return;
    event.preventDefault();
    const start = { x: position.x, y: position.y, clientX: event.clientX, clientY: event.clientY };
    node.classList.add("moving"); document.body.classList.add("moving-flow-node");
    const move = e => {
      position.x = Math.max(20, Math.min(MAX_NODE_COORDINATE, Math.round(start.x + (e.clientX - start.clientX) / state.zoom)));
      position.y = Math.max(20, Math.min(MAX_NODE_COORDINATE, Math.round(start.y + (e.clientY - start.clientY) / state.zoom)));
      node.style.left = `${position.x}px`; node.style.top = `${position.y}px`; updateSurfaceGeometry();
    };
    const end = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); node.classList.remove("moving"); document.body.classList.remove("moving-flow-node"); markDirty(); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", end, { once: true });
  });
  return node;
}
function connectorRect(element) {
  const surface = $("step-list").getBoundingClientRect();
  const rect = element.getBoundingClientRect();
  const centerX = (rect.left + rect.width / 2 - surface.left) / state.zoom;
  const centerY = (rect.top + rect.height / 2 - surface.top) / state.zoom;
  return { x: centerX - 7, y: centerY - 7, width: 14, height: 14 };
}
function edgeGeometry(from, to) {
  const sx = from.x + from.width, sy = from.y + from.height / 2, tx = to.x, ty = to.y + to.height / 2;
  const dx = Math.max(40, Math.abs(tx - sx) * .45);
  return { d: `M ${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}`, sx, sy, tx, ty };
}
function executionOrder() {
  const outgoing = new Map((state.flow?.connections || []).filter(c => (c.handle || "out") === "out" || c.from === "start").map(c => [c.from, c.to]));
  const order = new Map(); const seen = new Set(["start"]); let current = outgoing.get("start"); let index = 1;
  while (current && current !== "end" && !seen.has(current)) { seen.add(current); order.set(current, index); index += 1; current = outgoing.get(current); }
  return order;
}
function connectionPort(kind, id, handle, title) {
  const port = make("button", `connection-port ${kind}-port${handle && handle !== "out" ? ` ${handle}-port` : " out-port"}`);
  port.type = "button"; port.title = title || handle || kind; port.ariaLabel = port.title;
  if (kind === "output") {
    port.dataset.outputId = id; port.dataset.handle = handle || "out";
    port.addEventListener("pointerdown", event => startConnection(event, id, handle || "out"));
  } else port.dataset.inputId = id;
  return port;
}
function wouldCreateCycle(connections) {
  // Mọi vòng lặp dùng Kết thúc vòng lặp + Loop ID — không nối ngược về node lặp.
  const adj = new Map();
  for (const c of connections) { if (!adj.has(c.from)) adj.set(c.from, []); adj.get(c.from).push(c.to); }
  const stack = [{ node: "start", path: new Set(["start"]) }];
  while (stack.length) {
    const { node, path } = stack.pop();
    for (const next of adj.get(node) || []) {
      if (next === "end") continue;
      if (path.has(next)) return true;
      const nextPath = new Set(path); nextPath.add(next); stack.push({ node: next, path: nextPath });
    }
  }
  return false;
}
function connectNodes(from, to, handle = "out") {
  if (!state.flow || from === to || from === "end" || to === "start") return;
  const previous = state.flow.connections || [];
  const next = previous.filter(c => !(c.from === from && (c.handle || "out") === handle) && c.to !== to);
  next.push({ from, to, handle });
  if (wouldCreateCycle(next)) return showToast("Không nối vòng lại node lặp — dùng Kết thúc vòng lặp + Loop ID.", true);
  state.flow.connections = next; markDirty(); renderSteps();
}
function removeConnection(from, to, handle) {
  if (["running", "paused"].includes(state.run?.status)) return;
  state.flow.connections = (state.flow.connections || []).filter(c => !(c.from === from && c.to === to && (c.handle || "out") === (handle || "out")));
  markDirty(); renderSteps();
}
function connectionTargetAt(clientX, clientY) {
  const pointed = document.elementFromPoint(clientX, clientY);
  const direct = pointed?.closest?.("[data-input-id]");
  if (direct) return direct;
  const host = pointed?.closest?.(".flow-node,.flow-terminal.end");
  const hostedPort = host?.querySelector?.("[data-input-id]");
  if (hostedPort) return hostedPort;

  let nearest = null, nearestDistance = 72;
  document.querySelectorAll("[data-input-id]").forEach(port => {
    const rect = port.getBoundingClientRect();
    const distance = Math.hypot(clientX - (rect.left + rect.width / 2), clientY - (rect.top + rect.height / 2));
    if (distance < nearestDistance) { nearest = port; nearestDistance = distance; }
  });
  return nearest;
}
function showConnectionTarget(target) {
  document.querySelectorAll(".connection-port.drop-target").forEach(port => port.classList.remove("drop-target"));
  document.querySelectorAll(".connection-drop-target").forEach(node => node.classList.remove("connection-drop-target"));
  if (!target) return;
  target.classList.add("drop-target");
  target.closest(".flow-node,.flow-terminal")?.classList.add("connection-drop-target");
}
function startConnection(event, from, handle) {
  if (["running", "paused"].includes(state.run?.status) || event.button !== 0) return;
  event.preventDefault(); event.stopPropagation();
  const surface = $("step-list"); const rect = surface.getBoundingClientRect();
  state.connectDrag = { from, handle, x: (event.clientX - rect.left) / state.zoom, y: (event.clientY - rect.top) / state.zoom };
  document.body.classList.add("drawing-connection"); renderConnections();
  const move = nextEvent => {
    const nextRect = surface.getBoundingClientRect();
    state.connectDrag.x = (nextEvent.clientX - nextRect.left) / state.zoom; state.connectDrag.y = (nextEvent.clientY - nextRect.top) / state.zoom;
    showConnectionTarget(connectionTargetAt(nextEvent.clientX, nextEvent.clientY));
    renderConnections();
  };
  const end = nextEvent => {
    window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end);
    const target = connectionTargetAt(nextEvent.clientX, nextEvent.clientY);
    showConnectionTarget(null);
    const drag = state.connectDrag; state.connectDrag = null; document.body.classList.remove("drawing-connection");
    if (target) connectNodes(from, target.dataset.inputId, drag.handle); else renderConnections();
  };
  window.addEventListener("pointermove", move); window.addEventListener("pointerup", end, { once: true });
}
function renderConnections() {
  const surface = $("step-list"); const svg = $("flow-links"); if (!surface || !svg) return;
  svg.replaceChildren();
  const defs = document.createElementNS(SVG_NS, "defs");
  const marker = document.createElementNS(SVG_NS, "marker");
  marker.setAttribute("id", "edge-arrow"); marker.setAttribute("viewBox", "0 0 10 10"); marker.setAttribute("refX", "9"); marker.setAttribute("refY", "5"); marker.setAttribute("markerWidth", "7"); marker.setAttribute("markerHeight", "7"); marker.setAttribute("orient", "auto-start-reverse");
  const arrow = document.createElementNS(SVG_NS, "path"); arrow.setAttribute("d", "M 0 0 L 10 5 L 0 10 z"); arrow.setAttribute("class", "edge-arrow");
  marker.append(arrow); defs.append(marker); svg.append(defs);
  const progress = getRunProgress();
  for (const connection of state.flow?.connections || []) {
    const handle = connection.handle || "out";
    const source = [...surface.querySelectorAll(`[data-output-id="${connection.from}"]`)].find(el => (el.dataset.handle || "out") === handle);
    const target = surface.querySelector(`[data-input-id="${connection.to}"]`);
    if (!source || !target) continue;
    const geometry = edgeGeometry(connectorRect(source), connectorRect(target));
    const path = document.createElementNS(SVG_NS, "path");
    const runEdge = progress.edgeClass(connection.from, connection.to);
    path.setAttribute("d", geometry.d);
    path.setAttribute("class", `flow-edge${handle === "error" ? " is-error-edge" : ""}${runEdge ? ` ${runEdge}` : ""}`);
    path.setAttribute("marker-end", "url(#edge-arrow)");
    svg.append(path);
    const remove = document.createElementNS(SVG_NS, "g"); remove.setAttribute("class", "edge-remove");
    const x = (geometry.sx + geometry.tx) / 2, y = (geometry.sy + geometry.ty) / 2;
    const circle = document.createElementNS(SVG_NS, "circle"); circle.setAttribute("cx", x); circle.setAttribute("cy", y); circle.setAttribute("r", "10");
    const textNode = document.createElementNS(SVG_NS, "text"); textNode.setAttribute("x", x); textNode.setAttribute("y", y + 3.5); textNode.setAttribute("text-anchor", "middle"); textNode.textContent = "×";
    remove.append(circle, textNode); remove.addEventListener("click", event => { event.stopPropagation(); removeConnection(connection.from, connection.to, handle); });
    svg.append(remove);
  }
  if (state.connectDrag) {
    const source = [...surface.querySelectorAll(`[data-output-id="${state.connectDrag.from}"]`)].find(el => (el.dataset.handle || "out") === state.connectDrag.handle) || surface.querySelector(`[data-output-id="${state.connectDrag.from}"]`);
    if (source) {
      const geometry = edgeGeometry(connectorRect(source), { x: state.connectDrag.x, y: state.connectDrag.y, width: 1, height: 1 });
      const preview = document.createElementNS(SVG_NS, "path"); preview.setAttribute("d", geometry.d); preview.setAttribute("class", "flow-edge preview");
      svg.append(preview);
    }
  }
}
function updateSurfaceGeometry() {
  const surface = $("step-list"); if (!surface || !state.flow) return;
  const steps = state.flow.steps || [];
  const startPosition = state.flow.terminalPositions.start, endPosition = state.flow.terminalPositions.end;
  const nodeRight = Math.max(0, ...steps.map(step => step.position.x + NODE_WIDTH), startPosition.x + 190, endPosition.x + 190);
  const nodeBottom = Math.max(0, ...steps.map(step => step.position.y + 120), startPosition.y + 55, endPosition.y + 55);
  const width = Math.max(CANVAS_MIN_WIDTH, nodeRight + 800), height = Math.max(CANVAS_MIN_HEIGHT, nodeBottom + 800);
  surface.style.width = `${width}px`; surface.style.height = `${height}px`;
  const svg = $("flow-links"); if (svg) { svg.setAttribute("width", width); svg.setAttribute("height", height); svg.setAttribute("viewBox", `0 0 ${width} ${height}`); }
  renderConnections();
}
function startNodeMove(event, step, card) {
  if (["running", "paused"].includes(state.run?.status) || event.button !== 0) return;
  event.preventDefault();
  const start = { clientX: event.clientX, clientY: event.clientY, x: step.position.x, y: step.position.y };
  card.classList.add("moving"); document.body.classList.add("moving-flow-node");
  const move = e => {
    step.position.x = Math.max(20, Math.min(MAX_NODE_COORDINATE, Math.round(start.x + (e.clientX - start.clientX) / state.zoom)));
    step.position.y = Math.max(20, Math.min(MAX_NODE_COORDINATE, Math.round(start.y + (e.clientY - start.clientY) / state.zoom)));
    card.style.left = `${step.position.x}px`; card.style.top = `${step.position.y}px`; updateSurfaceGeometry();
  };
  const end = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); card.classList.remove("moving"); document.body.classList.remove("moving-flow-node"); markDirty(); updateSurfaceGeometry(); };
  window.addEventListener("pointermove", move); window.addEventListener("pointerup", end, { once: true });
}
function syncPanelToggleUi() {
  const view = $("view-workflows");
  if (!view) return;
  const wide = view.classList.contains("canvas-wide");
  const libraryHidden = wide || view.classList.contains("library-hidden");
  const detailHidden = wide || view.classList.contains("detail-hidden");
  const libBtn = $("toggle-node-library");
  const detailBtn = $("toggle-node-detail");
  if (libBtn) {
    libBtn.setAttribute("aria-pressed", libraryHidden ? "true" : "false");
    libBtn.title = libraryHidden ? "Mở thư viện Node" : "Thu thư viện Node";
  }
  if (detailBtn) {
    detailBtn.setAttribute("aria-pressed", detailHidden ? "true" : "false");
    detailBtn.title = detailHidden ? "Mở chi tiết Node" : "Thu chi tiết Node";
  }
  const reopenLib = $("reopen-node-library");
  const reopenDetail = $("reopen-node-detail");
  if (reopenLib) reopenLib.hidden = !libraryHidden;
  if (reopenDetail) reopenDetail.hidden = !detailHidden;
}

function setLibraryHidden(hidden) {
  const view = $("view-workflows");
  if (!view) return;
  view.classList.remove("canvas-wide");
  view.classList.toggle("library-hidden", !!hidden);
  syncPanelToggleUi();
  requestAnimationFrame(updateSurfaceGeometry);
}

function setDetailHidden(hidden) {
  const view = $("view-workflows");
  if (!view) return;
  view.classList.remove("canvas-wide");
  view.classList.toggle("detail-hidden", !!hidden);
  syncPanelToggleUi();
  requestAnimationFrame(updateSurfaceGeometry);
}

function showRightTab(name) {
  state.pane = name;
  for (const tab of ["node", "run", "debug", "history"]) {
    $(`tab-${tab}`)?.classList.toggle("active", tab === name);
  }
  if ($("node-pane")) $("node-pane").hidden = name !== "node";
  if ($("run-pane")) $("run-pane").hidden = name !== "run";
  if ($("debug-pane")) $("debug-pane").hidden = name !== "debug";
  if ($("history-pane")) $("history-pane").hidden = name !== "history";
  if (name === "history") loadHistory();
  if (name === "debug") renderDebugContext();
}

function selectStep(stepId, { renderCanvas = true } = {}) {
  state.selectedStepId = stepId || null;
  state.selectedChildId = null;
  if (stepId) setDetailHidden(false);
  showRightTab("node");
  renderInspector();
  if (renderCanvas) {
    document.querySelectorAll(".step-card.flow-node.selected").forEach(el => el.classList.remove("selected"));
    if (stepId) document.querySelector(`.step-card.flow-node[data-step-id="${CSS.escape(stepId)}"]`)?.classList.add("selected");
  }
}

function selectedStep() {
  return (state.flow?.steps || []).find(step => step.id === state.selectedStepId) || null;
}

function renderInspector() {
  const panel = $("node-inspector");
  if (!panel) return;
  panel.replaceChildren();
  const step = selectedStep();
  if (!step) {
    const empty = make("div", "inspector-empty");
    empty.append(make("strong", "", "Chưa chọn node"), make("span", "", "Bấm một node trên canvas để xem và sửa cấu hình chi tiết bên phải."));
    panel.append(empty);
    return;
  }
  const spec = specs[step.type];
  if (!spec) {
    panel.append(make("div", "inspector-empty", "Loại node không hỗ trợ."));
    return;
  }
  const locked = ["running", "paused"].includes(state.run?.status);
  const head = make("div", "inspector-head");
  const icon = make("div", "inspector-icon", spec.icon);
  const meta = make("div", "inspector-meta");
  meta.append(make("strong", "", spec.label), make("small", "", stepSummary(step) || spec.category));
  const typeBadge = make("span", "inspector-badge", spec.category);
  head.append(icon, meta, typeBadge);
  panel.append(head);

  const statusRow = make("div", "inspector-status-row");
  if (step.disableBlock) statusRow.append(make("span", "inspector-status-chip is-off", "⊘ Đang tắt"));
  else statusRow.append(make("span", "inspector-status-chip is-on", "▶ Sẽ chạy"));
  if (step.breakpoint) statusRow.append(make("span", "inspector-status-chip is-debug", "● Đang debug"));
  else statusRow.append(make("span", "inspector-status-chip is-muted", "Debug tắt"));
  panel.append(statusRow);

  const idRow = make("div", "inspector-id");
  idRow.append(make("span", "", "ID"), make("code", "", step.id.slice(0, 8)));
  panel.append(idRow);

  // Migrate legacy field names so the form stays filled.
  if (step.variable && !step.variableName) step.variableName = step.variable;
  if (step.clear !== undefined && step.clearValue === undefined) step.clearValue = step.clear;
  if (step.timeout && !step.waitSelectorTimeout) step.waitSelectorTimeout = step.timeout;

  const form = make("div", "inspector-form");
  if (!spec.fields.length) {
    form.append(make("div", "step-note", "Node này không cần cấu hình thêm."));
  } else {
    const sections = [];
    for (const name of spec.fields) {
      const section = FIELD_META[name]?.section || "Cấu hình";
      if (!sections.includes(section)) sections.push(section);
    }
    for (const section of sections) {
      const box = make("div", `inspector-section${section === "Chạy" ? " section-run" : ""}`);
      box.append(make("div", "inspector-section-title", section === "Chạy" ? "Chạy & Debug" : section));
      let count = 0;
      if (section === "Chạy") {
        const flags = make("div", "run-flags");
        for (const name of ["disableBlock", "breakpoint"]) {
          if (!spec.fields.includes(name)) continue;
          flags.append(runFlagCard(step, name, { locked }));
          count += 1;
        }
        if (count) box.append(flags);
      }
      for (const name of spec.fields) {
        if ((FIELD_META[name]?.section || "Cấu hình") !== section) continue;
        if (name === "disableBlock" || name === "breakpoint") continue;
        if (!fieldVisible(step, name)) continue;
        box.append(field(step, name, { locked }));
        if (name === "selector" && !locked) {
          const pickBtn = make("button", "button button-outline", "⌖ Chọn phần tử trực tiếp trên trang");
          pickBtn.type = "button";
          pickBtn.style.marginTop = "4px";
          pickBtn.onclick = () => {
            const prof = getSelectedRunProfile() || state.profiles.find(p => p.is_running)?.name || "default";
            runVisualPicker(prof, (picked) => {
              step.findBy = "cssSelector";
              step.selector = picked.css || picked.xpath;
              markDirty();
              renderInspector();
              renderSteps();
              showToast(`Đã chọn: ${step.selector}`);
            });
          };
          box.append(pickBtn);
        }
        count += 1;
      }
      if (count) form.append(box);
    }
  }
  panel.append(form);

  const actions = make("div", "inspector-actions");
  const debug = make("button", "button button-primary", "Chạy thử node");
  debug.type = "button"; debug.disabled = locked;
  debug.onclick = () => debugSelectedStep().catch(error => showToast(error.message, true));
  const dup = make("button", "button button-outline", "Nhân đôi");
  dup.type = "button"; dup.disabled = locked;
  dup.onclick = () => {
    const index = state.flow.steps.findIndex(s => s.id === step.id);
    if (index >= 0) duplicateStep(index);
  };
  const del = make("button", "button button-outline", "Xóa node");
  del.type = "button"; del.disabled = locked;
  del.onclick = () => {
    const index = state.flow.steps.findIndex(s => s.id === step.id);
    if (index >= 0) removeStep(index);
  };
  actions.append(debug, dup, del);
  panel.append(actions);
  if (state.debugResult?.stepId === step.id) {
    const output = make("pre", "developer-pre debug-output");
    output.textContent = JSON.stringify(state.debugResult, null, 2);
    panel.append(output);
  }
}

async function debugSelectedStep() {
  const stepId = state.selectedStepId;
  if (state.dirty) await saveFlow();
  if (stepId) state.selectedStepId = stepId;
  const step = state.flow?.steps?.find(item => item.id === stepId);
  const profile = getSelectedRunProfiles()[0];
  if (!step) throw new Error("Chọn node cần debug");
  if (!profile) throw new Error("Chọn profile cần debug");
  let variables = {};
  try { variables = JSON.parse($("flow-variables").value || "{}"); } catch { throw new Error("Biến flow phải là JSON"); }
  state.debugResult = await api(`/api/flows/${state.flow.id}/debug/step`, {
    method: "POST", body: { profile, stepId: step.id, variables }
  });
  renderInspector();
  showToast(state.debugResult.success ? "Node chạy thử thành công" : `Node lỗi: ${state.debugResult.error}`, !state.debugResult.success);
}

function renderSteps() {
  const list = $("step-list"); if (!list || !state.flow) return; list.replaceChildren();
  list.style.zoom = state.zoom;
  const steps = state.flow.steps || []; const locked = ["running", "paused"].includes(state.run?.status);
  ensurePositions(); ensureConnections(); ensureTerminalPositions();
  if (state.selectedStepId && !steps.some(step => step.id === state.selectedStepId)) state.selectedStepId = null;
  $("step-count").textContent = `${steps.length} node · ${state.flow.connections.length} nối`;
  const empty = $("canvas-empty");
  if (empty) empty.hidden = steps.length > 0;
  const grid = make("div", "canvas-grid"); grid.ariaHidden = "true";
  const svg = document.createElementNS(SVG_NS, "svg"); svg.setAttribute("id", "flow-links"); svg.setAttribute("class", "flow-links");
  list.append(grid, svg, flowTerminal("start", "Bắt đầu", "Mở profile đã chọn", state.flow.terminalPositions.start));
  const progress = getRunProgress();
  updateRunProgressHud(progress);
  steps.forEach((step, index) => {
    const spec = specs[step.type]; if (!spec) return;
    const selected = state.selectedStepId === step.id;
    const runClass = nodeRunClass(step.id, progress);
    const hasErrorEdge = (state.flow?.connections || []).some(c => c.from === step.id && c.handle === "error");
    const allowError = !["while_loop", "repeat_task", "loop_data", "loop_elements", "loop_breakpoint", "end_flow"].includes(step.type);
    const outs = (allowError && (step.enableErrorBranch || hasErrorEdge)) ? [...spec.outs, "error"] : spec.outs;
    const card = make("article", `step-card flow-node compact${outs.length > 1 ? " multi-out" : ""}${selected ? " selected" : ""}${step.disableBlock ? " disabled-block" : ""}${step.breakpoint ? " has-breakpoint" : ""}${runClass ? ` ${runClass}` : ""}`);
    card.dataset.stepId = step.id; card.dataset.category = spec.category;
    if (runClass) card.dataset.runStatus = runClass.split(" ")[0];
    card.style.left = `${step.position.x}px`; card.style.top = `${step.position.y}px`; card.style.width = `${NODE_WIDTH}px`;
    const head = make("div", "step-card-head");
    const handle = make("div", "drag-handle", "⠿");
    const sequence = executionOrder().get(step.id);
    const number = make("div", `step-number${sequence ? "" : " detached"}`, sequence ? String(sequence).padStart(2, "0") : "—");
    const icon = make("div", "step-type-icon", spec.icon);
    const title = make("div", "step-title"); title.append(make("strong", "", spec.label), make("small", "node-summary", stepSummary(step)));
    title.onclick = event => { event.stopPropagation(); selectStep(step.id); };
    head.append(handle, number, icon, title, make("span", "step-type-label", spec.category.toUpperCase()));
    head.addEventListener("pointerdown", event => {
      if (event.target.closest("button,.connection-port")) return;
      selectStep(step.id, { renderCanvas: false });
      card.classList.add("selected");
      startNodeMove(event, step, card);
    });
    const actions = make("div", "step-actions");
    const toggleDisable = make("button", `icon-button node-flag-btn${step.disableBlock ? " is-on" : ""}`, "⊘");
    toggleDisable.type = "button"; toggleDisable.title = step.disableBlock ? "Đang tắt · bấm để bật lại" : "Tắt block";
    toggleDisable.disabled = locked;
    toggleDisable.onclick = event => {
      event.stopPropagation();
      step.disableBlock = !step.disableBlock;
      markDirty(); renderSteps();
    };
    const toggleDebug = make("button", `icon-button node-flag-btn debug${step.breakpoint ? " is-on" : ""}`, "●");
    toggleDebug.type = "button"; toggleDebug.title = step.breakpoint ? "Đang debug · bấm để tắt" : "Dừng khi debug";
    toggleDebug.disabled = locked;
    toggleDebug.onclick = event => {
      event.stopPropagation();
      step.breakpoint = !step.breakpoint;
      markDirty(); renderSteps();
    };
    actions.append(toggleDisable, toggleDebug);
    for (const [iconText, titleText, fn] of [["⧉", "Nhân đôi", () => duplicateStep(index)], ["×", "Xóa", () => removeStep(index)]]) {
      const button = make("button", "icon-button", iconText); button.title = titleText; button.disabled = locked; button.onclick = event => { event.stopPropagation(); fn(); }; actions.append(button);
    }
    head.append(actions); card.append(head);
    const chips = make("div", "node-status-chips");
    if (step.disableBlock) chips.append(make("span", "node-chip is-off", "Tắt"));
    if (step.breakpoint) chips.append(make("span", "node-chip is-debug", "Debug"));
    if (chips.childNodes.length) card.append(chips);
    if (runClass.includes("run-current")) {
      const badge = make("span", "run-now-badge", progress.status === "paused" ? "Tạm dừng" : "Đang chạy");
      card.append(badge);
    } else if (selected) {
      card.append(make("span", "node-selected-badge", "Đang chọn"));
    }
    card.addEventListener("click", event => {
      if (event.target.closest("button,.connection-port,.drag-handle")) return;
      selectStep(step.id);
    });
    card.append(connectionPort("input", step.id, null, "Cổng vào"));
    for (const out of outs) {
      card.append(connectionPort("output", step.id, out, out === "error" ? "Cổng bắt lỗi (Catch)" : `Cổng ${out}`));
      if (out !== "out") card.append(Object.assign(make("span", `port-label ${out}`, out === "error" ? "err" : out), { style: "" }));
    }
    list.append(card);
  });
  list.append(flowTerminal("end", "Kết thúc", `${executionOrder().size} node đường chính`, state.flow.terminalPositions.end));
  renderInspector();
  requestAnimationFrame(() => {
    updateSurfaceGeometry();
    if (progress.active) followCurrentRunNode(progress);
  });
}
function duplicateStep(index) {
  const step = clone(state.flow.steps[index]); step.id = crypto.randomUUID();
  step.position = { x: Math.min(MAX_NODE_COORDINATE, step.position.x + 45), y: Math.min(MAX_NODE_COORDINATE, step.position.y + 95) };
  state.flow.steps.splice(index + 1, 0, step); selectStep(step.id, { renderCanvas: false }); markDirty(); renderSteps();
}
function removeStep(index) {
  const id = state.flow.steps[index].id;
  if (state.selectedStepId === id) state.selectedStepId = null;
  state.flow.steps.splice(index, 1);
  state.flow.connections = (state.flow.connections || []).filter(c => c.from !== id && c.to !== id); markDirty(); renderSteps();
}
function autoLayout() {
  const order = executionOrder();
  const sorted = [...state.flow.steps].sort((a, b) => (order.get(a.id) || 9999) - (order.get(b.id) || 9999));
  const columns = Math.min(3, Math.max(1, sorted.length));
  const rows = Math.max(1, Math.ceil(sorted.length / columns));
  const center = canvasViewportCenter();
  const origin = {
    x: center.x - (((columns - 1) * 320) + NODE_WIDTH) / 2,
    y: center.y - (((rows - 1) * 140) + 120) / 2
  };
  sorted.forEach((step, index) => { step.position = layoutPosition(index, origin, columns); });
  const minX = sorted.length ? Math.min(...sorted.map(step => step.position.x)) : center.x;
  const maxX = sorted.length ? Math.max(...sorted.map(step => step.position.x + NODE_WIDTH)) : center.x;
  state.flow.terminalPositions = {
    start: { x: Math.max(40, Math.round(minX - 300)), y: Math.round(center.y - 28) },
    end: { x: Math.round(maxX + 110), y: Math.round(center.y - 28) }
  };
  markDirty(); renderSteps();
}
function renderPalette(query = "") {
  const palette = $("node-palette"); palette.replaceChildren();
  const normalized = query.trim().toLocaleLowerCase("vi");
  const categories = [...new Set(Object.values(specs).map(s => s.category))];
  for (const category of categories) {
    const matches = Object.entries(specs).filter(([, spec]) => spec.category === category && (!normalized || spec.label.toLocaleLowerCase("vi").includes(normalized)));
    if (!matches.length) continue;
    const group = make("div", "palette-group"); group.append(make("div", "palette-category", category));
    for (const [type, spec] of matches) {
      const node = make("div", "palette-node"); node.draggable = true; node.dataset.type = type; node.dataset.category = spec.category; node.tabIndex = 0;
      node.append(make("span", "palette-grip", "⠿"), make("span", "palette-icon", spec.icon), make("span", "palette-label", spec.label), make("span", "palette-add", "+"));
      node.addEventListener("dragstart", event => {
        if (["running", "paused"].includes(state.run?.status)) { event.preventDefault(); return; }
        state.drag = { kind: "palette", type }; event.dataTransfer.effectAllowed = "copy";
        event.dataTransfer.setData("text/plain", JSON.stringify(state.drag));
        requestAnimationFrame(() => { node.classList.add("dragging"); document.body.classList.add("is-dragging-node"); });
      });
      node.addEventListener("dragend", () => { node.classList.remove("dragging"); clearDropTargets(); state.drag = null; });
      node.addEventListener("dblclick", () => addStepAt(type, state.flow.steps.length));
      group.append(node);
    }
    palette.append(group);
  }
}
function setupCanvasDnD() {
  const canvas = $("flow-canvas");
  canvas.addEventListener("dragover", event => {
    if (!state.drag || state.drag.kind !== "palette") return;
    event.preventDefault(); canvas.classList.add("palette-drop-active");
    const rect = $("step-list").getBoundingClientRect();
    $("step-list").style.setProperty("--drop-x", `${(event.clientX - rect.left) / state.zoom}px`);
    $("step-list").style.setProperty("--drop-y", `${(event.clientY - rect.top) / state.zoom}px`);
  });
  canvas.addEventListener("dragleave", () => canvas.classList.remove("palette-drop-active"));
  canvas.addEventListener("drop", event => {
    event.preventDefault(); canvas.classList.remove("palette-drop-active");
    if (!state.drag || state.drag.kind !== "palette") return;
    const rect = $("step-list").getBoundingClientRect();
    addStepAt(state.drag.type, state.flow.steps.length, {
      x: Math.max(20, Math.round((event.clientX - rect.left) / state.zoom - 40)),
      y: Math.max(20, Math.round((event.clientY - rect.top) / state.zoom - 20))
    });
    state.drag = null;
  });
}
function setupCanvasPan() {
  const canvas = $("flow-canvas");
  canvas.addEventListener("pointerdown", event => {
    if (event.button !== 0 || event.target.closest(".flow-node,.flow-terminal,.zoom-controls,.add-bottom,.connection-port")) return;
    const start = { x: canvas.scrollLeft, y: canvas.scrollTop, clientX: event.clientX, clientY: event.clientY };
    canvas.classList.add("panning"); document.body.classList.add("panning-canvas");
    const move = e => { canvas.scrollLeft = start.x - (e.clientX - start.clientX); canvas.scrollTop = start.y - (e.clientY - start.clientY); };
    const end = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); canvas.classList.remove("panning"); document.body.classList.remove("panning-canvas"); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", end, { once: true });
  });
}
function setZoom(value, origin = null) {
  const canvas = $("flow-canvas");
  const oldZoom = state.zoom;
  const next = Math.max(.5, Math.min(1.5, Math.round(value * 100) / 100));
  if (next === oldZoom && !origin) {
    $("zoom-level").textContent = `${Math.round(state.zoom * 100)}%`;
    return;
  }

  let anchor = null;
  if (canvas && origin && Number.isFinite(origin.clientX) && Number.isFinite(origin.clientY)) {
    const rect = canvas.getBoundingClientRect();
    const cursorX = origin.clientX - rect.left;
    const cursorY = origin.clientY - rect.top;
    anchor = {
      cursorX,
      cursorY,
      contentX: (canvas.scrollLeft + cursorX) / oldZoom,
      contentY: (canvas.scrollTop + cursorY) / oldZoom
    };
  } else if (canvas && origin === "center") {
    const cursorX = canvas.clientWidth / 2;
    const cursorY = canvas.clientHeight / 2;
    anchor = {
      cursorX,
      cursorY,
      contentX: (canvas.scrollLeft + cursorX) / oldZoom,
      contentY: (canvas.scrollTop + cursorY) / oldZoom
    };
  }

  state.zoom = next;
  localStorage.setItem("autoflow.canvasZoom", String(state.zoom));
  $("zoom-level").textContent = `${Math.round(state.zoom * 100)}%`;
  if ($("step-list")) {
    $("step-list").style.zoom = state.zoom;
    updateSurfaceGeometry();
  }

  if (canvas && anchor) {
    canvas.scrollLeft = Math.max(0, anchor.contentX * state.zoom - anchor.cursorX);
    canvas.scrollTop = Math.max(0, anchor.contentY * state.zoom - anchor.cursorY);
  }
}
function setupZoom() {
  $("zoom-out").onclick = () => setZoom(state.zoom - .1, "center");
  $("zoom-in").onclick = () => setZoom(state.zoom + .1, "center");
  $("zoom-reset").onclick = () => setZoom(1, "center");
  $("flow-canvas").addEventListener("wheel", event => {
    if (!(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    // Trackpads fire many tiny deltas; scale gently instead of ±5% per tick.
    const pixels = event.deltaMode === 1 ? event.deltaY * 16
      : event.deltaMode === 2 ? event.deltaY * canvasPageHeight()
      : event.deltaY;
    setZoom(state.zoom - pixels * 0.00055, { clientX: event.clientX, clientY: event.clientY });
  }, { passive: false });
  setZoom(state.zoom);
}
function canvasPageHeight() {
  return $("flow-canvas")?.clientHeight || 800;
}

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function statusLabel(status) { return ({ running: "Đang chạy", paused: "Đang dừng debug", success: "Hoàn tất", error: "Lỗi", cancelled: "Đã dừng" })[status] || "Chưa chạy"; }

/** Derive live canvas progress from run.entries (latest status per step + current node). */
function getRunProgress(run = state.run, flow = state.flow) {
  const empty = {
    active: false, currentId: null, previousId: null, status: null,
    latestByStep: new Map(), counts: new Map(), visited: new Set(),
    doneCount: 0, total: 0, currentLabel: "", percent: 0, edgeClass: () => ""
  };
  if (!run || !flow || run.flowId !== flow.id) return empty;
  const entries = Array.isArray(run.entries) ? run.entries : [];
  const latestByStep = new Map();
  const counts = new Map();
  for (const entry of entries) {
    if (!entry?.stepId) continue;
    latestByStep.set(entry.stepId, entry);
    counts.set(entry.stepId, (counts.get(entry.stepId) || 0) + 1);
  }
  const visited = new Set(latestByStep.keys());
  let currentId = null;
  if (run.status === "paused" && run.pausedAtStepId) currentId = run.pausedAtStepId;
  else {
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      if (entries[i].status === "running") { currentId = entries[i].stepId; break; }
    }
  }
  if (!currentId && ["running", "paused"].includes(run.status) && entries.length) {
    currentId = entries[entries.length - 1].stepId;
  }
  let previousId = null;
  if (currentId) {
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      if (entries[i].stepId !== currentId) { previousId = entries[i].stepId; break; }
    }
  } else if (entries.length) {
    previousId = entries[entries.length - 1].stepId;
  }
  const stepIds = new Set((flow.steps || []).map(s => s.id));
  const doneCount = [...latestByStep.values()].filter(e => e.status === "success" || e.status === "error").length;
  const total = Math.max(stepIds.size, 1);
  const currentStep = currentId ? (flow.steps || []).find(s => s.id === currentId) : null;
  const currentLabel = currentStep
    ? (specs[currentStep.type]?.label || currentStep.type)
    : (run.status === "success" ? "Hoàn tất" : run.status === "error" ? "Lỗi" : "");
  const percent = ["success", "cancelled"].includes(run.status)
    ? 100
    : Math.min(100, Math.round((doneCount / total) * 100));

  function edgeClass(from, to) {
    if (!["running", "paused"].includes(run.status) || !currentId) return "";
    if (from === previousId && to === currentId) return "running";
    if (from === "start" && to === currentId && !previousId) return "running";
    return "";
  }

  return {
    active: ["running", "paused"].includes(run.status),
    currentId, previousId, status: run.status,
    latestByStep, counts, visited, doneCount, total, currentLabel, percent, edgeClass
  };
}

function nodeRunClass(stepId, progress) {
  if (!progress?.active || progress.currentId !== stepId) return "";
  return progress.status === "paused" ? "paused run-current" : "running run-current";
}

function updateRunProgressHud(progress = getRunProgress()) {
  const hud = $("run-progress");
  if (!hud) return;
  const live = progress.active && progress.currentLabel;
  hud.hidden = !live;
  hud.classList.toggle("is-paused", progress.status === "paused");
  const prefix = hud.querySelector(".run-progress-prefix");
  if (prefix) prefix.textContent = progress.status === "paused" ? "Tạm dừng" : "Đang chạy";
  const label = $("run-progress-label");
  if (label) label.textContent = live ? progress.currentLabel : "";
  document.getElementById("flow-canvas")?.classList.toggle("run-live", Boolean(live));
}

function followCurrentRunNode(progress = getRunProgress()) {
  if (!state.followRun || !progress.currentId) return;
  if (state.lastFollowedStepId === progress.currentId && !["running", "paused"].includes(progress.status)) return;
  const card = document.querySelector(`.flow-node[data-step-id="${progress.currentId}"]`);
  const canvas = $("flow-canvas");
  if (!card || !canvas) return;
  const cardRect = card.getBoundingClientRect();
  const canvasRect = canvas.getBoundingClientRect();
  const pad = 48;
  const out =
    cardRect.left < canvasRect.left + pad
    || cardRect.right > canvasRect.right - pad
    || cardRect.top < canvasRect.top + pad
    || cardRect.bottom > canvasRect.bottom - pad;
  if (out || state.lastFollowedStepId !== progress.currentId) {
    card.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
    state.lastFollowedStepId = progress.currentId;
  }
}

function getRunContextSnapshot(run = state.run) {
  if (!run) return null;
  if (run.context && typeof run.context === "object") return run.context;
  return {
    variables: run.variables || {},
    loopData: run.loopData || {},
    loop: run.loop || null,
    storage: run.storage || {},
    steps: run.stepResults || {},
    profile: run.profile || ""
  };
}

function renderDebugContext() {
  const view = $("debug-ctx-view");
  const badge = $("debug-ctx-badge");
  if (!view) return;
  const run = state.run;
  if (badge) {
    const err = getRunErrorMessage(run);
    badge.textContent = run
      ? (err && run.status === "error" ? `Lỗi · ${err.slice(0, 48)}${err.length > 48 ? "…" : ""}` : statusLabel(run.status))
      : "—";
  }
  if (!run || !(run.context || run.variables || run.loopData || run.entries?.length || run.error)) {
    view.textContent = "Chưa có dữ liệu debug. Chạy flow để xem variables, loopData, storage.";
    return;
  }
  const snap = getRunContextSnapshot(run) || {};
  const tab = state.debugCtxTab || "variables";
  document.querySelectorAll(".debug-ctx-tab").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.ctx === tab);
  });
  let payload;
  if (tab === "entry") {
    const entry = state.debugCtxEntry || run.entries?.at(-1) || null;
    payload = entry ? {
      stepId: entry.stepId,
      type: entry.type,
      status: entry.status,
      result: entry.result,
      error: entry.error || null,
      variablesAfter: entry.variablesAfter,
      loopData: entry.loopData,
      loop: entry.loop,
      input: entry.input
    } : { message: "Chưa có node nào trong nhật ký" };
  } else if (tab === "steps") payload = snap.steps || {};
  else if (tab === "loopData") payload = snap.loopData || {};
  else if (tab === "loop") payload = snap.loop || null;
  else if (tab === "storage") payload = snap.storage || {};
  else payload = snap.variables || {};
  try {
    view.textContent = JSON.stringify(payload, null, 2);
  } catch {
    view.textContent = String(payload);
  }
}

function entryLogKey(entry) {
  return `${entry?.stepId || ""}|${entry?.index ?? ""}|${entry?.startedAt || ""}`;
}

function formatLogDetail(entry) {
  if (entry?.error) return entry.error;
  const result = entry?.result;
  if (result == null) return "—";
  if (typeof result === "string") return result;
  if (typeof result !== "object") return String(result);
  if (result.skipped) return result.message || "Đã bỏ qua";
  if (result.message) return String(result.message);
  if (result.break) return `Kết thúc vòng · ${result.loopId || ""}`.trim();
  if (result.continue === true) return `Lặp tiếp · #${result.iterations ?? "?"} · ${result.loopId || ""}`.trim();
  if (result.continue === false) return `Hết vòng · ${result.reason || "done"} · ${result.loopId || ""}`.trim();
  if (result.rows != null) return `${result.rows} dòng${result.sheet ? ` · ${result.sheet}` : ""}`;
  if (result.path) return String(result.path);
  if (result.url) return String(result.url);
  try { return JSON.stringify(result); } catch { return String(result); }
}

function highlightCanvasStep(stepId) {
  if (!stepId) return;
  state.selectedStepId = stepId;
  document.querySelectorAll(".step-card.flow-node.selected").forEach(el => {
    el.classList.remove("selected");
    el.querySelector(".node-selected-badge")?.remove();
  });
  const card = document.querySelector(`.step-card.flow-node[data-step-id="${CSS.escape(stepId)}"]`);
  if (!card) return;
  card.classList.add("selected");
  if (!card.querySelector(".run-now-badge") && !card.querySelector(".node-selected-badge")) {
    card.append(make("span", "node-selected-badge", "Đang chọn"));
  }
  card.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
}

function focusLogEntry(entry) {
  state.debugCtxEntry = entry;
  state.debugCtxTab = "entry";
  // Stay on Debug tab; only highlight the node on canvas.
  if (entry?.stepId) highlightCanvasStep(entry.stepId);
  renderDebugContext();
  const log = $("run-log");
  if (!log) return;
  const key = entryLogKey(entry);
  log.querySelectorAll(".log-entry").forEach(el => {
    el.classList.toggle("selected", el.dataset.entryKey === key);
  });
}

function renderRunLog() {
  const log = $("run-log");
  if (!log) return;
  const entries = state.run?.entries || [];
  const view = state.logView === "json" ? "json" : "user";
  log.dataset.view = view;
  log.replaceChildren();
  $("log-count").textContent = `${entries.length} sự kiện`;
  document.querySelectorAll(".log-view-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.logView === view);
  });
  const runError = getRunErrorMessage();
  const hasEntryError = entries.some(entry => entry?.error);
  if (runError && !hasEntryError) {
    const banner = make("div", "log-entry error log-run-error");
    const title = make("div", "log-title");
    title.append(
      make("span", "log-icon", "!"),
      make("span", "log-label", "Lỗi flow"),
      make("span", "log-status error", "error")
    );
    banner.append(title, make("div", "log-detail", runError));
    log.append(banner);
  }
  if (!entries.length && !runError) {
    log.append(make("div", "empty-log", "Chưa có hoạt động nào."));
    return;
  }
  if (!entries.length) return;
  const selectedKey = entryLogKey(state.debugCtxEntry);
  entries.forEach((entry, index) => {
    const key = entryLogKey(entry);
    const selected = key === selectedKey;
    const stepLabel = specs[entry.type]?.label || entry.type;
    const icon = specs[entry.type]?.icon || "•";
    if (view === "json") {
      const item = make("div", `log-entry log-json ${entry.status}${selected ? " selected" : ""}`);
      item.dataset.entryKey = key;
      item.title = "Bấm để highlight node · giữ tab Debug";
      const head = make("div", "log-json-head");
      head.append(
        make("span", "log-json-index", `#${index + 1}`),
        make("span", "", stepLabel),
        make("span", `log-status ${entry.status}`, entry.status)
      );
      const pre = make("pre", "log-json-body");
      try {
        pre.textContent = JSON.stringify({
          index: entry.index ?? index,
          stepId: entry.stepId,
          type: entry.type,
          status: entry.status,
          result: entry.result,
          error: entry.error || null,
          variablesAfter: entry.variablesAfter,
          loopData: entry.loopData,
          loop: entry.loop
        }, null, 2);
      } catch {
        pre.textContent = String(entry.result ?? entry.error ?? "");
      }
      item.append(head, pre);
      item.onclick = () => focusLogEntry(entry);
      log.append(item);
      return;
    }
    const item = make("div", `log-entry log-user ${entry.status}${selected ? " selected" : ""}`);
    item.dataset.entryKey = key;
    item.title = "Bấm để xem context · highlight node trên canvas";
    const title = make("div", "log-title");
    title.append(
      make("span", "log-icon", icon),
      make("span", "log-label", stepLabel),
      make("span", `log-status ${entry.status}`, entry.status)
    );
    item.append(title);
    const detail = formatLogDetail(entry);
    if (detail && detail !== "—") item.append(make("div", "log-detail", detail.slice(0, 500)));
    if (entry.startedAt) {
      item.append(make("div", "log-meta", new Date(entry.startedAt).toLocaleTimeString("vi-VN")));
    }
    item.onclick = () => focusLogEntry(entry);
    log.append(item);
  });
  const still = entries.find(e => entryLogKey(e) === selectedKey);
  state.debugCtxEntry = still || entries.at(-1);
  log.querySelector(".log-entry.selected, .log-entry:last-child")?.scrollIntoView({ block: "nearest" });
}

function getRunErrorMessage(run = state.run, batch = state.batch) {
  if (batch?.error) return String(batch.error);
  if (!run) return "";
  if (run.error) return String(run.error);
  const failed = [...(run.entries || [])].reverse().find(entry => entry?.status === "error" && entry.error);
  return failed?.error ? String(failed.error) : "";
}

function renderRunError() {
  const message = getRunErrorMessage();
  const show = Boolean(message && ["error", "cancelled"].includes(state.run?.status || state.batch?.status));
  for (const id of ["run-error", "debug-run-error"]) {
    const el = $(id);
    if (!el) continue;
    el.hidden = !show;
    el.textContent = show ? message : "";
    el.classList.toggle("is-cancelled", state.run?.status === "cancelled" || state.batch?.status === "cancelled");
  }
}

function renderRun() {
  const run = state.run || state.batch;
  const progress = getRunProgress();
  $("run-badge").className = `badge ${run?.status || "idle"}`;
  $("run-badge").textContent = statusLabel(run?.status);
  const err = getRunErrorMessage();
  $("run-summary").textContent = state.batch
    ? `Batch ${state.batch.profiles.length} profile · song song ${state.batch.concurrency || "?"} · nghỉ ${((state.batch.batchDelayMs || 0) / 1000)}s · ${state.batch.status}`
    : run
      ? `${run.flowName} · ${run.profile}${run.pausedAtStepId ? " · breakpoint" : ""}${err && run.status === "error" ? " · có lỗi" : ""}`
      : "Chọn profile rồi Chạy.";
  const canStop = Boolean(run && ["running", "paused"].includes(run.status));
  const stopPane = $("stop-run");
  if (stopPane) stopPane.disabled = !canStop;
  const stopTop = $("stop-flow");
  if (stopTop) {
    stopTop.hidden = !canStop;
    stopTop.disabled = !canStop;
  }
  const runBtn = $("run-flow");
  if (runBtn) runBtn.disabled = canStop;
  $("debug-controls").hidden = state.run?.status !== "paused";
  $("refresh-shot").disabled = !getSelectedRunProfiles().length;
  document.body.classList.toggle("body-flow-locked", ["running", "paused"].includes(run?.status));
  updateRunProgressHud(progress);
  renderRunError();
  renderRunLog();
  renderDebugContext();
}
async function refreshScreenshot() {
  const profile = getSelectedRunProfiles()[0] || state.run?.profile;
  if (!profile) return;
  const response = await fetch(`/api/profiles/${encodeURIComponent(profile)}/screenshot`);
  if (!response.ok) throw new Error("Không chụp được màn hình");
  const blob = await response.blob();
  $("screenshot").src = URL.createObjectURL(blob); $("screenshot").hidden = false; $("preview-empty").hidden = true;
}
async function startRun() {
  if (state.dirty) await saveFlow();
  const profiles = getSelectedRunProfiles();
  if (!profiles.length) return showToast("Chọn ít nhất một profile", true);
  try {
    assertSelectedProfilesMatchFlow(state.flow, profiles);
  } catch (error) {
    return showToast(error.message, true);
  }
  persistRunProfiles();
  persistRunBatchOptions();
  const concurrency = Math.max(1, Math.min(20, Number($("run-concurrency")?.value) || 2));
  const delaySec = Math.max(0, Math.min(3600, Number($("run-batch-delay")?.value) || 0));
  const batchDelayMs = Math.round(delaySec * 1000);
  const closeProfileAfter = $("run-close-profile")?.checked === true;
  const body = profiles.length > 1
    ? { profiles, concurrency, batchDelayMs, closeProfileAfter }
    : { profile: profiles[0], closeProfileAfter };
  const result = await api(`/api/flows/${state.flow.id}/run`, { method: "POST", body });
  if (result.profiles) { state.batch = result; state.run = null; }
  else { state.run = result; state.batch = null; }
  state.lastFollowedStepId = null;
  state.debugCtxEntry = null;
  state.debugCtxTab = "variables";
  renderRun(); renderSteps(); pollRun();
}
function pollRun() {
  clearInterval(state.poll);
  let ticks = 0;
  state.poll = setInterval(async () => {
    try {
      ticks += 1;
      if (ticks % 5 === 0) refreshProfiles().catch(() => {});
      if (state.batch) {
        state.batch = await api(`/api/batches/${state.batch.id}`);
        if (state.batch.runIds?.length) state.run = await api(`/api/runs/${state.batch.runIds.at(-1)}`);
        renderRun(); renderSteps();
        if (state.batch.status !== "running") {
          clearInterval(state.poll);
          refreshProfiles().catch(() => {});
          refreshScreenshot().catch(() => {});
          loadHistory();
          showRightTab("debug");
          const batchErr = getRunErrorMessage();
          if (batchErr && state.batch.status === "error") showToast(batchErr, true);
        }
      } else if (state.run) {
        state.run = await api(`/api/runs/${state.run.id}`);
        renderRun(); renderSteps();
        if (state.run.status === "paused" && state.pane !== "debug") {
          showRightTab("debug");
        }
        if (!["running", "paused"].includes(state.run.status)) {
          clearInterval(state.poll);
          refreshProfiles().catch(() => {});
          refreshScreenshot().catch(() => {});
          loadHistory();
          showRightTab("debug");
          const err = getRunErrorMessage();
          if (err && state.run.status === "error") showToast(err, true);
        }
      }
    } catch { clearInterval(state.poll); }
  }, 400);
}
async function stopRun() {
  if (state.batch) await api(`/api/batches/${state.batch.id}/cancel`, { method: "POST" });
  else if (state.run) await api(`/api/runs/${state.run.id}/cancel`, { method: "POST" });
}
async function resumeDebug(step = false) {
  if (!state.run?.id) return;
  await api(`/api/runs/${state.run.id}/${step ? "step" : "resume"}`, { method: "POST" });
  state.run.status = "running";
  renderRun();
}
async function loadHistory() {
  const data = await api("/api/runs");
  const list = $("history-list"); list.replaceChildren();
  for (const run of data.runs || []) {
    const item = make("div", "history-item");
    const top = make("div", "history-top"); top.append(make("strong", "", run.flowName), make("span", `badge ${run.status}`, statusLabel(run.status)));
    item.append(top, make("small", "", `${run.profile} · ${run.startedAt || ""}`));
    if (run.error) item.append(make("div", "history-error", String(run.error).slice(0, 160)));
    item.onclick = async () => {
      state.run = await api(`/api/runs/${run.id}`);
      state.batch = null;
      state.lastFollowedStepId = null;
      showRightTab("debug");
      renderRun();
      renderSteps();
    };
    list.append(item);
  }
}
async function refreshProfiles() {
  const data = await api("/api/profiles"); state.profiles = data.profiles || []; syncProfileSelect();
}

function addConfiguredStep(partial) {
  addStepAt(partial.type, state.flow.steps.length);
  const added = state.flow.steps.at(-1);
  Object.assign(added, partial, { id: added.id, type: added.type, position: added.position });
  markDirty(); renderSteps();
  return added;
}

async function openRecordDialog() {
  if (!state.profiles.length) await refreshProfiles();
  const select = $("record-profile"); select.replaceChildren();
  const selected = getSelectedRunProfiles();
  for (const profile of state.profiles) {
    const option = make("option", "", `${profile.name}${profile.is_running ? " ●" : ""}`);
    option.value = profile.name;
    if (selected.includes(profile.name) || profile.is_running) option.selected = true;
    select.append(option);
  }
  if (!select.value && state.profiles[0]) select.value = state.profiles[0].name;
  state.recordActive = false;
  state.recordedSteps = [];
  renderRecordedSteps();
  $("record-dialog").showModal();
  if (select.value) await refreshRecordCandidates();
}

async function refreshRecordCandidates() {
  const profile = $("record-profile").value;
  if (!profile) throw new Error("Chọn profile");
  $("record-page-info").textContent = "Đang quét...";
  $("record-candidates").replaceChildren(make("div", "palette-empty", "Đang đọc snapshot..."));
  const data = await api("/api/recording/snapshot", { method: "POST", body: { profile } });
  state.recordPage = data.page || {};
  $("record-page-info").textContent = data.page
    ? `${data.page.title || "(không tiêu đề)"} — ${data.page.url || ""}`
    : "Đã quét snapshot (không lấy được title/url).";
  const list = $("record-candidates"); list.replaceChildren();
  const candidates = data.candidates || [];
  if (!candidates.length) {
    list.append(make("div", "palette-empty", "Không tìm thấy ứng viên. Thử selector thủ công trong thư viện node."));
    return;
  }
  for (const item of candidates) {
    const button = make("button", "step-option"); button.type = "button";
    button.append(make("span", "", item.action === "type" ? "⌨" : "◎"), document.createTextNode(item.label));
    button.title = item.selector;
    button.onclick = () => {
      for (const step of item.steps || []) addConfiguredStep(step);
      showToast(`Đã thêm: ${item.label}`);
    };
    list.append(button);
  }
}

function renderRecordedSteps() {
  const box = $("record-live-events");
  if (!box) return;
  box.replaceChildren();
  const steps = state.recordedSteps || [];
  if (!steps.length) {
    box.append(make("div", "palette-empty", state.recordActive ? "Hãy thao tác trong browser profile…" : "Chưa có thao tác được ghi."));
  } else {
    steps.slice(-20).forEach((step, index) => {
      box.append(make("div", "record-event", `${Math.max(1, steps.length - 19) + index}. ${specs[step.type]?.label || step.type} · ${step.selector || step.url || step.key || ""}`));
    });
  }
  $("record-live-status").textContent = state.recordActive
    ? `Đang ghi · ${steps.length} bước đã nhận`
    : `Đã dừng · ${steps.length} bước`;
  $("record-start").disabled = state.recordActive;
  $("record-stop").disabled = !state.recordActive;
  $("record-add-events").disabled = !steps.length;
  $("record-profile").disabled = state.recordActive;
}

async function pollRecordedEvents() {
  if (!state.recordActive) return;
  const profile = $("record-profile").value;
  const data = await api("/api/recording/events", { method: "POST", body: { profile } });
  state.recordedSteps = data.steps || [];
  renderRecordedSteps();
}

async function startRecorder() {
  const profile = $("record-profile").value;
  if (!profile) throw new Error("Chọn profile");
  clearInterval(state.recordPoll);
  await api("/api/recording/start", { method: "POST", body: { profile } });
  state.recordActive = true;
  state.recordedSteps = [];
  renderRecordedSteps();
  state.recordPoll = setInterval(() => pollRecordedEvents().catch(error => {
    clearInterval(state.recordPoll);
    state.recordActive = false;
    renderRecordedSteps();
    showToast(error.message, true);
  }), 700);
}

async function stopRecorder() {
  const profile = $("record-profile").value;
  clearInterval(state.recordPoll);
  const data = await api("/api/recording/stop", { method: "POST", body: { profile } });
  state.recordActive = false;
  state.recordedSteps = data.steps || [];
  renderRecordedSteps();
}

function addRecordedSteps() {
  for (const step of state.recordedSteps || []) addConfiguredStep(step);
  showToast(`Đã thêm ${state.recordedSteps.length} thao tác vào flow`);
  state.recordedSteps = [];
  renderRecordedSteps();
}

function bind() {
  document.querySelectorAll(".nav-item").forEach(link => {
    link.addEventListener("click", event => {
      event.preventDefault();
      if (state.dirty && state.view === "workflows" && !confirm("Rời editor? Thay đổi chưa lưu sẽ mất.")) return;
      navigate(link.getAttribute("href"));
    });
  });
  window.addEventListener("popstate", () => {
    if (state.dirty && state.view === "workflows" && !confirm("Rời editor? Thay đổi chưa lưu sẽ mất.")) {
      history.pushState(null, "", `/workflows/${state.flow?.id || "new"}`);
      return;
    }
    state.dirty = false;
    applyRoute().catch(error => showToast(error.message, true));
  });
  $("refresh-connection").onclick = () => refreshConnection();
  $("refresh-developer")?.addEventListener("click", () => refreshDeveloper().catch(e => showToast(e.message, true)));
  $("refresh-webhooks")?.addEventListener("click", () => refreshWebhooks().catch(e => showToast(e.message, true)));
  $("new-webhook")?.addEventListener("click", () => openWebhookDialog(null).catch(e => showToast(e.message, true)));
  $("check-all-proxies")?.addEventListener("click", async () => {
    try {
      showToast("Đang kiểm tra sức khỏe toàn bộ kho Proxies...");
      const r = await api("/api/proxies/check-all", { method: "POST", body: { concurrency: 5 } });
      showToast(`Kiểm tra xong: ${r.healthy} khỏe · ${r.degraded} chậm · ${r.dead} lỗi`);
      refreshProxies();
    } catch (e) { showToast(e.message, true); }
  });
  $("vault-refresh-btn")?.addEventListener("click", () => refreshVaultStatus());
  $("vault-encrypt-btn")?.addEventListener("click", async () => {
    try {
      const r = await api("/api/security/encrypt-existing", { method: "POST" });
      showToast(`Đã mã hoá thêm ${r.migrated} bản ghi nhạy cảm bằng AES-256-GCM`);
      refreshVaultStatus();
    } catch (e) { showToast(e.message, true); }
  });
  $("backup-export-btn")?.addEventListener("click", () => {
    const incFiles = $("backup-include-files")?.checked ? "1" : "0";
    const incKey = $("backup-include-key")?.checked ? "1" : "0";
    if (incKey === "1" && !confirm("File backup sẽ chứa khóa giải mã .autoflow.key — hãy lưu ở nơi tuyệt đối bảo mật. Tiếp tục?")) return;
    window.open(`/api/backup/export?includeFiles=${incFiles}&includeKey=${incKey}`, "_blank");
  });
  $("backup-restore-btn")?.addEventListener("click", () => $("backup-restore-file")?.click());
  $("backup-restore-file")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!confirm(`Khôi phục toàn bộ dữ liệu từ "${file.name}"? Bản sao lưu an toàn của dữ liệu hiện tại sẽ được tạo tự động trong data/backups/.`)) return;
    try {
      if ($("backup-status-text")) $("backup-status-text").textContent = "Đang khôi phục workspace...";
      const buf = await file.arrayBuffer();
      const res = await fetch("/api/backup/restore", {
        method: "POST",
        headers: { "Content-Type": "application/zip" },
        body: buf
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Khôi phục thất bại");
      showToast(`Khôi phục thành công! (${data.restoredMetaFiles} profile meta, ${data.restoredUserFiles} files)`);
      if ($("backup-status-text")) $("backup-status-text").textContent = `✓ Đã khôi phục xong từ ${file.name}. Bản dự phòng lưu tại ${data.safetyBackupPath || "data/backups/"}`;
      refreshVaultStatus();
      refreshConnection();
    } catch (err) {
      showToast(err.message, true);
      if ($("backup-status-text")) $("backup-status-text").textContent = `✕ Lỗi: ${err.message}`;
    }
  });
  $("open-api-docs")?.addEventListener("click", () => {
    const frame = $("developer-docs-frame");
    if (frame) {
      frame.src = `/api-docs?t=${Date.now()}`;
      frame.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      location.assign("/api-docs");
    }
  });
  $("open-api-docs-tab")?.addEventListener("click", event => {
    // Prefer a real navigation/window open; Electron handles localhost in-app.
    event.preventDefault();
    window.open("/api-docs", "_blank", "noopener");
  });
  $("refresh-flows").onclick = () => loadFlowsList().catch(e => showToast(e.message, true));
  $("import-flow").onclick = () => $("import-flow-file").click();
  $("import-flow-file").onchange = async event => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      await importFlowFromFile(file);
    } catch (error) {
      showToast(error.message, true);
    }
  };
  $("flow-search").oninput = () => renderFlowsTable();
  $("flow-label-filter")?.addEventListener("change", () => renderFlowsTable());
  $("back-to-flows").onclick = () => {
    if (state.dirty && !confirm("Rời editor? Thay đổi chưa lưu sẽ mất.")) return;
    state.dirty = false;
    navigate("/workflows");
  };
  $("refresh-profiles-page").onclick = () => refreshProfilesPage();
  $("profile-search").oninput = () => renderProfilesTable();
  $("profile-filter").onchange = () => renderProfilesTable();
  $("profile-tag-filter")?.addEventListener("change", () => renderProfilesTable());
  $("tile-profiles")?.addEventListener("click", async () => {
    try {
      const r = await api("/api/profiles/tile", { method: "POST", body: { screenWidth: window.screen?.availWidth || 1440, screenHeight: window.screen?.availHeight || 900 } });
      showToast(r.count ? `Đã xếp ${r.count} cửa sổ Chrome (${r.grid.cols}×${r.grid.rows})` : "Chưa có profile nào đang chạy");
    } catch (e) { showToast(e.message, true); }
  });
  $("import-export-profiles")?.addEventListener("click", () => openProfilesImportExportDialog().catch(e => showToast(e.message, true)));
  $("open-templates")?.addEventListener("click", () => openTemplatesDialog().catch(e => showToast(e.message, true)));
  $("refresh-dashboard")?.addEventListener("click", () => refreshDashboard().catch(e => showToast(e.message, true)));
  $("new-profile").onclick = () => editProfile(null);
  $("social-accounts-close")?.addEventListener("click", () => $("social-accounts-dialog")?.close());
  $("social-accounts-cancel")?.addEventListener("click", () => $("social-accounts-dialog")?.close());
  $("social-accounts-save")?.addEventListener("click", () => {
    saveSocialAccounts().catch(error => showToast(error.message, true));
  });
  $("refresh-social-page")?.addEventListener("click", () => refreshSocialPage().catch(e => showToast(e.message, true)));
  $("social-search")?.addEventListener("input", () => renderSocialMatrix());
  $("social-status-filter")?.addEventListener("change", () => renderSocialMatrix());
  $("social-platform-filter")?.addEventListener("change", () => renderSocialMatrix());
  const closeSocialCell = () => $("social-cell-dialog")?.close();
  $("social-cell-close")?.addEventListener("click", closeSocialCell);
  $("social-cell-cancel")?.addEventListener("click", closeSocialCell);
  $("social-cell-save")?.addEventListener("click", () => {
    saveSocialCell().catch(error => showToast(error.message, true));
  });
  $("profile-check-all").onchange = event => {
    if (event.target.checked) state.profiles.forEach(p => state.selectedProfiles.add(p.name));
    else state.selectedProfiles.clear();
    renderProfilesTable();
  };
  $("profile-bulk").addEventListener("click", async event => {
    const action = event.target.dataset.bulk; if (!action) return;
    const names = [...state.selectedProfiles];
    if (!names.length) return;
    try {
      if (action === "assign-proxy") {
        await openFormDialog("Gán Proxy Pool cho " + names.length + " profile", [
          { name: "strategy", label: "Chiến lược phân bổ", type: "select", value: "unused-first", options: [
            { value: "unused-first", label: "Ưu tiên proxy chưa dùng" },
            { value: "round-robin", label: "Chia vòng tròn (round-robin)" },
            { value: "random", label: "Ngẫu nhiên" }
          ] }
        ], async body => {
          const r = await api("/api/profiles/bulk-assign-proxy", { method: "POST", body: { profiles: names, strategy: body.strategy } });
          showToast(`Đã gán proxy cho ${r.count} profile`);
          refreshProfilesPage();
        });
        return;
      }
      if (action === "tags") {
        await openFormDialog("Gắn Tag cho " + names.length + " profile", [
          { name: "mode", label: "Thao tác", type: "select", value: "add", options: [
            { value: "add", label: "Thêm tag" }, { value: "set", label: "Ghi đè tag" }, { value: "remove", label: "Gỡ tag" }
          ] },
          { name: "tags", label: "Tags (cách nhau bằng dấu phẩy)", value: "", placeholder: "facebook, team-a" }
        ], async body => {
          await api("/api/profiles/bulk-tags", { method: "POST", body: { profiles: names, mode: body.mode, tags: body.tags } });
          showToast(`Đã cập nhật tag cho ${names.length} profile`);
          refreshProfilesPage();
        });
        return;
      }
      if (action === "ip-check") {
        showToast(`Đang kiểm tra IP cho ${names.length} profile...`);
        const r = await api("/api/profiles/bulk-ip-check", { method: "POST", body: { profiles: names } });
        const okCount = (r.results || []).filter(x => x.ok).length;
        showToast(`Check IP xong: ${okCount}/${names.length} thành công`);
        refreshProfilesPage();
        return;
      }
      await api("/api/profiles/bulk", { method: "POST", body: { action, names } });
      state.selectedProfiles.clear(); refreshProfilesPage(); refreshConnection();
    } catch (e) { showToast(e.message, true); }
  });
  $("new-proxy").onclick = () => openFormDialog("Thêm proxy", [
    { name: "name", label: "Tên", value: "" }, { name: "value", label: "Giá trị", value: "", placeholder: "host:port:user:pass" }, { name: "notes", label: "Ghi chú", value: "" }
  ], async body => { await api("/api/proxies", { method: "POST", body }); refreshProxies(); showToast("Đã thêm proxy"); });
  $("new-schedule").onclick = () => openScheduleDialog().catch(error => showToast(error.message, true));
  $("schedule-search")?.addEventListener("input", () => renderSchedulesTable());
  $("schedule-filter-enabled")?.addEventListener("change", () => renderSchedulesTable());
  $("schedule-filter-kind")?.addEventListener("change", () => renderSchedulesTable());
  $("schedule-filter-status")?.addEventListener("change", () => renderSchedulesTable());
  const closeScheduleHistory = () => $("schedule-history-dialog")?.close();
  $("schedule-history-close")?.addEventListener("click", closeScheduleHistory);
  $("schedule-history-close-btn")?.addEventListener("click", closeScheduleHistory);
  $("schedule-history-refresh")?.addEventListener("click", () => {
    refreshScheduleHistory().catch(error => showToast(error.message, true));
  });
  $("new-table").onclick = () => openFormDialog("Tạo bảng", [
    { name: "name", label: "Tên bảng", value: "Sample" },
    { name: "rows", label: "Rows JSON", type: "textarea", value: '[{"id":1}]', rows: 6 }
  ], async body => {
    let rows = []; try { rows = JSON.parse(body.rows || "[]"); } catch { throw new Error("Rows phải là JSON"); }
    await api("/api/storage", { method: "POST", body: { name: body.name, rows } }); refreshStorage();
  });
  $("save-table-rows").onclick = async () => {
    if (!state.activeTableId) return;
    const table = state.tables.find(t => t.id === state.activeTableId);
    const rows = JSON.parse($("storage-rows").value || "[]");
    await api(`/api/storage/${state.activeTableId}`, { method: "PUT", body: { name: table.name, rows } });
    showToast("Đã lưu bảng"); refreshStorage();
  };
  $("refresh-logs").onclick = () => refreshLogs();
  $("logs-search")?.addEventListener("input", () => renderLogsTable());
  $("logs-filter-status")?.addEventListener("change", () => renderLogsTable());
  $("logs-filter-source")?.addEventListener("change", () => renderLogsTable());
  $("clear-logs").onclick = async () => {
    if (!confirm("Xóa toàn bộ logs đã lưu?")) return;
    await api("/api/logs", { method: "DELETE" });
    state.activeLogId = null;
    refreshLogs();
  };
  $("logs-detail-tabs")?.addEventListener("click", event => {
    const tab = event.target.closest(".debug-ctx-tab");
    if (!tab) return;
    state.logsDetailCtx = tab.dataset.logsCtx || "entries";
    renderLogsDetail();
  });
  $("logs-detail-view-toggle")?.addEventListener("click", event => {
    const btn = event.target.closest(".log-view-btn");
    if (!btn) return;
    state.logsDetailView = btn.dataset.logsView === "json" ? "json" : "user";
    renderLogsDetail();
  });
  $("logs-open-flow")?.addEventListener("click", async () => {
    const run = getActiveLogRun();
    if (!run?.flowId) return;
    try {
      state.run = await api(`/api/runs/${run.id}`).catch(() => run);
      state.batch = null;
      await navigate(`/workflows/${run.flowId}`);
      showRightTab("debug");
      renderRun();
      renderSteps();
    } catch (error) {
      showToast(error.message, true);
    }
  });
  $("new-extension").onclick = () => openFormDialog("Thêm extension", [
    { name: "name", label: "Tên", value: "" }, { name: "path", label: "Đường dẫn", value: "" }, { name: "notes", label: "Ghi chú", value: "" }
  ], async body => { await api("/api/extensions", { method: "POST", body }); refreshExtensions(); });
  $("settings-form").onsubmit = async event => {
    event.preventDefault();
    const form = event.target;
    await api("/api/settings", { method: "PUT", body: {
      chromeExecutablePath: form.chromeExecutablePath.value,
      concurrency: Number(form.concurrency.value),
      defaultHeadless: form.defaultHeadless.checked,
      defaultTurnstile: form.defaultTurnstile.checked,
      autoRecoverCrash: Boolean(form.autoRecoverCrash?.checked),
      telegramBotToken: form.telegramBotToken?.value || "",
      telegramChatId: form.telegramChatId?.value || "",
      discordWebhookUrl: form.discordWebhookUrl?.value || "",
      webhookUrl: form.webhookUrl?.value || "",
      notifyOnSuccess: Boolean(form.notifyOnSuccess?.checked),
      notifyOnError: Boolean(form.notifyOnError?.checked),
      notifyOnCrash: Boolean(form.notifyOnCrash?.checked)
    }});
    showToast("Đã lưu cài đặt"); refreshConnection();
  };
  $("test-notification")?.addEventListener("click", async () => {
    try {
      const r = await api("/api/notifications/test", { method: "POST", body: {} });
      showToast(r.ok ? "Đã gửi thông báo thử thành công!" : "Gửi thất bại — kiểm tra lại token/webhook", !r.ok);
    } catch (e) { showToast(e.message, true); }
  });
  bindCrawlerEvents();
  $("profile-tools-close")?.addEventListener("click", () => $("profile-tools-dialog")?.close());
  bindBrowserLive();

  $("toggle-node-library").onclick = () => setLibraryHidden(!$("view-workflows").classList.contains("library-hidden"));
  $("toggle-node-detail").onclick = () => setDetailHidden(!$("view-workflows").classList.contains("detail-hidden"));
  $("collapse-node-library").onclick = () => setLibraryHidden(true);
  $("collapse-node-detail").onclick = () => setDetailHidden(true);
  $("reopen-node-library").onclick = () => setLibraryHidden(false);
  $("reopen-node-detail").onclick = () => setDetailHidden(false);
  syncPanelToggleUi();
  $("new-flow").onclick = () => navigate("/workflows/new");
  $("export-flow").onclick = () => exportCurrentFlow().catch(e => showToast(e.message, true));
  $("save-flow").onclick = () => saveFlow().catch(e => showToast(e.message, true));
  $("run-flow").onclick = () => startRun().catch(e => showToast(e.message, true));
  $("stop-run").onclick = () => stopRun().catch(e => showToast(e.message, true));
  $("stop-flow")?.addEventListener("click", () => stopRun().catch(e => showToast(e.message, true)));
  $("debug-continue").onclick = () => resumeDebug(false).catch(e => showToast(e.message, true));
  $("debug-next").onclick = () => resumeDebug(true).catch(e => showToast(e.message, true));
  $("debug-ctx-tabs")?.addEventListener("click", event => {
    const tab = event.target.closest(".debug-ctx-tab");
    if (!tab) return;
    state.debugCtxTab = tab.dataset.ctx || "variables";
    renderDebugContext();
  });
  $("log-view-toggle")?.addEventListener("click", event => {
    const btn = event.target.closest(".log-view-btn");
    if (!btn) return;
    state.logView = btn.dataset.logView === "json" ? "json" : "user";
    renderRunLog();
  });
  $("refresh-shot").onclick = () => refreshScreenshot().catch(e => showToast(e.message, true));
  $("refresh-profiles").onclick = () => refreshProfiles().catch(e => showToast(e.message, true));
  $("run-profiles-select-all")?.addEventListener("click", () => selectAllRunProfiles());
  $("run-profiles-clear")?.addEventListener("click", () => clearRunProfiles());
  $("run-concurrency")?.addEventListener("change", persistRunBatchOptions);
  $("run-batch-delay")?.addEventListener("change", persistRunBatchOptions);
  $("run-close-profile")?.addEventListener("change", persistRunBatchOptions);
  loadRunBatchOptions();
  $("flow-variables").oninput = () => markDirty();
  $("open-record").onclick = () => openRecordDialog().catch(e => showToast(e.message, true));
  $("record-close").onclick = () => {
    if (state.recordActive) stopRecorder().catch(() => {});
    $("record-dialog").close();
  };
  $("record-refresh").onclick = () => refreshRecordCandidates().catch(e => showToast(e.message, true));
  $("record-start").onclick = () => startRecorder().catch(e => showToast(e.message, true));
  $("record-stop").onclick = () => stopRecorder().catch(e => showToast(e.message, true));
  $("record-add-events").onclick = () => addRecordedSteps();
  $("record-add-navigate").onclick = () => {
    const url = state.recordPage?.url;
    if (!url) return showToast("Chưa có URL trang", true);
    addConfiguredStep({ type: "navigate", url });
    showToast("Đã thêm bước mở URL");
  };
  $("delete-flow").onclick = async () => {
    if (!state.flow?.id) {
      state.dirty = false;
      return navigate("/workflows");
    }
    if (!confirm("Xóa flow này?")) return;
    await api(`/api/flows/${state.flow.id}`, { method: "DELETE" });
    state.flow = null; state.dirty = false;
    showToast("Đã xóa flow");
    navigate("/workflows");
  };
  $("auto-layout").onclick = () => autoLayout();
  $("add-step").onclick = () => $("add-dialog").showModal();
  $("add-step-bottom").onclick = () => $("add-dialog").showModal();
  $("flow-name").oninput = () => { state.flow.name = $("flow-name").value; $("breadcrumb-name").textContent = state.flow.name; markDirty(); };
  $("flow-description").oninput = () => { state.flow.description = $("flow-description").value; markDirty(); };
  $("tab-node").onclick = () => showRightTab("node");
  $("tab-run").onclick = () => showRightTab("run");
  $("tab-debug").onclick = () => showRightTab("debug");
  $("tab-history").onclick = () => showRightTab("history");
  const options = $("step-options");
  for (const [type, spec] of Object.entries(specs)) {
    const button = make("button", "step-option"); button.type = "button";
    button.append(make("span", "", spec.icon), document.createTextNode(spec.label));
    button.onclick = () => { addStepAt(type, state.flow.steps.length); $("add-dialog").close(); };
    options.append(button);
  }
  $("node-search").addEventListener("input", event => renderPalette(event.target.value));
  renderPalette(); setupCanvasDnD(); setupCanvasPan(); setupZoom();
  window.addEventListener("beforeunload", event => { if (state.dirty) event.preventDefault(); });
}

/* -------- Browser Live Inspector (AutoFlow v1 enhanced) -------- */
function blLog(msg, isErr = false) {
  const el = $("bl-log");
  if (!el) return;
  const line = `[${new Date().toLocaleTimeString("vi")}] ${isErr ? "ERR: " : ""}${msg}`;
  el.textContent = el.textContent === "Sẵn sàng." ? line : `${line}\n${el.textContent}`.slice(0, 12000);
}

async function refreshBrowserLivePage() {
  try {
    const data = await api("/api/profiles");
    state.profiles = data.profiles || [];
    const sel = $("bl-profile");
    if (!sel) return;
    const prev = state.browserLiveProfile || sel.value || state.profiles[0]?.name || "default";
    sel.replaceChildren();
    for (const p of state.profiles) {
      const opt = document.createElement("option");
      opt.value = p.name;
      opt.textContent = `${p.is_running ? "● " : "○ "}${p.name}`;
      sel.append(opt);
    }
    if (state.profiles.some(p => p.name === prev)) sel.value = prev;
    state.browserLiveProfile = sel.value;
    await refreshBrowserLiveStatus();
  } catch (e) {
    showToast(e.message, true);
  }
}

async function refreshBrowserLiveStatus() {
  const profile = $("bl-profile")?.value || "default";
  const st = await api(`/api/browser/status?profile=${encodeURIComponent(profile)}`);
  const badge = $("bl-status-badge");
  if (badge) {
    badge.className = `badge ${st.browserRunning ? "running" : "idle"}`;
    badge.textContent = st.browserRunning ? `Đang chạy · ${(st.pages || []).length} tab` : "Đã tắt";
  }
  const pageSel = $("bl-page");
  if (pageSel) {
    const prev = pageSel.value;
    pageSel.replaceChildren(make("option", "", "-- Chọn tab --"));
    pageSel.firstChild.value = "";
    for (const id of st.pages || []) {
      const opt = document.createElement("option");
      opt.value = id;
      opt.textContent = id;
      pageSel.append(opt);
    }
    if (st.pages?.includes(prev)) pageSel.value = prev;
    else if (st.pages?.length) pageSel.value = st.pages[0];
  }
}

function bindBrowserLive() {
  const getCtx = () => ({ profile: $("bl-profile")?.value || "default", pageId: $("bl-page")?.value || "" });
  $("bl-profile")?.addEventListener("change", () => {
    state.browserLiveProfile = $("bl-profile").value;
    refreshBrowserLiveStatus().catch(e => blLog(e.message, true));
  });
  $("bl-refresh")?.addEventListener("click", () => refreshBrowserLivePage());
  $("bl-clear-log")?.addEventListener("click", () => { if ($("bl-log")) $("bl-log").textContent = "Sẵn sàng."; });
  $("bl-launch")?.addEventListener("click", async () => {
    const { profile } = getCtx();
    try {
      const r = await api("/api/browser/launch", { method: "POST", body: { profile } });
      blLog(r.message || "Đã mở browser");
      await refreshBrowserLivePage();
      refreshConnection();
    } catch (e) { blLog(e.message, true); }
  });
  $("bl-stop")?.addEventListener("click", async () => {
    const { profile } = getCtx();
    try {
      const r = await api("/api/browser/close", { method: "POST", body: { profile } });
      blLog(r.message || "Đã đóng browser");
      await refreshBrowserLivePage();
      refreshConnection();
    } catch (e) { blLog(e.message, true); }
  });
  $("bl-new-tab")?.addEventListener("click", async () => {
    const { profile } = getCtx();
    try {
      const r = await api("/api/browser/page", { method: "POST", body: { profile } });
      blLog(`Tạo tab: ${r.pageId || r.error}`);
      await refreshBrowserLiveStatus();
    } catch (e) { blLog(e.message, true); }
  });
  $("bl-close-tab")?.addEventListener("click", async () => {
    const { profile, pageId } = getCtx();
    if (!pageId) return blLog("Chọn tab trước", true);
    try {
      await api("/api/browser/page/close", { method: "POST", body: { profile, pageId } });
      blLog(`Đã đóng tab ${pageId}`);
      await refreshBrowserLiveStatus();
    } catch (e) { blLog(e.message, true); }
  });
  $("bl-navigate")?.addEventListener("click", async () => {
    const { profile, pageId } = getCtx();
    const url = ($("bl-url")?.value || "").trim();
    if (!url) return blLog("Nhập URL", true);
    try {
      const r = await api("/api/browser/navigate", { method: "POST", body: { profile, pageId: pageId || undefined, url } });
      blLog(r.ok ? `Đã mở: ${r.url}` : (r.error || "Lỗi"), !r.ok);
    } catch (e) { blLog(e.message, true); }
  });
  $("bl-click")?.addEventListener("click", async () => {
    const { profile, pageId } = getCtx();
    const sel = ($("bl-xpath")?.value || "").trim();
    const idx = Number($("bl-index")?.value || 0);
    if (!sel) return blLog("Nhập XPath/CSS", true);
    const body = /^\s*[\(\/]/.test(sel) ? { profile, pageId: pageId || undefined, xpath: sel, index: idx } : { profile, pageId: pageId || undefined, selector: sel };
    try {
      const r = await api("/api/browser/click", { method: "POST", body });
      blLog(r.ok ? `Đã click ${sel}` : r.error, !r.ok);
    } catch (e) { blLog(e.message, true); }
  });
  $("bl-type")?.addEventListener("click", async () => {
    const { profile, pageId } = getCtx();
    const sel = ($("bl-xpath")?.value || "").trim();
    const idx = Number($("bl-index")?.value || 0);
    const text = $("bl-type-text")?.value || "";
    if (!sel) return blLog("Nhập XPath/CSS", true);
    const body = /^\s*[\(\/]/.test(sel) ? { profile, pageId: pageId || undefined, xpath: sel, text, index: idx } : { profile, pageId: pageId || undefined, selector: sel, text };
    try {
      const r = await api("/api/browser/type", { method: "POST", body });
      blLog(r.ok ? `Đã nhập vào ${sel}` : r.error, !r.ok);
    } catch (e) { blLog(e.message, true); }
  });
  $("bl-scroll")?.addEventListener("click", async () => {
    const { profile, pageId } = getCtx();
    const xpath = ($("bl-xpath")?.value || "").trim();
    if (!xpath) return blLog("Nhập XPath", true);
    try {
      const r = await api("/api/browser/scroll", { method: "POST", body: { profile, pageId: pageId || undefined, xpath, index: Number($("bl-index")?.value || 0) } });
      blLog(r.ok ? "Đã scroll vào view" : r.error, !r.ok);
    } catch (e) { blLog(e.message, true); }
  });
  $("bl-html")?.addEventListener("click", async () => {
    const { profile, pageId } = getCtx();
    const xpath = ($("bl-xpath")?.value || "").trim();
    if (!xpath) return blLog("Nhập XPath", true);
    try {
      const r = await api("/api/browser/element-html", { method: "POST", body: { profile, pageId: pageId || undefined, xpath, index: Number($("bl-index")?.value || 0) } });
      blLog(r.ok ? r.html : r.error, !r.ok);
    } catch (e) { blLog(e.message, true); }
  });
  $("bl-pick")?.addEventListener("click", () => {
    const { profile } = getCtx();
    runVisualPicker(profile, (picked) => {
      if ($("bl-xpath")) $("bl-xpath").value = picked.css || picked.xpath;
      blLog(`Đã chọn phần tử: ${picked.css} (XPath: ${picked.xpath})`);
    });
  });
  $("bl-screenshot")?.addEventListener("click", async () => {
    const { profile, pageId } = getCtx();
    try {
      const r = await api("/api/browser/screenshot", { method: "POST", body: { profile, pageId: pageId || undefined, fullPage: $("bl-fullpage")?.checked } });
      if (r.ok && r.image) {
        $("bl-shot-img").src = `data:image/png;base64,${r.image}`;
        $("bl-shot-img").hidden = false;
        $("bl-shot-empty").hidden = true;
        blLog("Đã chụp màn hình");
      } else blLog(r.error || "Lỗi chụp ảnh", true);
    } catch (e) { blLog(e.message, true); }
  });
  $("bl-fetch-elements")?.addEventListener("click", async () => {
    const { profile, pageId } = getCtx();
    const xpath = ($("bl-el-xpath")?.value || "").trim();
    const type = $("bl-el-type")?.value || "links";
    try {
      const r = await api("/api/browser/elements", { method: "POST", body: { profile, pageId: pageId || undefined, ...(xpath ? { xpath } : { type }) } });
      if (!r.ok) return blLog(r.error || "Lỗi quét", true);
      $("bl-el-count").textContent = `${r.count} phần tử (${r.xpath})`;
      if ($("bl-xpath")) $("bl-xpath").value = r.xpath;
      const tbody = $("bl-elements-table").querySelector("tbody");
      tbody.replaceChildren();
      for (const el of (r.elements || []).slice(0, 150)) {
        const tr = make("tr");
        const act = make("div", "row-actions");
        const mkB = (label, fn) => { const b = make("button", "button button-ghost", label); b.type = "button"; b.onclick = fn; return b; };
        act.append(
          mkB("Click", async () => {
            const res = await api("/api/browser/click-index", { method: "POST", body: { profile, pageId: pageId || undefined, xpath: r.xpath, index: el.index } });
            blLog(res.ok ? `Click #${el.index}` : res.error, !res.ok);
          }),
          mkB("HTML", async () => {
            const res = await api("/api/browser/element-html", { method: "POST", body: { profile, pageId: pageId || undefined, xpath: r.xpath, index: el.index } });
            blLog(res.ok ? res.html : res.error, !res.ok);
          })
        );
        const tdAct = make("td"); tdAct.append(act);
        tr.append(
          make("td", "", String(el.index)),
          make("td", "", el.tagName),
          make("td", "", (el.text || el.value || "—").slice(0, 80)),
          make("td", "", (el.href || el.name || el.id || "—").slice(0, 80)),
          tdAct
        );
        tbody.append(tr);
      }
      blLog(`Quét được ${r.count} phần tử (${r.xpath})`);
    } catch (e) { blLog(e.message, true); }
  });
}

/* -------- Visual Element Picker -------- */
let pickerPollTimer = null;
async function runVisualPicker(profile, onPicked) {
  if (!profile) return showToast("Hãy chọn một profile đang mở", true);
  if (pickerPollTimer) { clearInterval(pickerPollTimer); pickerPollTimer = null; }
  try {
    await api("/api/picker/start", { method: "POST", body: { profile } });
    showToast(`Picker đã bật trên Chrome (${profile}) — click phần tử cần chọn (ESC để hủy)`);
    let ticks = 0;
    pickerPollTimer = setInterval(async () => {
      ticks++;
      if (ticks > 180) {
        clearInterval(pickerPollTimer); pickerPollTimer = null;
        api("/api/picker/stop", { method: "POST", body: { profile } }).catch(() => {});
        return;
      }
      try {
        const res = await api(`/api/picker/result?profile=${encodeURIComponent(profile)}`);
        if (res.picked) {
          clearInterval(pickerPollTimer); pickerPollTimer = null;
          onPicked(res.picked);
        } else if (res.cancelled || !res.active) {
          clearInterval(pickerPollTimer); pickerPollTimer = null;
          if (res.cancelled) showToast("Đã hủy chọn phần tử");
        }
      } catch {
        clearInterval(pickerPollTimer); pickerPollTimer = null;
      }
    }, 500);
  } catch (e) {
    showToast(`Không bật được Picker (hãy mở Chrome cho profile "${profile}" trước): ${e.message}`, true);
  }
}

/* -------- Workflow Templates Dialog -------- */
async function openTemplatesDialog() {
  const dlg = $("profile-tools-dialog");
  $("profile-tools-title").textContent = "✦ Mẫu Workflow có sẵn";
  $("profile-tools-hint").textContent = "Chọn mẫu để tạo nhanh một workflow hoàn chỉnh và mở ngay trong Editor.";
  const body = $("profile-tools-body");
  const actions = $("profile-tools-actions");
  body.replaceChildren(make("div", "field-hint", "Đang tải mẫu..."));
  actions.replaceChildren();
  dlg.showModal();
  const data = await api("/api/templates");
  body.replaceChildren();
  for (const tpl of data.templates || []) {
    const card = make("div", "tpl-card");
    const info = make("div");
    info.append(
      make("strong", "", `${tpl.name} (${tpl.stepCount} node)`),
      make("div", "muted", `[${tpl.category}] ${tpl.description}`)
    );
    const btn = make("button", "button button-primary", "Dùng mẫu");
    btn.type = "button";
    btn.onclick = async () => {
      try {
        const created = await api(`/api/templates/${encodeURIComponent(tpl.id)}/use`, { method: "POST", body: {} });
        dlg.close();
        showToast(`Đã tạo workflow "${created.name}"`);
        await navigate(`/workflows/${created.id}`);
      } catch (e) { showToast(e.message, true); }
    };
    card.append(info, btn);
    body.append(card);
  }
}

/* -------- Profiles Import / Export Dialog -------- */
async function openProfilesImportExportDialog() {
  const dlg = $("profile-tools-dialog");
  $("profile-tools-title").textContent = "⇅ Import / Export Profiles";
  $("profile-tools-hint").textContent = "Xuất JSON tất cả profile hiện có, hoặc dán JSON / danh sách dòng (name,proxy,os_type,tags) để tạo hàng loạt.";
  const body = $("profile-tools-body");
  const actions = $("profile-tools-actions");
  const ta = make("textarea", "input");
  ta.rows = 10;
  ta.style.fontFamily = "var(--mono, monospace)";
  ta.style.fontSize = "12px";
  ta.placeholder = 'Ví dụ mỗi dòng:\nacc1,http://user:pass@1.2.3.4:8080,macos,team-a\nacc2,,macos,team-b\n\nHoặc dán mảng JSON từ nút Export.';
  body.replaceChildren(ta);

  const exportBtn = make("button", "button button-outline", "⤓ Tải JSON hiện tại");
  exportBtn.type = "button";
  exportBtn.onclick = async () => {
    const data = await api("/api/profiles/export");
    ta.value = JSON.stringify(data.profiles || [], null, 2);
    showToast(`Đã tải ${data.total} profile`);
  };
  const importBtn = make("button", "button button-primary", "⇑ Import Profiles");
  importBtn.type = "button";
  importBtn.onclick = async () => {
    const raw = ta.value.trim();
    if (!raw) return showToast("Nhập dữ liệu trước khi import", true);
    let profiles = [];
    if (raw.startsWith("[") || raw.startsWith("{")) {
      const parsed = JSON.parse(raw);
      profiles = Array.isArray(parsed) ? parsed : (parsed.profiles || []);
    } else {
      for (const line of raw.split(/\r?\n/)) {
        const t = line.trim();
        if (!t || t.startsWith("#")) continue;
        const [name, proxy = "", os_type = "", ...restTags] = t.split(",").map(s => s.trim());
        if (name) profiles.push({ name, proxy, os_type: os_type || undefined, tags: restTags.join(",") });
      }
    }
    const r = await api("/api/profiles/import", { method: "POST", body: { profiles } });
    dlg.close();
    showToast(`Import xong: tạo ${r.created.length}, bỏ qua ${r.skipped.length}`);
    refreshProfilesPage(); refreshConnection();
  };
  actions.replaceChildren(exportBtn, importBtn);
  dlg.showModal();
}

/* -------- Dashboard Analytics -------- */
async function refreshDashboard() {
  try {
    const data = await api("/api/analytics/summary");
    const k = data.kpis || {};
    const kpiWrap = $("dash-kpis");
    if (kpiWrap) {
      const cards = [
        ["Profiles", `${k.profilesRunning || 0} / ${k.profilesTotal || 0}`, "Đang chạy / Tổng số"],
        ["Workflows & Crawlers", `${k.workflowsTotal || 0} / ${k.crawlersTotal || 0}`, "Workflow / Crawler job"],
        ["Tỷ lệ thành công", `${k.successRate ?? 100}%`, `${k.successRuns || 0} thành công · ${k.errorRuns || 0} lỗi`],
        ["Thời gian chạy TB", k.avgDurationMs ? `${(k.avgDurationMs / 1000).toFixed(1)}s` : "—", `Tổng ${k.totalRuns || 0} lượt chạy`],
        ["Lịch tự động", `${k.schedulesEnabled || 0} / ${k.schedulesTotal || 0}`, "Đang bật / Tổng số"],
        ["Chrome Crash", String(k.crashCount || 0), "Sự cố gần đây"]
      ];
      kpiWrap.replaceChildren(...cards.map(([label, val, sub]) => {
        const c = make("div", "dash-kpi");
        c.append(make("div", "kpi-label", label), make("div", "kpi-value", val), make("div", "kpi-sub", sub));
        return c;
      }));
    }

    const chart = $("dash-chart");
    if (chart) {
      const daily = data.daily || [];
      const maxVal = Math.max(1, ...daily.map(d => d.total));
      chart.replaceChildren(...daily.map(d => {
        const col = make("div", "dash-bar-col");
        const stack = make("div", "dash-bar-stack");
        const totalH = Math.round((d.total / maxVal) * 115);
        stack.style.height = `${Math.max(4, totalH)}px`;
        if (d.success) {
          const okBar = make("div", "dash-bar-ok");
          okBar.style.height = `${Math.round((d.success / Math.max(1, d.total)) * 100)}%`;
          okBar.title = `Thành công: ${d.success}`;
          stack.append(okBar);
        }
        if (d.error) {
          const errBar = make("div", "dash-bar-err");
          errBar.style.height = `${Math.round((d.error / Math.max(1, d.total)) * 100)}%`;
          errBar.title = `Lỗi: ${d.error}`;
          stack.append(errBar);
        }
        col.append(make("span", "dash-bar-num", String(d.total)), stack, make("span", "dash-bar-label", d.label));
        return col;
      }));
    }

    const topBody = $("dash-top-flows")?.querySelector("tbody");
    if (topBody) {
      topBody.replaceChildren();
      for (const f of data.topWorkflows || []) {
        const tr = make("tr");
        tr.append(make("td", "", f.flowName), make("td", "", String(f.total)), make("td", "", `${f.successRate}% (${f.success}/${f.total})`));
        topBody.append(tr);
      }
      if (!data.topWorkflows?.length) {
        const tr = make("tr"); const td = make("td", "muted", "Chưa có dữ liệu chạy."); td.colSpan = 3; tr.append(td); topBody.append(tr);
      }
    }

    const errBox = $("dash-errors");
    if (errBox) {
      errBox.replaceChildren();
      for (const e of data.recentErrors || []) {
        const item = make("div", "dash-list-item");
        item.append(make("strong", "", `${e.flowName} · ${e.profile}`), make("div", "run-error", e.error), make("small", "muted", formatDateTime(e.startedAt)));
        errBox.append(item);
      }
      if (!data.recentErrors?.length) errBox.append(make("div", "field-hint", "✓ Không có lỗi gần đây."));
    }

    const crashBox = $("dash-crashes");
    if (crashBox) {
      crashBox.replaceChildren();
      for (const c of data.crashEvents || []) {
        const item = make("div", "dash-list-item");
        item.append(make("strong", "", `Profile: ${c.profile}`), make("div", "", c.recovered ? "✓ Đã tự mở lại" : "Đóng đột ngột"), make("small", "muted", formatDateTime(c.at)));
        crashBox.append(item);
      }
      if (!data.crashEvents?.length) crashBox.append(make("div", "field-hint", "✓ Chưa ghi nhận crash Chrome nào."));
    }
  } catch (e) { showToast(e.message, true); }
}

/* -------- Visual Crawler Studio -------- */
const crawlerState = { list: [], activeId: null, activeRunId: null, pollTimer: null };

function createCrawlerFieldRow(container, field = {}) {
  const row = make("div", "cr-field-row");
  const nameIn = make("input", "input"); nameIn.placeholder = "Tên cột (vd: title)"; nameIn.value = field.name || "";
  const selIn = make("input", "input"); selIn.placeholder = "CSS hoặc XPath"; selIn.value = field.selector || "";
  const typeSel = make("select", "input");
  for (const [v, l] of [["text", "Text"], ["href", "Link (href)"], ["src", "Ảnh (src)"], ["html", "HTML"], ["attr", "Attribute"]]) {
    typeSel.append(new Option(l, v));
  }
  typeSel.value = field.type || "text";
  const attrIn = make("input", "input"); attrIn.placeholder = "Tên attr / Regex"; attrIn.value = field.type === "attr" ? (field.attr || "") : (field.regex || "");
  const pickBtn = make("button", "button button-outline", "⌖"); pickBtn.type = "button"; pickBtn.title = "Chọn trên trang";
  pickBtn.onclick = () => {
    const prof = (($("cr-profiles")?.value || "default").split(",")[0] || "default").trim();
    runVisualPicker(prof, (picked) => {
      selIn.value = picked.css || picked.xpath;
      updateCrawlerJsonPreview();
      showToast(`Đã chọn: ${selIn.value}`);
    });
  };
  const delBtn = make("button", "icon-button danger", "×"); delBtn.type = "button";
  delBtn.onclick = () => { row.remove(); updateCrawlerJsonPreview(); };
  for (const el of [nameIn, selIn, typeSel, attrIn]) el.addEventListener("input", updateCrawlerJsonPreview);
  row.append(nameIn, selIn, typeSel, attrIn, pickBtn, delBtn);
  container.append(row);
}

function readFieldRows(container) {
  const rows = [];
  for (const r of container.querySelectorAll(".cr-field-row")) {
    const [nameIn, selIn, typeSel, attrIn] = r.querySelectorAll("input, select");
    const name = nameIn.value.trim();
    const selector = selIn.value.trim();
    const type = typeSel.value;
    if (!name && !selector) continue;
    rows.push({
      name,
      selector,
      type,
      attr: type === "attr" ? attrIn.value.trim() : "",
      regex: type === "attr" ? "" : attrIn.value.trim()
    });
  }
  return rows;
}

function collectCrawlerPayload() {
  const profiles = ($("cr-profiles")?.value || "default").split(",").map(s => s.trim()).filter(Boolean);
  return {
    id: crawlerState.activeId || undefined,
    name: ($("cr-name")?.value || "").trim(),
    config: {
      startUrls: ($("cr-urls")?.value || "").split(/\r?\n/).map(s => s.trim()).filter(Boolean),
      storageTable: ($("cr-storage")?.value || "").trim(),
      extractor: {
        containerSelector: ($("cr-container")?.value || "").trim(),
        fields: readFieldRows($("cr-fields"))
      },
      pagination: {
        mode: $("cr-pag-mode")?.value || "none",
        selector: ($("cr-pag-selector")?.value || "").trim(),
        paramName: ($("cr-pag-param")?.value || "page").trim(),
        maxPages: Number($("cr-pag-max")?.value) || 1,
        delayMs: Number($("cr-pag-delay")?.value) || 1200
      },
      followLinks: {
        enabled: Boolean($("cr-fl-enabled")?.checked),
        selector: ($("cr-fl-selector")?.value || "").trim(),
        maxLinksPerPage: Number($("cr-fl-max")?.value) || 10,
        fields: readFieldRows($("cr-fl-fields"))
      },
      pool: { profiles: profiles.length ? profiles : ["default"], concurrency: 1 },
      rateLimit: { delayMs: Number($("cr-rate-delay")?.value) || 800 },
      network: {
        blockResourceTypes: ($("cr-block-types")?.value || "").split(/[,;\s]+/).map(s => s.trim()).filter(Boolean),
        blockUrlPatterns: ($("cr-block-urls")?.value || "").split(/[\r\n,]+/).map(s => s.trim()).filter(Boolean),
        captureApiUrlPattern: ($("cr-api-pattern")?.value || "").trim(),
        captureApiJsonPath: ($("cr-api-jsonpath")?.value || "").trim(),
        maxProxyRetries: Number($("cr-proxy-retries")?.value) || 0
      },
      dedupe: {
        enabled: Boolean($("cr-dedupe-enabled")?.checked),
        keyFields: ($("cr-dedupe-keys")?.value || "").split(/[,;\s]+/).map(s => s.trim()).filter(Boolean),
        mode: $("cr-dedupe-mode")?.value || "skip",
        persistAcrossRuns: $("cr-dedupe-persist")?.checked !== false,
        notifyOnNewItems: Boolean($("cr-dedupe-notify")?.checked)
      }
    }
  };
}

function updateCrawlerJsonPreview() {
  const pre = $("cr-json-preview");
  if (!pre) return;
  try { pre.textContent = JSON.stringify(collectCrawlerPayload().config, null, 2); } catch {}
}

function syncCrawlerConditionalUI() {
  const mode = $("cr-pag-mode")?.value || "none";
  if ($("cr-pag-sel-wrap")) $("cr-pag-sel-wrap").hidden = mode !== "click";
  if ($("cr-pag-param-wrap")) $("cr-pag-param-wrap").hidden = mode !== "url_param";
  if ($("cr-fl-body")) $("cr-fl-body").hidden = !$("cr-fl-enabled")?.checked;
  if ($("cr-dedupe-body")) $("cr-dedupe-body").hidden = !$("cr-dedupe-enabled")?.checked;
  updateCrawlerJsonPreview();
}

function loadCrawlerIntoForm(crawler = null) {
  crawlerState.activeId = crawler?.id || null;
  const cfg = crawler?.config || {};
  $("crawler-editor-title").textContent = crawler ? `Sửa: ${crawler.name}` : "Tạo Crawler mới";
  $("cr-name").value = crawler?.name || "";
  $("cr-storage").value = cfg.storageTable || "";
  $("cr-profiles").value = (cfg.pool?.profiles || ["default"]).join(", ");
  $("cr-rate-delay").value = cfg.rateLimit?.delayMs ?? 800;
  $("cr-urls").value = (cfg.startUrls || []).join("\n");
  $("cr-container").value = cfg.extractor?.containerSelector || "";
  const fWrap = $("cr-fields"); fWrap.replaceChildren();
  const fields = cfg.extractor?.fields?.length ? cfg.extractor.fields : [{ name: "title", selector: "h1", type: "text" }];
  fields.forEach(f => createCrawlerFieldRow(fWrap, f));

  $("cr-pag-mode").value = cfg.pagination?.mode || "none";
  $("cr-pag-selector").value = cfg.pagination?.selector || "";
  $("cr-pag-param").value = cfg.pagination?.paramName || "page";
  $("cr-pag-max").value = cfg.pagination?.maxPages ?? 3;
  $("cr-pag-delay").value = cfg.pagination?.delayMs ?? 1200;

  $("cr-fl-enabled").checked = Boolean(cfg.followLinks?.enabled);
  $("cr-fl-selector").value = cfg.followLinks?.selector || "";
  $("cr-fl-max").value = cfg.followLinks?.maxLinksPerPage ?? 10;
  const flWrap = $("cr-fl-fields"); flWrap.replaceChildren();
  (cfg.followLinks?.fields || []).forEach(f => createCrawlerFieldRow(flWrap, f));

  if ($("cr-block-types")) $("cr-block-types").value = (cfg.network?.blockResourceTypes || []).join(", ");
  if ($("cr-block-urls")) $("cr-block-urls").value = (cfg.network?.blockUrlPatterns || []).join(", ");
  if ($("cr-api-pattern")) $("cr-api-pattern").value = cfg.network?.captureApiUrlPattern || "";
  if ($("cr-api-jsonpath")) $("cr-api-jsonpath").value = cfg.network?.captureApiJsonPath || "";
  if ($("cr-proxy-retries")) $("cr-proxy-retries").value = cfg.network?.maxProxyRetries ?? 0;

  if ($("cr-dedupe-enabled")) $("cr-dedupe-enabled").checked = Boolean(cfg.dedupe?.enabled);
  if ($("cr-dedupe-keys")) $("cr-dedupe-keys").value = (cfg.dedupe?.keyFields || []).join(", ");
  if ($("cr-dedupe-mode")) $("cr-dedupe-mode").value = cfg.dedupe?.mode || "skip";
  if ($("cr-dedupe-persist")) $("cr-dedupe-persist").checked = cfg.dedupe?.persistAcrossRuns !== false;
  if ($("cr-dedupe-notify")) $("cr-dedupe-notify").checked = Boolean(cfg.dedupe?.notifyOnNewItems);
  if ($("cr-seen-count")) $("cr-seen-count").textContent = String(crawler?.seenCount ?? 0);

  syncCrawlerConditionalUI();
  renderCrawlerLists();
}

function renderCrawlerLists() {
  const listEl = $("crawler-list");
  if (listEl) {
    listEl.replaceChildren();
    for (const c of crawlerState.list) {
      const btn = make("button", `crawler-list-item${c.id === crawlerState.activeId ? " active" : ""}`);
      btn.type = "button";
      btn.append(make("strong", "", c.name), make("div", "muted", `${c.config.startUrls.length} URL · ${c.config.extractor.fields.length} cột`));
      btn.onclick = () => loadCrawlerIntoForm(c);
      listEl.append(btn);
    }
    if (!crawlerState.list.length) listEl.append(make("div", "field-hint", "Chưa có crawler nào."));
  }
}

async function refreshCrawlerRuns() {
  const data = await api("/api/crawler-runs?limit=20");
  const el = $("crawler-runs-list");
  if (!el) return;
  el.replaceChildren();
  for (const r of data.runs || []) {
    const btn = make("button", `crawler-list-item${r.id === crawlerState.activeRunId ? " active" : ""}`);
    btn.type = "button";
    btn.append(make("strong", "", `${r.crawlerName} (${r.status})`), make("div", "muted", `${r.itemsCount} dòng · ${r.pagesCrawled} trang`));
    btn.onclick = () => loadCrawlerRunDetail(r.id);
    el.append(btn);
  }
}

async function loadCrawlerRunDetail(runId) {
  crawlerState.activeRunId = runId;
  const run = await api(`/api/crawler-runs/${encodeURIComponent(runId)}`);
  const dupInfo = run.duplicateCount ? ` · bỏ qua ${run.duplicateCount} trùng` : "";
  $("cr-run-status").textContent = `${run.crawlerName} · ${run.status} · ${run.itemsCount} dòng (${run.pagesCrawled} trang${dupInfo})`;
  $("cr-run-logs").textContent = (run.logs || []).join("\n") || "Chưa có log.";
  const running = run.status === "running";
  $("crawler-stop").hidden = !running;
  const hasData = (run.items || []).length > 0;
  $("cr-export-csv").disabled = !hasData;
  $("cr-export-xlsx").disabled = !hasData;
  $("cr-export-json").disabled = !hasData;

  const table = $("cr-results-table");
  const thead = table.querySelector("thead");
  const tbody = table.querySelector("tbody");
  thead.replaceChildren(); tbody.replaceChildren();
  const items = run.items || [];
  if (items.length) {
    const cols = [...new Set(items.flatMap(it => Object.keys(it)))].slice(0, 12);
    const htr = make("tr");
    cols.forEach(c => htr.append(make("th", "", c)));
    thead.append(htr);
    for (const item of items.slice(0, 100)) {
      const tr = make("tr");
      cols.forEach(c => tr.append(make("td", "", String(item[c] ?? "").slice(0, 140))));
      tbody.append(tr);
    }
  }
  return run;
}

async function refreshCrawlerPage() {
  const data = await api("/api/crawlers");
  crawlerState.list = data.crawlers || [];
  renderCrawlerLists();
  if (!crawlerState.activeId && crawlerState.list.length) loadCrawlerIntoForm(crawlerState.list[0]);
  else if (!crawlerState.activeId) loadCrawlerIntoForm(null);
  await refreshCrawlerRuns();
}

function bindCrawlerEvents() {
  $("crawler-new")?.addEventListener("click", () => loadCrawlerIntoForm(null));
  $("crawler-refresh")?.addEventListener("click", () => refreshCrawlerPage().catch(e => showToast(e.message, true)));
  $("cr-add-field")?.addEventListener("click", () => createCrawlerFieldRow($("cr-fields")));
  $("cr-add-fl-field")?.addEventListener("click", () => createCrawlerFieldRow($("cr-fl-fields")));
  $("cr-pag-mode")?.addEventListener("change", syncCrawlerConditionalUI);
  $("cr-fl-enabled")?.addEventListener("change", syncCrawlerConditionalUI);
  $("cr-dedupe-enabled")?.addEventListener("change", syncCrawlerConditionalUI);
  $("cr-clear-seen")?.addEventListener("click", async () => {
    if (!crawlerState.activeId) return showToast("Hãy lưu crawler trước", true);
    try {
      const r = await api(`/api/crawlers/${encodeURIComponent(crawlerState.activeId)}/seen`, { method: "DELETE" });
      showToast(`Đã xóa ${r.cleared || 0} bản ghi chống trùng`);
      if ($("cr-seen-count")) $("cr-seen-count").textContent = "0";
      refreshCrawlerPage();
    } catch (e) { showToast(e.message, true); }
  });
  $("crawler-form")?.addEventListener("input", updateCrawlerJsonPreview);

  const wirePick = (btnId, inputId) => {
    $(btnId)?.addEventListener("click", () => {
      const prof = (($("cr-profiles")?.value || "default").split(",")[0] || "default").trim();
      runVisualPicker(prof, (picked) => {
        if ($(inputId)) $(inputId).value = picked.css || picked.xpath;
        updateCrawlerJsonPreview();
        showToast(`Đã chọn: ${picked.css || picked.xpath}`);
      });
    });
  };
  wirePick("cr-pick-container", "cr-container");
  wirePick("cr-pick-next", "cr-pag-selector");
  wirePick("cr-pick-fl", "cr-fl-selector");

  $("crawler-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const payload = collectCrawlerPayload();
      const saved = payload.id
        ? await api(`/api/crawlers/${encodeURIComponent(payload.id)}`, { method: "PUT", body: payload })
        : await api("/api/crawlers", { method: "POST", body: payload });
      crawlerState.activeId = saved.id;
      showToast(`Đã lưu crawler "${saved.name}"`);
      await refreshCrawlerPage();
      loadCrawlerIntoForm(saved);
    } catch (err) { showToast(err.message, true); }
  });

  $("crawler-delete")?.addEventListener("click", async () => {
    if (!crawlerState.activeId) return;
    if (!confirm("Xóa crawler này?")) return;
    await api(`/api/crawlers/${encodeURIComponent(crawlerState.activeId)}`, { method: "DELETE" });
    crawlerState.activeId = null;
    showToast("Đã xóa crawler");
    await refreshCrawlerPage();
  });

  $("crawler-run")?.addEventListener("click", async () => {
    try {
      // Save latest form changes before running
      const payload = collectCrawlerPayload();
      const saved = payload.id
        ? await api(`/api/crawlers/${encodeURIComponent(payload.id)}`, { method: "PUT", body: payload })
        : await api("/api/crawlers", { method: "POST", body: payload });
      crawlerState.activeId = saved.id;
      const started = await api(`/api/crawlers/${encodeURIComponent(saved.id)}/run`, { method: "POST", body: {} });
      crawlerState.activeRunId = started.id;
      showToast(`Đang chạy crawler "${saved.name}"...`);
      await refreshCrawlerPage();
      if (crawlerState.pollTimer) clearInterval(crawlerState.pollTimer);
      const poll = async () => {
        const run = await loadCrawlerRunDetail(started.id);
        await refreshCrawlerRuns();
        if (run.status !== "running") {
          clearInterval(crawlerState.pollTimer);
          crawlerState.pollTimer = null;
          showToast(run.status === "success" ? `Crawler xong: ${run.itemsCount} dòng` : `Crawler ${run.status}`, run.status === "error");
        }
      };
      await poll();
      crawlerState.pollTimer = setInterval(() => poll().catch(() => {}), 1500);
    } catch (err) { showToast(err.message, true); }
  });

  $("crawler-stop")?.addEventListener("click", async () => {
    if (!crawlerState.activeRunId) return;
    await api(`/api/crawler-runs/${encodeURIComponent(crawlerState.activeRunId)}/stop`, { method: "POST", body: {} });
    showToast("Đã gửi lệnh dừng crawler");
  });

  for (const [btnId, fmt] of [["cr-export-csv", "csv"], ["cr-export-xlsx", "xlsx"], ["cr-export-json", "json"]]) {
    $(btnId)?.addEventListener("click", () => {
      if (!crawlerState.activeRunId) return;
      window.open(`/api/crawler-runs/${encodeURIComponent(crawlerState.activeRunId)}/export?format=${fmt}`, "_blank");
    });
  }
}

async function init() {
  bind();
  await refreshConnection();
  if (location.pathname === "/" || location.pathname === "") {
    await navigate("/profiles", { replace: true });
  } else {
    await applyRoute();
  }
  setInterval(refreshConnection, 15000);
}
init().catch(error => showToast(error.message, true));
