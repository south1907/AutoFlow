"use strict";

const { queryAllHandles, queryFirstHandle, waitForElement } = require("./selector");
const {
  randomBetween,
  pickBoxPoint,
  moveMouseHuman,
  typeHuman,
  scrollHuman
} = require("./human-behavior");

const ALLOWED_SCHEMES = new Set(["http:", "https:", "about:"]);
const MAX_TEXT = 40_000;
const MAX_CAPTURE_ENTRIES = 200;
const MAX_CAPTURE_BODY = 512_000;

function matchUrlPattern(url, pattern) {
  const raw = String(pattern || "").trim();
  if (!raw || raw === "*") return true;
  const target = String(url || "");
  if (raw.startsWith("regex:")) {
    try { return new RegExp(raw.slice(6), "i").test(target); } catch { return false; }
  }
  const rxMatch = raw.match(/^\/(.+)\/([gimsuy]*)$/);
  if (rxMatch) {
    try {
      if (new RegExp(rxMatch[1], rxMatch[2] || "i").test(target)) return true;
    } catch {}
    if (/[\\^$+?.()|[\]{}]/.test(rxMatch[1])) return false;
  }
  if (raw.includes("*")) {
    const escaped = raw.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
    try {
      return new RegExp(`^${escaped}$`, "i").test(target) || new RegExp(escaped, "i").test(target);
    } catch {}
  }
  return target.toLowerCase().includes(raw.toLowerCase());
}

