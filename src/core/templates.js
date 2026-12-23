"use strict";

/**
 * Built-in ready-to-use Workflow Templates for AutoFlow Studio.
 */
const WORKFLOW_TEMPLATES = [
  {
    id: "tpl-pixelscan-check",
    name: "Kiểm tra Fingerprint & IP (Pixelscan)",
    category: "Anti-Detect",
    description: "Mở pixelscan.net/fingerprint-check, chờ kết quả quét và chụp ảnh màn hình kiểm chứng.",
    variables: { targetUrl: "https://pixelscan.net/fingerprint-check" },
    steps: [
      { id: "s1", type: "navigate", url: "{{variables.targetUrl}}", waitForNavigation: "domcontentloaded", position: { x: 80, y: 80 } },
      { id: "s2", type: "delay", milliseconds: 10000, position: { x: 80, y: 200 } },
      { id: "s3", type: "text", selector: "body", findBy: "cssSelector", variableName: "scanText", assignVariable: true, position: { x: 80, y: 320 } },
      { id: "s4", type: "screenshot", fullPage: false, position: { x: 80, y: 440 } }
    ],
    edges: [
      { id: "e0", from: "start", fromPort: "out", to: "s1" },
      { id: "e1", from: "s1", fromPort: "out", to: "s2" },
      { id: "e2", from: "s2", fromPort: "out", to: "s3" },
      { id: "e3", from: "s3", fromPort: "out", to: "s4" }
    ]
  },
  {
    id: "tpl-auto-login",
    name: "Đăng nhập tự động (dùng Social Common)",
    category: "Tài khoản",
    description: "Mở trang đăng nhập, điền Email & Password từ {{common.email}} / {{common.password}}, bấm đăng nhập và lưu cookie.",
    variables: {
      loginUrl: "https://example.com/login",
      emailSelector: "input[type='email'], input[name='email']",
      passSelector: "input[type='password']",
      submitSelector: "button[type='submit']"
    },
    steps: [
      { id: "s1", type: "navigate", url: "{{variables.loginUrl}}", waitForNavigation: "domcontentloaded", position: { x: 80, y: 80 } },
      { id: "s2", type: "wait", selector: "{{variables.emailSelector}}", findBy: "cssSelector", timeout: 15000, position: { x: 80, y: 200 } },
      { id: "s3", type: "type", selector: "{{variables.emailSelector}}", findBy: "cssSelector", text: "{{common.email}}", typingDelay: 40, position: { x: 80, y: 320 } },
      { id: "s4", type: "type", selector: "{{variables.passSelector}}", findBy: "cssSelector", text: "{{common.password}}", typingDelay: 40, position: { x: 80, y: 440 } },
      { id: "s5", type: "click", selector: "{{variables.submitSelector}}", findBy: "cssSelector", humanClick: true, position: { x: 80, y: 560 } },
      { id: "s6", type: "delay", milliseconds: 4000, position: { x: 80, y: 680 } },
      { id: "s7", type: "cookies", mode: "get", getAll: true, variableName: "savedCookies", assignVariable: true, position: { x: 80, y: 800 } }
    ],
    edges: [
      { id: "e0", from: "start", fromPort: "out", to: "s1" },
      { id: "e1", from: "s1", fromPort: "out", to: "s2" },
      { id: "e2", from: "s2", fromPort: "out", to: "s3" },
      { id: "e3", from: "s3", fromPort: "out", to: "s4" },
      { id: "e4", from: "s4", fromPort: "out", to: "s5" },
      { id: "e5", from: "s5", fromPort: "out", to: "s6" },
      { id: "e6", from: "s6", fromPort: "out", to: "s7" }
    ]
  },
  {
    id: "tpl-paginate-scrape",
    name: "Thu thập dữ liệu nhiều trang (Pagination)",
    category: "Thu thập dữ liệu",
    description: "Mở trang danh sách, lặp tối đa 5 trang: lấy nội dung theo selector, lưu vào bảng Storage và bấm nút Next.",
    variables: {
      startUrl: "https://books.toscrape.com/",
      itemSelector: "article.product_pod h3 a",
      nextSelector: "li.next a"
    },
    steps: [
      { id: "s1", type: "navigate", url: "{{variables.startUrl}}", waitForNavigation: "domcontentloaded", position: { x: 80, y: 80 } },
      { id: "s2", type: "repeat_task", loopId: "pages", times: 5, position: { x: 80, y: 200 } },
      { id: "s3", type: "text", selector: "{{variables.itemSelector}}", findBy: "cssSelector", saveData: true, storageTable: "ScrapedItems", dataColumn: "title", variableName: "lastTitle", assignVariable: true, position: { x: 340, y: 200 } },
      { id: "s4", type: "element_exists", selector: "{{variables.nextSelector}}", findBy: "cssSelector", timeout: 3000, position: { x: 340, y: 340 } },
      { id: "s5", type: "click", selector: "{{variables.nextSelector}}", findBy: "cssSelector", delay: 1500, position: { x: 600, y: 340 } },
      { id: "s6", type: "loop_breakpoint", loopId: "pages", position: { x: 600, y: 480 } }
    ],
    edges: [
      { id: "e0", from: "start", fromPort: "out", to: "s1" },
      { id: "e1", from: "s1", fromPort: "out", to: "s2" },
      { id: "e2", from: "s2", fromPort: "body", to: "s3" },
      { id: "e3", from: "s3", fromPort: "out", to: "s4" },
      { id: "e4", from: "s4", fromPort: "true", to: "s5" },
      { id: "e5", from: "s5", fromPort: "out", to: "s2" },
      { id: "e6", from: "s4", fromPort: "false", to: "s6" }
    ]
  },
  {
    id: "tpl-social-warmup",
    name: "Nuôi nick / Cuộn trang tự nhiên",
    category: "Tương tác",
    description: "Mở trang chủ, cuộn xuống nhiều lần với thời gian nghỉ ngẫu nhiên giống người thật.",
    variables: { siteUrl: "https://news.ycombinator.com" },
    steps: [
      { id: "s1", type: "navigate", url: "{{variables.siteUrl}}", waitForNavigation: "domcontentloaded", position: { x: 80, y: 80 } },
      { id: "s2", type: "repeat_task", loopId: "scrolls", times: 5, position: { x: 80, y: 200 } },
      { id: "s3", type: "scroll", y: 650, position: { x: 340, y: 200 } },
      { id: "s4", type: "delay", milliseconds: 2500, position: { x: 340, y: 320 } }
    ],
    edges: [
      { id: "e0", from: "start", fromPort: "out", to: "s1" },
      { id: "e1", from: "s1", fromPort: "out", to: "s2" },
      { id: "e2", from: "s2", fromPort: "body", to: "s3" },
      { id: "e3", from: "s3", fromPort: "out", to: "s4" },
      { id: "e4", from: "s4", fromPort: "out", to: "s2" }
    ]
  },
  {
    id: "tpl-batch-url-check",
    name: "Kiểm tra hàng loạt URL từ Storage",
    category: "Thu thập dữ liệu",
    description: "Đọc từng dòng từ bảng Storage 'URLs' (cột url), mở trang, lấy tiêu đề và lưu vào bảng 'URLResults'.",
    variables: {},
    steps: [
      { id: "s1", type: "loop_data", loopId: "urls", source: "table", tableName: "URLs", maxLoop: 50, position: { x: 80, y: 80 } },
      { id: "s2", type: "navigate", url: "{{loopData.urls.url}}", waitForNavigation: "domcontentloaded", stepRetryCount: 2, stepRetryDelayMs: 1500, continueOnError: true, position: { x: 360, y: 80 } },
      { id: "s3", type: "evaluate", expression: "document.title", variableName: "pageTitle", assignVariable: true, saveData: true, storageTable: "URLResults", dataColumn: "title", position: { x: 360, y: 220 } }
    ],
    edges: [
      { id: "e0", from: "start", fromPort: "out", to: "s1" },
      { id: "e1", from: "s1", fromPort: "body", to: "s2" },
      { id: "e2", from: "s2", fromPort: "out", to: "s3" },
      { id: "e3", from: "s3", fromPort: "out", to: "s1" }
    ]
  }
];

function listTemplates() {
  return WORKFLOW_TEMPLATES.map(({ id, name, category, description, steps }) => ({
    id, name, category, description, stepCount: steps.length
  }));
}

function getTemplate(id) {
  const found = WORKFLOW_TEMPLATES.find((t) => t.id === id);
  return found ? JSON.parse(JSON.stringify(found)) : null;
}

module.exports = { WORKFLOW_TEMPLATES, listTemplates, getTemplate };