const DEVICE_PRESETS = {
  "iPhone 11": { width: 414, height: 896, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  "iPhone 12": { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  "iPhone 14": { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  "Pixel 5": { width: 393, height: 851, isMobile: true, hasTouch: true, deviceScaleFactor: 2.75 },
  "iPad": { width: 768, height: 1024, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  "Desktop 1280": { width: 1280, height: 720, isMobile: false, hasTouch: false, deviceScaleFactor: 1 },
  "Desktop 1920": { width: 1920, height: 1080, isMobile: false, hasTouch: false, deviceScaleFactor: 1 }
};

function checkUrl(rawUrl) {
  let url = String(rawUrl || "").trim();
  if (!url) throw Object.assign(new Error("URL không được để trống"), { status: 400 });
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url)) {
    url = `https://${url}`;
  }
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw Object.assign(new Error(`URL không hợp lệ: ${url}`), { status: 400 });
  }
  if (!ALLOWED_SCHEMES.has(parsed.protocol)) {
    throw Object.assign(new Error(`Giao thức URL không được phép: ${parsed.protocol}`), { status: 400 });
  }
  if (parsed.protocol === "about:" && url.toLowerCase() !== "about:blank") {
    throw Object.assign(new Error("Chỉ cho phép about:blank với giao thức about:"), { status: 400 });
  }
  return url;
}

function mapWaitUntil(waitUntil) {
  const v = String(waitUntil || "load").toLowerCase();
  if (v === "domcontentloaded" || v === "commit") return "domcontentloaded";
  if (v === "networkidle" || v === "networkidle2") return "networkidle2";
  if (v === "networkidle0") return "networkidle0";
  return "load";
}

function truncateText(text, limit = MAX_TEXT) {
  const s = String(text ?? "");
  if (s.length <= limit) return { text: s, truncated: false };
  return { text: s.slice(0, limit), truncated: true };
}

class PageController {
  constructor(browser, initialPage = null, { humanMode = false } = {}) {
    this.browser = browser;
    this.currentPage = initialPage || null;
    this.currentFrame = null;
    this.dialogHandler = null;
    this.humanMode = Boolean(humanMode);
    this.mousePos = { x: 120, y: 120 };
    this.pageIds = new Map(); // pageId -> Page (for legacy /api/browser/*)
    this._blockConfig = { enabled: false, resourceTypes: [], urlPatterns: [] };
    this._blockListeners = new WeakMap();
    this._capture = {
      active: false,
      urlPattern: "",
      method: "",
      resourceTypes: ["xhr", "fetch"],
      parseJson: true,
      entries: [],
      listeners: new Map() // page -> handler
    };
    if (initialPage) {
      this._registerPage(initialPage);
    }
  }

  setHumanMode(enabled) {
    this.humanMode = Boolean(enabled);
  }

  _registerPage(page, customId = null) {
    for (const [id, p] of this.pageIds.entries()) {
      if (p === page) return id;
    }
    const id = customId || `page_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    this.pageIds.set(id, page);
    if (this._blockConfig.enabled) {
      this._applyResourceBlockToPage(page, this._blockConfig).catch(() => {});
    }
    if (this._capture.active) {
      this._attachCaptureToPage(page);
    }
    if (typeof page.once === "function") {
      page.once("close", () => {
        for (const [k, v] of this.pageIds.entries()) {
          if (v === page) this.pageIds.delete(k);
        }
        this._capture.listeners.delete(page);
        if (this.currentPage === page) {
          this.currentPage = null;
          this.currentFrame = null;
        }
      });
    }
    return id;
  }

  async openPages() {
    if (!this.browser) return [];
    const list = await this.browser.pages();
    const alive = list.filter((p) => {
      try { return !p.isClosed(); } catch { return false; }
    });
    for (const p of alive) this._registerPage(p);
    return alive;
  }

  async activePage() {
    if (this.currentPage && !this.currentPage.isClosed()) {
      return this.currentPage;
    }
    const pages = await this.openPages();
    if (pages.length) {
      this.currentPage = pages[pages.length - 1];
      return this.currentPage;
    }
    const created = await this.browser.newPage();
    this._registerPage(created);
    this.currentPage = created;
    return created;
  }

  async pageById(pageId) {
    if (!pageId) return this.activePage();
    const p = this.pageIds.get(pageId);
    if (p && !p.isClosed()) return p;
    throw Object.assign(new Error(`Không tìm thấy page: ${pageId}`), { status: 404 });
  }

  async activeRoot() {
    const page = await this.activePage();
    if (this.currentFrame) {
      try {
        if (typeof this.currentFrame.isDetached === "function" && this.currentFrame.isDetached()) {
          this.currentFrame = null;
        } else {
          return this.currentFrame;
        }
      } catch {
        this.currentFrame = null;
      }
    }
    return page;
  }

  async describe(page) {
    const p = page || await this.activePage();
    let title = "";
    let url = "";
    try { url = p.url() || ""; } catch {}
    try { title = await p.title(); } catch {}
    return { url, title };
  }

  // --- Route dispatcher compatible with foxlogin's client.page(profile, method, route, body, signal) ---

  async dispatchRoute(method, route, body = {}, signal = null) {
    const m = String(method || "GET").toUpperCase();
    const urlObj = new URL(route, "http://local");
    const pathname = urlObj.pathname;

    if (m === "POST" && pathname === "/navigate") {
      return this.navigate(body.url, { wait_until: body.wait_until, timeout: body.timeout });
    }
    if (m === "POST" && pathname === "/back") return this.back();
    if (m === "POST" && pathname === "/forward") return this.forward();
    if (m === "POST" && pathname === "/reload") return this.reload({ wait_until: body.wait_until });
    if (m === "GET" && pathname === "/snapshot") return this.snapshot(Number(urlObj.searchParams.get("max_chars")) || MAX_TEXT);
    if (m === "GET" && pathname === "/text") {
      return this.text(
        urlObj.searchParams.get("selector") || "body",
        {
          multiple: urlObj.searchParams.get("multiple") === "true",
          useTextContent: urlObj.searchParams.get("useTextContent") === "true",
          maxChars: Number(urlObj.searchParams.get("max_chars")) || MAX_TEXT
        }
      );
    }
    if (m === "POST" && pathname === "/click") return this.click(body.selector, body, signal);
    if (m === "POST" && pathname === "/click-at") return this.clickAt(body.x, body.y, body, signal);
    if (m === "POST" && pathname === "/hover") return this.hover(body.selector, body, signal);
    if (m === "POST" && pathname === "/scroll") return this.scroll(body, signal);
    if (m === "POST" && pathname === "/mouse-move") return this.mouseMove(body.x, body.y, body.steps, body, signal);
    if (m === "POST" && pathname === "/type") return this.type(body.selector, body.text, body, signal);
    if (m === "POST" && pathname === "/keyboard") return this.keyboardType(body.text, body, signal);
    if (m === "POST" && pathname === "/press") return this.press(body.key, body.selector, body, signal);
    if (m === "POST" && pathname === "/wait") return this.waitFor(body.selector, body, signal);
    if (m === "POST" && pathname === "/exists") return this.exists(body.selector, body, signal);
    if (m === "POST" && pathname === "/attribute") return this.attribute(body.selector, body.name, body, signal);
    if (m === "POST" && pathname === "/elements") return this.elements(body.selector, body, signal);
    if (m === "POST" && pathname === "/evaluate") return this.evaluate(body.script);
    if (m === "POST" && pathname === "/upload") return this.upload(body.selector, body.paths, body, signal);
    if (m === "GET" && pathname === "/cookies") return this.cookiesGet();
    if (m === "POST" && pathname === "/cookies") return this.cookiesSet(body.cookies);
    if (m === "POST" && pathname === "/frame") return this.switchFrame(body);
    if (m === "POST" && pathname === "/dialog") return this.handleDialog(body);
    if (m === "POST" && pathname === "/zoom") return this.zoom(body.factor);
    if (m === "POST" && pathname === "/emulate") return this.emulate(body.model);
    if (m === "POST" && pathname === "/network-toggle") return this.networkToggle(body.offline);
    if (m === "POST" && pathname === "/block-resources") return this.setResourceBlock(body);
    if (m === "POST" && pathname === "/network-capture/start") return this.startNetworkCapture(body);
    if (m === "GET" && pathname === "/network-capture/entries") {
      return this.getNetworkCapture({
        urlPattern: urlObj.searchParams.get("urlPattern") || "",
        method: urlObj.searchParams.get("method") || "",
        limit: Number(urlObj.searchParams.get("limit")) || MAX_CAPTURE_ENTRIES,
        clear: urlObj.searchParams.get("clear") === "true"
      });
    }
    if (m === "POST" && pathname === "/network-capture/clear") return this.clearNetworkCapture();
    if (m === "POST" && pathname === "/network-capture/stop") return this.stopNetworkCapture();
    if (m === "POST" && pathname === "/wait-response") return this.waitForResponse(body, signal);
    if (m === "POST" && pathname === "/wait-load") return this.waitLoad(body);
    if (m === "POST" && pathname === "/window-state") return this.windowState(body.state);
    if (m === "GET" && pathname === "/tabs") return this.tabs();
    if (m === "POST" && pathname === "/tabs") return this.tabNew(body.url);

    const selectTab = pathname.match(/^\/tabs\/(\d+)\/select$/);
    if (m === "POST" && selectTab) return this.tabSelect(Number(selectTab[1]));

    const closeTab = pathname.match(/^\/tabs\/(\d+)$/);
    if (m === "DELETE" && closeTab) return this.tabClose(Number(closeTab[1]));

    throw Object.assign(new Error(`Page route không hỗ trợ: ${m} ${pathname}`), { status: 404 });
  }

  // --- Core actions ---

  async navigate(rawUrl, { wait_until = "load", timeout = 60_000 } = {}, pageOverride = null) {
    const url = checkUrl(rawUrl);
    const page = pageOverride || await this.activePage();
    const waitUntil = mapWaitUntil(wait_until);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        await page.goto(url, { waitUntil, timeout });
        this.currentFrame = null;
        return this.describe(page);
      } catch (err) {
        const transient = /detached|Target closed|Execution context/i.test(err.message);
        if (transient && attempt < 2 && !page.isClosed()) {
          await new Promise((r) => setTimeout(r, 1200));
          continue;
        }
        throw err;
      }
    }
    return this.describe(page);
  }

  async back() {
    const page = await this.activePage();
    await page.goBack({ waitUntil: "domcontentloaded", timeout: 30_000 }).catch(() => {});
    this.currentFrame = null;
    return this.describe(page);
  }

  async forward() {
    const page = await this.activePage();
    await page.goForward({ waitUntil: "domcontentloaded", timeout: 30_000 }).catch(() => {});
    this.currentFrame = null;
    return this.describe(page);
  }

  async reload({ wait_until = "load" } = {}) {
    const page = await this.activePage();
    await page.reload({ waitUntil: mapWaitUntil(wait_until), timeout: 60_000 });
    this.currentFrame = null;
    return this.describe(page);
  }

  async snapshot(maxChars = MAX_TEXT) {
    const root = await this.activeRoot();
    const page = await this.activePage();
    const lines = await root.evaluate(() => {
      const out = [];
      const normalize = (s) => String(s || "").replace(/\s+/g, " ").trim().slice(0, 80);
      const roleOf = (el) => {
        const explicit = el.getAttribute("role");
        if (explicit) return explicit.toLowerCase();
        const tag = el.tagName.toLowerCase();
        if (tag === "button") return "button";
        if (tag === "a" && el.hasAttribute("href")) return "link";
        if (tag === "textarea") return "textbox";
        if (tag === "select") return "combobox";
        if (tag === "img") return "img";
        if (/^h[1-6]$/.test(tag)) return "heading";
        if (tag === "input") {
          const t = (el.getAttribute("type") || "text").toLowerCase();
          if (t === "checkbox") return "checkbox";
          if (t === "radio") return "radio";
          if (t === "submit" || t === "button" || t === "reset") return "button";
          if (t === "hidden") return null;
          return "textbox";
        }
        if (el.isContentEditable) return "textbox";
        return null;
      };
      const nodes = document.querySelectorAll("a[href], button, input, textarea, select, img, h1, h2, h3, [role], [contenteditable='true']");
      for (const el of nodes) {
        if (out.length >= 250) break;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        const role = roleOf(el);
        if (!role) continue;
        const name = normalize(
          el.getAttribute("aria-label")
          || el.getAttribute("placeholder")
          || el.getAttribute("title")
          || el.getAttribute("alt")
          || el.value
          || el.innerText
          || el.textContent
          || ""
        );
        const hint = el.id ? ` #${el.id}` : (el.name ? ` [name="${el.name}"]` : "");
        if (name) out.push(`${role} "${name.replace(/"/g, "'")}"${hint}`);
        else if (hint) out.push(`${role}${hint}`);
      }
      return out.join("\n");
    });
    const { text, truncated } = truncateText(lines, maxChars);
    return { ...(await this.describe(page)), snapshot: text, truncated };
  }

  async text(selector = "body", { multiple = false, maxChars = MAX_TEXT, useTextContent = false } = {}) {
    const root = await this.activeRoot();
    if (multiple) {
      const handles = await queryAllHandles(root, selector);
      const values = [];
      try {
        for (const handle of handles.slice(0, 500)) {
          const raw = await handle.evaluate((el, tc) => (tc ? (el.textContent || "") : (el.innerText || el.textContent || "")), useTextContent);
          values.push(truncateText(raw, maxChars).text);
        }
      } finally {
        for (const h of handles) await h.dispose().catch(() => {});
      }
      return { texts: values, text: values[0] || "", count: values.length, multiple: true };
    }
    const handle = await waitForElement(root, selector, { timeout: 10_000 });
    try {
      const raw = await handle.evaluate((el, tc) => (tc ? (el.textContent || "") : (el.innerText || el.textContent || "")), useTextContent);
      const { text, truncated } = truncateText(raw, maxChars);
      return { text, truncated, multiple: false };
    } finally {
      await handle.dispose().catch(() => {});
    }
  }

  async click(selector, { timeout = 10_000, button = "left", click_count = 1, delay = 0, humanClick = false } = {}, signal = null) {
    const root = await this.activeRoot();
    const page = await this.activePage();
    const handle = await waitForElement(root, selector, { timeout, signal });
    const useHuman = Boolean(humanClick || this.humanMode);
    try {
      await handle.evaluate((el) => el.scrollIntoView({ behavior: "instant", block: "center", inline: "center" }));
      const btn = ["left", "right", "middle"].includes(button) ? button : "left";
      const clickCount = Math.max(1, Math.min(Number(click_count) || 1, 5));
      const clickDelay = Math.max(0, Math.min(Number(delay) || 0, 5000));
      if (useHuman && root === page && page.mouse && typeof handle.boundingBox === "function") {
        try {
          const box = await handle.boundingBox();
          if (box && box.width > 0 && box.height > 0) {
            const pt = pickBoxPoint(box);
            const moved = await moveMouseHuman(page, this.mousePos, pt, { signal });
            this.mousePos = { x: moved.x, y: moved.y };
            const holdMs = clickDelay > 0 ? clickDelay : Math.round(randomBetween(40, 115));
            await page.mouse.click(pt.x, pt.y, { button: btn, clickCount, count: clickCount, delay: holdMs });
            return this.describe(page);
          }
        } catch (err) {
          if (signal?.aborted) throw err;
          // Fall through to realCursor / standard click
        }
      }
      if (useHuman && btn === "left" && clickCount === 1 && page.realCursor && root === page) {
        try {
          await page.realCursor.click(handle, { waitForClick: clickDelay });
          return this.describe(page);
        } catch {
          // Fall through to standard click
        }
      }
      try {
        await handle.click({ button: btn, count: clickCount, clickCount, delay: clickDelay });
      } catch {
        // Fallback for obscured/custom elements
        await handle.evaluate((el) => {
          el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
        });
      }
      return this.describe(page);
    } finally {
      await handle.dispose().catch(() => {});
    }
  }

  async clickAt(x, y, { humanClick = false } = {}, signal = null) {
    const page = await this.activePage();
    const tx = Number(x);
    const ty = Number(y);
    if ((humanClick || this.humanMode) && page.mouse) {
      const moved = await moveMouseHuman(page, this.mousePos, { x: tx, y: ty }, { signal });
      this.mousePos = { x: moved.x, y: moved.y };
      await page.mouse.click(tx, ty, { delay: Math.round(randomBetween(40, 110)) });
      return this.describe(page);
    }
    this.mousePos = { x: tx, y: ty };
    await page.mouse.click(tx, ty);
    return this.describe(page);
  }

  async hover(selector, { timeout = 10_000, humanHover = false } = {}, signal = null) {
    const root = await this.activeRoot();
    const page = await this.activePage();
    const handle = await waitForElement(root, selector, { timeout, signal });
    try {
      await handle.evaluate((el) => el.scrollIntoView({ behavior: "instant", block: "center" }));
      if ((humanHover || this.humanMode) && root === page && page.mouse && typeof handle.boundingBox === "function") {
        const box = await handle.boundingBox().catch(() => null);
        if (box && box.width > 0 && box.height > 0) {
          const pt = pickBoxPoint(box);
          const moved = await moveMouseHuman(page, this.mousePos, pt, { signal });
          this.mousePos = { x: moved.x, y: moved.y };
          return this.describe(page);
        }
      }
      await handle.hover();
      return this.describe(page);
    } finally {
      await handle.dispose().catch(() => {});
    }
  }

  async scroll({ selector = null, delta_x = 0, delta_y = 0, x = null, y = null, humanScroll = false } = {}, signal = null) {
    const page = await this.activePage();
    const useHuman = Boolean(humanScroll || this.humanMode);
    if (selector) {
      const root = await this.activeRoot();
      const handle = await waitForElement(root, selector, { timeout: 10_000, signal });
      try {
        await handle.evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "center" }));
      } finally {
        await handle.dispose().catch(() => {});
      }
      return this.describe(page);
    }
    if (x != null && y != null && !delta_x && !delta_y) {
      await page.evaluate((tx, ty) => window.scrollTo({ left: tx, top: ty, behavior: "smooth" }), Number(x), Number(y));
    } else {
      if (x != null && y != null) {
        if (useHuman && page.mouse) {
          const moved = await moveMouseHuman(page, this.mousePos, { x: Number(x), y: Number(y) }, { signal });
          this.mousePos = { x: moved.x, y: moved.y };
        } else {
          await page.mouse.move(Number(x), Number(y));
          this.mousePos = { x: Number(x), y: Number(y) };
        }
      }
      if (useHuman) {
        await scrollHuman(page, Number(delta_x) || 0, Number(delta_y) || 0, { signal });
      } else if (typeof page.mouse?.wheel === "function") {
        await page.mouse.wheel({ deltaX: Number(delta_x) || 0, deltaY: Number(delta_y) || 0 });
      } else {
        await page.evaluate((dx, dy) => window.scrollBy(dx, dy), Number(delta_x) || 0, Number(delta_y) || 0);
      }
    }
    return this.describe(page);
  }

  async mouseMove(x, y, steps = 1, { bezier = false } = {}, signal = null) {
    const page = await this.activePage();
    const tx = Number(x);
    const ty = Number(y);
    if (bezier || this.humanMode) {
      const moved = await moveMouseHuman(page, this.mousePos, { x: tx, y: ty }, { steps: Number(steps) > 1 ? Number(steps) : 0, signal });
      this.mousePos = { x: moved.x, y: moved.y };
      return { ...(await this.describe(page)), x: moved.x, y: moved.y, steps: moved.steps, bezier: true };
    }
    await page.mouse.move(tx, ty, { steps: Math.max(1, Math.min(Number(steps) || 1, 100)) });
    this.mousePos = { x: tx, y: ty };
    return { ...(await this.describe(page)), x: tx, y: ty };
  }

  async type(selector, text = "", { submit = false, clear = true, timeout = 10_000, delay = 0, humanType: useHumanOpt = false, humanTypos = false } = {}, signal = null) {
    const root = await this.activeRoot();
    const page = await this.activePage();
    const handle = await waitForElement(root, selector, { timeout, signal });
    const value = String(text ?? "");
    const typingDelay = Math.max(0, Math.min(Number(delay) || 0, 2000));
    const useHuman = Boolean(useHumanOpt || this.humanMode);
    try {
      await handle.evaluate((el, doClear) => {
        el.scrollIntoView({ behavior: "instant", block: "center", inline: "center" });
        el.focus();
        if (doClear) {
          if ("value" in el) {
            el.value = "";
            el.dispatchEvent(new Event("input", { bubbles: true }));
          } else if (el.isContentEditable) {
            el.textContent = "";
          }
        }
      }, clear !== false);

      if (clear !== false) {
        await handle.click({ clickCount: 1 }).catch(() => {});
        // Select all & backspace to be safe with React/Vue controlled inputs
        const mod = process.platform === "darwin" ? "Meta" : "Control";
        await page.keyboard.down(mod).catch(() => {});
        await page.keyboard.press("KeyA").catch(() => {});
        await page.keyboard.up(mod).catch(() => {});
        await page.keyboard.press("Backspace").catch(() => {});
      }

      if (value) {
        if (useHuman) {
          await typeHuman(page, value, {
            baseDelay: typingDelay > 0 ? typingDelay : 75,
            typoRate: humanTypos ? 0.03 : 0,
            signal
          });
        } else {
          await page.keyboard.type(value, { delay: typingDelay });
        }
      }
      if (submit) {
        await page.keyboard.press("Enter");
      }
      return this.describe(page);
    } finally {
      await handle.dispose().catch(() => {});
    }
  }

  async keyboardType(text = "", { humanType: useHumanOpt = false, humanTypos = false, delay = 0 } = {}, signal = null) {
    const page = await this.activePage();
    const value = String(text ?? "");
    if (useHumanOpt || this.humanMode) {
      await typeHuman(page, value, { baseDelay: Number(delay) || 75, typoRate: humanTypos ? 0.03 : 0, signal });
      return this.describe(page);
    }
    await page.keyboard.type(value, delay > 0 ? { delay: Number(delay) } : undefined);
    return this.describe(page);
  }

  async press(key, selector = null, { timeout = 10_000, pressTime = 0 } = {}, signal = null) {
    const page = await this.activePage();
    if (selector) {
      const root = await this.activeRoot();
      const handle = await waitForElement(root, selector, { timeout, signal });
      try {
        await handle.focus().catch(() => {});
      } finally {
        await handle.dispose().catch(() => {});
      }
    }
    await page.keyboard.press(String(key || "Enter"), { delay: Number(pressTime) || 0 });
    return this.describe(page);
  }

  async waitFor(selector, { timeout = 15_000 } = {}, signal = null) {
    const root = await this.activeRoot();
    const page = await this.activePage();
    const handle = await waitForElement(root, selector, { timeout, signal });
    await handle.dispose().catch(() => {});
    return this.describe(page);
  }

  async exists(selector, { timeout = 3_000 } = {}, signal = null) {
    const root = await this.activeRoot();
    try {
      const handle = await waitForElement(root, selector, { timeout, signal });
      await handle.dispose().catch(() => {});
      return { exists: true };
    } catch {
      return { exists: false };
    }
  }

  async attribute(selector, name, { timeout = 10_000, multiple = false } = {}, signal = null) {
    const root = await this.activeRoot();
    if (multiple) {
      const handles = await queryAllHandles(root, selector);
      const values = [];
      try {
        for (const h of handles.slice(0, 500)) {
          values.push(await h.evaluate((el, attr) => el.getAttribute(attr), name));
        }
      } finally {
        for (const h of handles) await h.dispose().catch(() => {});
      }
      return { name, values, value: values[0] ?? null, count: values.length, multiple: true };
    }
    const handle = await waitForElement(root, selector, { timeout, signal });
    try {
      const value = await handle.evaluate((el, attr) => el.getAttribute(attr), name);
      return { name, value, multiple: false };
    } finally {
      await handle.dispose().catch(() => {});
    }
  }

  async elements(selector, { max_count = 500, loop_id = null, reverse = false } = {}) {
    const root = await this.activeRoot();
    const handles = await queryAllHandles(root, selector);
    const total = handles.length;
    const limit = Math.max(0, Math.min(Number(max_count) || 500, 2000, total));
    const indices = Array.from({ length: limit }, (_, i) => i);
    if (reverse) indices.reverse();
    const safeLoop = String(loop_id || "loop").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || "loop";
    const items = [];
    try {
      for (let seq = 0; seq < indices.length; seq += 1) {
        const idx = indices[seq];
        const handle = handles[idx];
        const tag = `${safeLoop}--${seq}`;
        let cssSelector = `${selector} >> nth=${idx}`;
        let text = "";
        try {
          const info = await handle.evaluate((el, t) => {
            el.setAttribute("fox-loop", t);
            return String(el.innerText || el.textContent || "").trim().slice(0, 500);
          }, tag);
          cssSelector = `[fox-loop="${tag}"]`;
          text = info;
        } catch {}
        items.push({ index: idx, text, selector: cssSelector, loopTag: tag });
      }
    } finally {
      for (const h of handles) await h.dispose().catch(() => {});
    }
    return { count: total, elements: items, returned: items.length, loopId: safeLoop };
  }

  async evaluate(script) {
    const root = await this.activeRoot();
    const code = String(script || "").trim();
    if (!code) return { result: null };
    const result = await root.evaluate(async (src) => {
      // Support both expression (`document.title`, `(() => ...)()`) and function (`() => ...`)
      // eslint-disable-next-line no-eval
      const evaluated = (0, eval)(`(${src})`);
      if (typeof evaluated === "function") return await evaluated();
      return await evaluated;
    }, code);
    return { result };
  }

  async upload(selector, paths, { timeout = 15_000 } = {}, signal = null) {
    const root = await this.activeRoot();
    const handle = await waitForElement(root, selector, { timeout, signal });
    const list = Array.isArray(paths) ? paths : [paths];
    try {
      await handle.uploadFile(...list);
      return { paths: list, count: list.length };
    } finally {
      await handle.dispose().catch(() => {});
    }
  }

  async cookiesGet() {
    const page = await this.activePage();
    try {
      const client = await page.createCDPSession();
      try {
        const res = await client.send("Network.getAllCookies");
        const cookies = res.cookies || [];
        return { cookies, count: cookies.length };
      } finally {
        await client.detach().catch(() => {});
      }
    } catch {
      const cookies = await page.cookies();
      return { cookies, count: cookies.length };
    }
  }

  async cookiesSet(cookies) {
    if (!Array.isArray(cookies) || !cookies.length) {
      throw Object.assign(new Error("cookies phải là mảng không rỗng"), { status: 400 });
    }
    const page = await this.activePage();
    const normalized = cookies
      .filter((c) => c && c.name)
      .map((c) => {
        const item = {
          name: String(c.name),
          value: String(c.value ?? ""),
          path: c.path || "/"
        };
        if (c.url) item.url = c.url;
        if (c.domain) item.domain = c.domain;
        if (c.expires != null && Number.isFinite(Number(c.expires))) item.expires = Number(c.expires);
        if (c.httpOnly != null) item.httpOnly = Boolean(c.httpOnly);
        if (c.secure != null) item.secure = Boolean(c.secure);
        if (c.sameSite && ["Strict", "Lax", "None"].includes(c.sameSite)) item.sameSite = c.sameSite;
        return item;
      });
    try {
      const client = await page.createCDPSession();
      try {
        await client.send("Network.setCookies", { cookies: normalized });
        return { count: normalized.length };
      } finally {
        await client.detach().catch(() => {});
      }
    } catch {
      await page.setCookie(...normalized);
      return { count: normalized.length };
    }
  }

  async switchFrame({ selector = null, name = null, url = null } = {}) {
    const page = await this.activePage();
    if (!selector && !name && !url) {
      this.currentFrame = null;
      return { ...(await this.describe(page)), frame: "main" };
    }
    let frame = null;
    if (selector) {
      const handle = await waitForElement(page, selector, { timeout: 10_000 });
      try {
        frame = await handle.contentFrame();
      } finally {
        await handle.dispose().catch(() => {});
      }
      if (!frame) throw Object.assign(new Error(`Phần tử không phải iframe: ${selector}`), { status: 400 });
    } else {
      frame = page.frames().find((f) => (name && f.name() === name) || (url && f.url().includes(url)));
      if (!frame) throw Object.assign(new Error("Không tìm thấy frame"), { status: 404 });
    }
    this.currentFrame = frame;
    return { frame: "selected", url: frame.url() || "" };
  }

  async handleDialog({ accept = true, prompt_text = "", timeout = 0 } = {}) {
    const page = await this.activePage();
    if (this.dialogHandler) {
      page.off("dialog", this.dialogHandler);
      this.dialogHandler = null;
    }
    if (Number(timeout) > 0) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          page.off("dialog", onDialog);
          reject(new Error(`Hết thời gian chờ dialog (${timeout}ms)`));
        }, Number(timeout));
        const onDialog = async (dialog) => {
          clearTimeout(timer);
          const message = dialog.message();
          const type = dialog.type();
          if (accept !== false) await dialog.accept(prompt_text || undefined);
          else await dialog.dismiss();
          resolve({ accepted: accept !== false, message, type, mode: "wait" });
        };
        page.once("dialog", onDialog);
      });
    }
    const onDialog = async (dialog) => {
      if (accept !== false) await dialog.accept(prompt_text || undefined);
      else await dialog.dismiss();
    };
    this.dialogHandler = onDialog;
    page.once("dialog", onDialog);
    return { armed: true, accept: accept !== false, mode: "arm" };
  }

  async zoom(factor = 1) {
    const f = Number(factor);
    if (!Number.isFinite(f) || f < 0.25 || f > 5) {
      throw Object.assign(new Error("Hệ số zoom phải từ 0.25 đến 5"), { status: 400 });
    }
    const page = await this.activePage();
    await page.evaluate((val) => { document.body.style.zoom = String(val); }, f);
    return { ...(await this.describe(page)), zoom: f };
  }

  async emulate(model = "iPhone 11") {
    const preset = DEVICE_PRESETS[model] || DEVICE_PRESETS["Desktop 1280"];
    const page = await this.activePage();
    await page.setViewport({
      width: preset.width,
      height: preset.height,
      isMobile: preset.isMobile,
      hasTouch: preset.hasTouch,
      deviceScaleFactor: preset.deviceScaleFactor
    });
    return { model: DEVICE_PRESETS[model] ? model : "Desktop 1280", ...preset };
  }

  async networkToggle(offline = false) {
    const page = await this.activePage();
    await page.setOfflineMode(Boolean(offline));
    return { offline: Boolean(offline) };
  }

  // --- Resource Blocker & XHR/Fetch API Sniffer ---

  async _applyResourceBlockToPage(page, config) {
    if (!page || page.isClosed?.()) return;
    const prev = this._blockListeners.get(page);
    if (prev && typeof page.off === "function") {
      page.off("request", prev);
      this._blockListeners.delete(page);
    }

    const enabled = Boolean(config?.enabled && (config.resourceTypes.length || config.urlPatterns.length));
    if (!enabled) {
      if (typeof page.setRequestInterception === "function") {
        await page.setRequestInterception(false).catch(() => {});
      }
      return;
    }

    if (typeof page.setRequestInterception === "function") {
      await page.setRequestInterception(true).catch(() => {});
    }
    const typeSet = new Set(config.resourceTypes.map((t) => String(t).toLowerCase()));
    const patterns = config.urlPatterns;
    const listener = (req) => {
      try {
        if (typeof req.isInterceptResolutionHandled === "function" && req.isInterceptResolutionHandled()) return;
        const rType = typeof req.resourceType === "function" ? String(req.resourceType() || "").toLowerCase() : "";
        const rUrl = typeof req.url === "function" ? String(req.url() || "") : "";
        const blockByType = typeSet.size > 0 && typeSet.has(rType);
        const blockByUrl = patterns.some((pat) => matchUrlPattern(rUrl, pat));
        if (blockByType || blockByUrl) {
          req.abort("blockedbyclient").catch(() => {});
        } else {
          req.continue().catch(() => {});
        }
      } catch {}
    };
    if (typeof page.on === "function") {
      page.on("request", listener);
      this._blockListeners.set(page, listener);
    }
  }

  async setResourceBlock({ enabled = true, resourceTypes = [], urlPatterns = [] } = {}) {
    const allowedTypes = new Set(["image", "media", "font", "stylesheet", "script", "other", "ping", "eventsource"]);
    const rawTypes = Array.isArray(resourceTypes) ? resourceTypes : String(resourceTypes || "").split(/[,;\s]+/);
    const types = [...new Set(rawTypes.map((s) => String(s || "").trim().toLowerCase()).filter((s) => allowedTypes.has(s)))];
    const rawPatterns = Array.isArray(urlPatterns) ? urlPatterns : String(urlPatterns || "").split(/[\r\n,]+/);
    const patterns = rawPatterns.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 100);
    const active = Boolean(enabled) && (types.length > 0 || patterns.length > 0);
    this._blockConfig = { enabled: active, resourceTypes: types, urlPatterns: patterns };

    const pages = await this.openPages();
    for (const p of pages) {
      await this._applyResourceBlockToPage(p, this._blockConfig);
    }
    return { enabled: active, resourceTypes: types, urlPatterns: patterns, pagesUpdated: pages.length };
  }

  _attachCaptureToPage(page) {
    if (!page || page.isClosed?.() || this._capture.listeners.has(page)) return;
    if (typeof page.on !== "function") return;
    const handler = async (response) => {
      if (!this._capture.active) return;
      try {
        const req = typeof response.request === "function" ? response.request() : null;
        const rType = req ? String(typeof req.resourceType === "function" ? req.resourceType() : (req.resourceType || "xhr")).toLowerCase() : "xhr";
        const method = req ? String(typeof req.method === "function" ? req.method() : (req.method || "GET")).toUpperCase() : "GET";
        const url = typeof response.url === "function" ? String(response.url() || "") : "";
        const status = typeof response.status === "function" ? Number(response.status()) : 0;

        if (this._capture.resourceTypes.length && !this._capture.resourceTypes.includes("all") && !this._capture.resourceTypes.includes(rType)) {
          return;
        }
        if (this._capture.method && method !== this._capture.method) return;
        if (this._capture.urlPattern && !matchUrlPattern(url, this._capture.urlPattern)) return;

        const headers = typeof response.headers === "function" ? (response.headers() || {}) : {};
        const contentType = String(headers["content-type"] || headers["Content-Type"] || "");
        let body = "";
        let json = null;
        try {
          if (status !== 204 && status !== 304 && typeof response.text === "function") {
            const raw = await response.text();
            body = raw.length > MAX_CAPTURE_BODY ? raw.slice(0, MAX_CAPTURE_BODY) : raw;
            if (this._capture.parseJson && (contentType.includes("json") || /^\s*[\[{]/.test(body))) {
              try { json = JSON.parse(body); } catch {}
            }
          }
        } catch {}

        this._capture.entries.push({
          id: `net_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          url,
          method,
          status,
          resourceType: rType,
          contentType,
          headers,
          body,
          json,
          at: new Date().toISOString()
        });
        if (this._capture.entries.length > MAX_CAPTURE_ENTRIES) {
          this._capture.entries.splice(0, this._capture.entries.length - MAX_CAPTURE_ENTRIES);
        }
      } catch {}
    };
    page.on("response", handler);
    this._capture.listeners.set(page, handler);
  }

  async startNetworkCapture({ urlPattern = "", method = "", resourceTypes = ["xhr", "fetch"], parseJson = true, clear = false } = {}) {
    const rawTypes = Array.isArray(resourceTypes) ? resourceTypes : String(resourceTypes || "xhr,fetch").split(/[,;\s]+/);
    const types = rawTypes.map((s) => String(s || "").trim().toLowerCase()).filter(Boolean);
    this._capture.active = true;
    this._capture.urlPattern = String(urlPattern || "").trim();
    this._capture.method = String(method || "").trim().toUpperCase();
    this._capture.resourceTypes = types.length ? types : ["xhr", "fetch"];
    this._capture.parseJson = parseJson !== false;
    if (clear) this._capture.entries = [];

    const pages = await this.openPages();
    for (const p of pages) this._attachCaptureToPage(p);
    return {
      active: true,
      urlPattern: this._capture.urlPattern,
      method: this._capture.method,
      resourceTypes: this._capture.resourceTypes,
      buffered: this._capture.entries.length
    };
  }

  getNetworkCapture({ urlPattern = "", method = "", limit = MAX_CAPTURE_ENTRIES, clear = false } = {}) {
    let items = this._capture.entries;
    const pat = String(urlPattern || "").trim();
    const meth = String(method || "").trim().toUpperCase();
    if (pat) items = items.filter((e) => matchUrlPattern(e.url, pat));
    if (meth) items = items.filter((e) => e.method === meth);
    const max = Math.max(1, Math.min(MAX_CAPTURE_ENTRIES, Number(limit) || MAX_CAPTURE_ENTRIES));
    const sliced = items.slice(-max);
    if (clear) this._capture.entries = [];
    return { active: this._capture.active, count: sliced.length, entries: sliced };
  }

  clearNetworkCapture() {
    const cleared = this._capture.entries.length;
    this._capture.entries = [];
    return { active: this._capture.active, cleared };
  }

  stopNetworkCapture() {
    this._capture.active = false;
    for (const [page, handler] of this._capture.listeners.entries()) {
      try { if (typeof page.off === "function") page.off("response", handler); } catch {}
    }
    this._capture.listeners.clear();
    return { active: false, buffered: this._capture.entries.length };
  }

  async waitForResponse({ urlPattern = "", method = "", statusCode = 0, timeout = 15_000, parseJson = true } = {}, signal = null) {
    const page = await this.activePage();
    if (typeof page.on !== "function") {
      throw new Error("Trình duyệt hiện tại không hỗ trợ lắng nghe response");
    }
    const wantMethod = String(method || "").trim().toUpperCase();
    const wantStatus = Number(statusCode) || 0;
    const waitMs = Math.max(500, Math.min(120_000, Number(timeout) || 15_000));

    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(new Error("Đã dừng chờ response"));
      let settled = false;
      const cleanup = () => {
        clearTimeout(timer);
        if (typeof page.off === "function") page.off("response", onResp);
        if (signal) signal.removeEventListener("abort", onAbort);
      };
      const onAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error("Đã dừng chờ response"));
      };
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error(`Hết thời gian chờ response khớp "${urlPattern || "*"}" (${waitMs}ms)`));
      }, waitMs);

      const onResp = async (response) => {
        if (settled) return;
        try {
          const url = typeof response.url === "function" ? String(response.url() || "") : "";
          const req = typeof response.request === "function" ? response.request() : null;
          const m = req ? String(typeof req.method === "function" ? req.method() : (req.method || "GET")).toUpperCase() : "GET";
          const st = typeof response.status === "function" ? Number(response.status()) : 0;
          if (urlPattern && !matchUrlPattern(url, urlPattern)) return;
          if (wantMethod && m !== wantMethod) return;
          if (wantStatus > 0 && st !== wantStatus) return;

          settled = true;
          cleanup();
          const headers = typeof response.headers === "function" ? (response.headers() || {}) : {};
          const contentType = String(headers["content-type"] || headers["Content-Type"] || "");
          let body = "";
          let json = null;
          try {
            if (st !== 204 && st !== 304 && typeof response.text === "function") {
              const raw = await response.text();
              body = raw.length > MAX_CAPTURE_BODY ? raw.slice(0, MAX_CAPTURE_BODY) : raw;
              if (parseJson !== false && (contentType.includes("json") || /^\s*[\[{]/.test(body))) {
                try { json = JSON.parse(body); } catch {}
              }
            }
          } catch {}
          resolve({ url, method: m, status: st, contentType, headers, body, json, at: new Date().toISOString() });
        } catch {}
      };

      page.on("response", onResp);
      if (signal) signal.addEventListener("abort", onAbort, { once: true });
    });
  }

  async waitLoad({ wait_until = "load", timeout = 30_000 } = {}) {
    const page = await this.activePage();
    const state = String(wait_until || "load").toLowerCase();
    const targetReady = state === "domcontentloaded" ? ["interactive", "complete"] : ["complete"];
    const deadline = Date.now() + Math.max(500, Number(timeout) || 30_000);
    while (Date.now() < deadline) {
      const ready = await page.evaluate(() => document.readyState).catch(() => "loading");
      if (targetReady.includes(ready)) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    return this.describe(page);
  }

  async windowState(state = "maximized") {
    const page = await this.activePage();
    const mode = ["maximized", "minimized", "normal", "fullscreen"].includes(state) ? state : "maximized";
    const sizes = {
      maximized: { width: 1920, height: 1080 },
      fullscreen: { width: 1920, height: 1080 },
      normal: { width: 1280, height: 800 },
      minimized: { width: 400, height: 300 }
    };
    try {
      const client = await page.createCDPSession();
      try {
        const { windowId } = await client.send("Browser.getWindowForTarget");
        await client.send("Browser.setWindowBounds", { windowId, bounds: { windowState: mode } });
      } finally {
        await client.detach().catch(() => {});
      }
    } catch {
      await page.setViewport(sizes[mode]).catch(() => {});
    }
    return { state: mode, ...sizes[mode] };
  }

  async tabs() {
    const pages = await this.openPages();
    const current = await this.activePage();
    const result = [];
    for (let i = 0; i < pages.length; i += 1) {
      const p = pages[i];
      let title = "";
      try { title = await p.title(); } catch {}
      result.push({
        index: i,
        pageId: this._registerPage(p),
        url: p.url() || "",
        title,
        active: p === current
      });
    }
    return { tabs: result };
  }

  async tabNew(url = null) {
    const page = await this.browser.newPage();
    this._registerPage(page);
    this.currentPage = page;
    this.currentFrame = null;
    if (url) {
      await this.navigate(url, { wait_until: "domcontentloaded" }, page);
    }
    return this.tabs();
  }

  async tabSelect(index) {
    const pages = await this.openPages();
    const idx = Number(index);
    if (!Number.isInteger(idx) || idx < 0 || idx >= pages.length) {
      throw Object.assign(new Error(`Không có tab ở vị trí ${index}`), { status: 400 });
    }
    this.currentPage = pages[idx];
    this.currentFrame = null;
    await this.currentPage.bringToFront().catch(() => {});
    return this.tabs();
  }

  async tabClose(index) {
    const pages = await this.openPages();
    const idx = Number(index);
    if (!Number.isInteger(idx) || idx < 0 || idx >= pages.length) {
      throw Object.assign(new Error(`Không có tab ở vị trí ${index}`), { status: 400 });
    }
    if (pages.length === 1) {
      throw Object.assign(new Error("Không thể đóng tab cuối cùng; hãy dừng profile thay thế"), { status: 400 });
    }
    await pages[idx].close();
    this.currentPage = null;
    this.currentFrame = null;
    return this.tabs();
  }

  async screenshotBuffer({ fullPage = false, pageId = null } = {}) {
    const page = pageId ? await this.pageById(pageId) : await this.activePage();
    const data = await page.screenshot({ type: "png", fullPage: Boolean(fullPage) });
    return Buffer.isBuffer(data) ? data : Buffer.from(data);
  }
}

module.exports = { PageController, checkUrl, mapWaitUntil, matchUrlPattern, DEVICE_PRESETS };
