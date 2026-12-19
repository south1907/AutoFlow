"use strict";

/**
 * Backward-compatible browser adapter for legacy `/api/browser/*` endpoints.
 * Backed by `LocalBrowserEngine` (defaults to `"default"`
 * profile, or accepts `options.profile` to target any managed profile).
 */

const ELEMENT_TYPE_XPATHS = {
  links: "//a[@href]",
  inputs: "//input | //textarea | //select",
  buttons: "//button | //*[@role='button'] | //input[@type='submit'] | //input[@type='button']",
  images: "//img[@src]",
  all: "//body//*"
};

let boundEngine = null;

function bindEngine(engine) {
  boundEngine = engine;
}

function getEngine() {
  if (!boundEngine) {
    throw new Error("LocalBrowserEngine chưa được khởi tạo");
  }
  return boundEngine;
}

function resolveProfileName(options = {}) {
  return String(options.profile || options.profileName || "default").trim() || "default";
}

function getSessionController(profileName = "default") {
  const engine = getEngine();
  const session = engine.sessions.get(profileName);
  return session?.controller || null;
}

async function resolvePage(pageId, profileName = "default") {
  const ctrl = getSessionController(profileName);
  if (!ctrl) return { ok: false, error: `Browser chưa chạy (profile: ${profileName})` };
  try {
    const page = pageId ? await ctrl.pageById(pageId) : await ctrl.activePage();
    if (!page || page.isClosed()) return { ok: false, error: "Page đã đóng" };
    return { ok: true, page, ctrl };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function launchBrowser(options = {}) {
  const engine = getEngine();
  const profileName = resolveProfileName(options);
  if (profileName === "default") engine.ensureDefaultProfile();
  try {
    const res = await engine.launch(profileName, null, {
      headless: options.headless,
      executablePath: options.executablePath,
      args: options.args,
      turnstile: options.turnstile,
      startupUrl: options.startupUrl
    });
    return { ok: true, profile: profileName, message: res.message || "Browser đã khởi động" };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function closeBrowser(options = {}) {
  const engine = getEngine();
  const profileName = resolveProfileName(options);
  try {
    const res = await engine.stop(profileName);
    return { ok: true, profile: profileName, message: res.message || "Đã đóng browser" };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function createContext(contextId = "default", options = {}) {
  const profileName = resolveProfileName(options);
  if (!getSessionController(profileName)) {
    const r = await launchBrowser({ ...(options.launch || {}), profile: profileName });
    if (!r.ok) return r;
  }
  return { ok: true, contextId, profile: profileName, message: "Context đã sẵn sàng" };
}

async function newPage(pageId = null, contextId = "default", options = {}) {
  const profileName = resolveProfileName(options);
  if (!getSessionController(profileName)) {
    const r = await launchBrowser({ profile: profileName });
    if (!r.ok) return r;
  }
  try {
    const ctrl = getSessionController(profileName);
    const page = await ctrl.browser.newPage();
    const id = ctrl._registerPage(page, pageId || undefined);
    ctrl.currentPage = page;
    return { ok: true, pageId: id, contextId, profile: profileName };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function navigate(pageId, url, options = {}) {
  const r = await resolvePage(pageId, resolveProfileName(options));
  if (!r.ok) return r;
  try {
    const info = await r.ctrl.navigate(url, { wait_until: "domcontentloaded", timeout: 60_000 }, r.page);
    return { ok: true, url: info.url, title: info.title };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function getCurrentUrl(pageId, options = {}) {
  const r = await resolvePage(pageId, resolveProfileName(options));
  if (!r.ok) return { ...r, url: "" };
  try {
    return { ok: true, url: r.page.url() || "" };
  } catch (err) {
    return { ok: false, error: err.message, url: "" };
  }
}

async function setWindowState(pageId, state, options = {}) {
  const r = await resolvePage(pageId, resolveProfileName(options));
  if (!r.ok) return r;
  try {
    await r.ctrl.windowState(state);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function click(pageId, xpathOrSelector, options = {}) {
  const profileName = resolveProfileName(options);
  const useXpath = options.xpath || (typeof xpathOrSelector === "string" && /^\s*[\(\/]/.test(xpathOrSelector.trim()));
  if (useXpath) {
    const index = options.index != null ? parseInt(options.index, 10) : 0;
    return clickByIndex(pageId, xpathOrSelector, index, options);
  }
  const r = await resolvePage(pageId, profileName);
  if (!r.ok) return r;
  try {
    r.ctrl.currentPage = r.page;
    await r.ctrl.click(xpathOrSelector, { timeout: options.timeout || 10_000, humanClick: options.useMouse || options.force });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function type(pageId, xpathOrSelector, text, options = {}) {
  const profileName = resolveProfileName(options);
  const useXpath = options.xpath || (typeof xpathOrSelector === "string" && /^\s*[\(\/]/.test(xpathOrSelector.trim()));
  if (useXpath) return typeByXpath(pageId, xpathOrSelector, String(text), options);
  const r = await resolvePage(pageId, profileName);
  if (!r.ok) return r;
  try {
    r.ctrl.currentPage = r.page;
    await r.ctrl.type(xpathOrSelector, String(text), {
      clear: options.clear !== false,
      delay: options.delay != null ? parseInt(options.delay, 10) : 0,
      timeout: options.timeout || 10_000
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function typeByXpath(pageId, xpath, text, options = {}) {
  const r = await resolvePage(pageId, resolveProfileName(options));
  if (!r.ok) return r;
  const index = options.index != null ? parseInt(options.index, 10) : 0;
  const clearFirst = options.clear !== false;
  const textStr = String(text);
  try {
    const result = await r.page.evaluate((xp, idx, clear) => {
      const snap = document.evaluate(xp, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      if (idx < 0 || idx >= snap.snapshotLength) return { ok: false, error: "Index không hợp lệ" };
      const el = snap.snapshotItem(idx);
      if (!el) return { ok: false, error: "Không tìm thấy phần tử" };
      el.scrollIntoView({ behavior: "instant", block: "center", inline: "center" });
      el.focus();
      if (clear) {
        if (el.select) el.select();
        else if ("value" in el) el.value = "";
        else if (el.isContentEditable) { el.textContent = ""; el.focus(); }
      }
      return { ok: true };
    }, xpath, index, clearFirst);
    if (result && !result.ok) return { ok: false, error: result.error || "Lỗi" };
    if (textStr) {
      const delay = options.delay != null ? parseInt(options.delay, 10) : 0;
      await r.page.keyboard.type(textStr, { delay });
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function scrollIntoView(pageId, xpath, index, options = {}) {
  const r = await resolvePage(pageId, resolveProfileName(options));
  if (!r.ok) return r;
  const i = index != null ? parseInt(index, 10) : 0;
  try {
    const result = await r.page.evaluate((xp, idx) => {
      const snap = document.evaluate(xp, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      if (idx < 0 || idx >= snap.snapshotLength) return { ok: false, error: "Index không hợp lệ" };
      const el = snap.snapshotItem(idx);
      if (!el) return { ok: false, error: "Không tìm thấy phần tử" };
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      return { ok: true };
    }, xpath, i);
    return result && !result.ok ? { ok: false, error: result.error } : { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function screenshot(pageId, options = {}) {
  const r = await resolvePage(pageId, resolveProfileName(options));
  if (!r.ok) return r;
  try {
    const buf = await r.page.screenshot({ type: "png", fullPage: Boolean(options.fullPage), encoding: "base64" });
    return { ok: true, image: typeof buf === "string" ? buf : buf.toString("base64") };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function getContent(pageId, options = {}) {
  const r = await resolvePage(pageId, resolveProfileName(options));
  if (!r.ok) return r;
  try {
    return { ok: true, html: await r.page.content() };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function getElements(pageId, options = {}) {
  const r = await resolvePage(pageId, resolveProfileName(options));
  if (!r.ok) return r;
  const { xpath: customXpath, type = "links" } = options;
  const xpath = customXpath && String(customXpath).trim() !== ""
    ? String(customXpath).trim()
    : ELEMENT_TYPE_XPATHS[type] || ELEMENT_TYPE_XPATHS.links;
  try {
    const elements = await r.page.evaluate((xp) => {
      const snap = document.evaluate(xp, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      const els = [];
      for (let i = 0; i < snap.snapshotLength; i += 1) {
        const el = snap.snapshotItem(i);
        if (!el || !el.tagName) continue;
        const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : {};
        els.push({
          index: i,
          tagName: (el.tagName || "").toLowerCase(),
          id: el.id || "",
          className: (el.className && typeof el.className === "string" ? el.className : "").slice(0, 200),
          text: (el.textContent || "").trim().slice(0, 300),
          href: el.href || (el.getAttribute ? el.getAttribute("href") : "") || "",
          name: el.name || (el.getAttribute ? el.getAttribute("name") : "") || "",
          type: el.type || (el.getAttribute ? el.getAttribute("type") : "") || "",
          placeholder: el.placeholder || (el.getAttribute ? el.getAttribute("placeholder") : "") || "",
          value: (el.value || "").slice(0, 200),
          visible: rect.width > 0 && rect.height > 0,
          width: Math.round(rect.width || 0),
          height: Math.round(rect.height || 0)
        });
      }
      return els;
    }, xpath);
    return { ok: true, xpath, count: elements.length, elements };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function clickByIndex(pageId, xpath, index, options = {}) {
  const r = await resolvePage(pageId, resolveProfileName(options));
  if (!r.ok) return r;
  const i = parseInt(index, 10);
  const useMouse = options.force || options.useMouse;
  try {
    if (useMouse) {
      const rect = await r.page.evaluate((xp, idx) => {
        const snap = document.evaluate(xp, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
        if (idx < 0 || idx >= snap.snapshotLength) return null;
        const el = snap.snapshotItem(idx);
        if (!el) return null;
        el.scrollIntoView({ behavior: "instant", block: "center", inline: "center" });
        const b = el.getBoundingClientRect();
        return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
      }, xpath, i);
      if (!rect) return { ok: false, error: "Không tìm thấy phần tử" };
      await r.page.mouse.click(rect.x, rect.y);
      return { ok: true };
    }
    const result = await r.page.evaluate((xp, idx) => {
      const snap = document.evaluate(xp, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      if (idx < 0 || idx >= snap.snapshotLength) return { ok: false, error: "Index không hợp lệ", count: snap.snapshotLength };
      const el = snap.snapshotItem(idx);
      if (!el) return { ok: false, error: "Không tìm thấy phần tử" };
      el.scrollIntoView({ behavior: "instant", block: "center", inline: "center" });
      el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
      return { ok: true };
    }, xpath, i);
    return result && !result.ok ? { ok: false, error: result.error } : { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function getElementHtml(pageId, xpath, index, options = {}) {
  const r = await resolvePage(pageId, resolveProfileName(options));
  if (!r.ok) return r;
  const idx = index != null ? parseInt(index, 10) : 0;
  const inner = options.inner === true;
  try {
    const result = await r.page.evaluate((xp, i, useInner) => {
      const snap = document.evaluate(xp, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      if (i < 0 || i >= snap.snapshotLength) return { ok: false, error: "Index không hợp lệ" };
      const el = snap.snapshotItem(i);
      if (!el) return { ok: false, error: "Không tìm thấy phần tử" };
      return { ok: true, html: useInner ? (el.innerHTML || "") : (el.outerHTML || "") };
    }, xpath, idx, inner);
    return result && !result.ok ? { ok: false, error: result.error } : { ok: true, html: result.html || "" };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function pressKey(pageId, keys, options = {}) {
  const r = await resolvePage(pageId, resolveProfileName(options));
  if (!r.ok) return r;
  const useXpath = options.xpath || (options.selector && /^\s*[\(\/]/.test(String(options.selector).trim()));
  const selector = options.selector;
  const index = options.index != null ? parseInt(options.index, 10) : 0;
  try {
    if (selector && useXpath) {
      const res = await r.page.evaluate((xp, idx) => {
        const snap = document.evaluate(xp, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
        if (idx < 0 || idx >= snap.snapshotLength) return { ok: false };
        const el = snap.snapshotItem(idx);
        if (!el) return { ok: false };
        el.focus();
        return { ok: true };
      }, selector, index);
      if (res && !res.ok) return { ok: false, error: "Không tìm thấy phần tử" };
    }
    await r.page.keyboard.press(String(keys || "Enter"), { delay: options.pressTime || 0 });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function waitForSelector(pageId, selector, options = {}) {
  const r = await resolvePage(pageId, resolveProfileName(options));
  if (!r.ok) return r;
  const useXpath = options.findBy === "xpath" || (selector && /^\s*[\(\/]/.test(String(selector).trim()));
  const tryCount = options.tryCount != null ? parseInt(options.tryCount, 10) : 10;
  const waitBetween = options.waitBetweenRetries != null ? parseInt(options.waitBetweenRetries, 10) : 300;
  try {
    for (let i = 0; i < tryCount; i += 1) {
      const found = await r.page.evaluate((sel, useXp) => {
        if (useXp) return Boolean(document.evaluate(sel, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue);
        return Boolean(document.querySelector(sel));
      }, selector, useXpath);
      if (found) return { ok: true };
      await new Promise((res) => setTimeout(res, waitBetween));
    }
    return { ok: false, error: `Timeout: không tìm thấy selector sau ${tryCount} lần thử` };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function getText(pageId, selector, options = {}) {
  const r = await resolvePage(pageId, resolveProfileName(options));
  if (!r.ok) return { ...r, text: "" };
  const useXpath = options.findBy === "xpath" || (selector && /^\s*[\(\/]/.test(String(selector).trim()));
  const index = options.index != null ? parseInt(options.index, 10) : 0;
  const useTextContent = options.useTextContent === true;
  try {
    const result = await r.page.evaluate((sel, useXp, idx, useText) => {
      let el;
      if (useXp) {
        const snap = document.evaluate(sel, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
        if (idx < 0 || idx >= snap.snapshotLength) return { ok: false, text: "" };
        el = snap.snapshotItem(idx);
      } else {
        el = document.querySelector(sel);
      }
      if (!el) return { ok: false, text: "" };
      return { ok: true, text: (useText ? (el.textContent || "") : (el.innerHTML || el.outerHTML || "")).trim() };
    }, selector, useXpath, index, useTextContent);
    if (!result || !result.ok) return { ok: false, error: "Không tìm thấy phần tử", text: "" };
    return { ok: true, text: result.text || "" };
  } catch (err) {
    return { ok: false, error: err.message, text: "" };
  }
}

async function closePage(pageId, options = {}) {
  const r = await resolvePage(pageId, resolveProfileName(options));
  if (!r.ok) return r;
  try {
    await r.page.close();
    r.ctrl.pageIds.delete(pageId);
    return { ok: true };
  } catch {
    r.ctrl.pageIds.delete(pageId);
    return { ok: true };
  }
}

function listPages(options = {}) {
  const ctrl = getSessionController(resolveProfileName(options));
  return { ok: true, pageIds: ctrl ? [...ctrl.pageIds.keys()] : [] };
}

function status(options = {}) {
  const profileName = resolveProfileName(options);
  const ctrl = getSessionController(profileName);
  return {
    ok: true,
    profile: profileName,
    browserRunning: Boolean(ctrl),
    contexts: [profileName],
    pages: ctrl ? [...ctrl.pageIds.keys()] : []
  };
}

module.exports = {
  bindEngine,
  launchBrowser,
  closeBrowser,
  createContext,
  newPage,
  navigate,
  getCurrentUrl,
  setWindowState,
  click,
  type,
  typeByXpath,
  pressKey,
  waitForSelector,
  getText,
  scrollIntoView,
  screenshot,
  getContent,
  getElements,
  getElementHtml,
  clickByIndex,
  closePage,
  listPages,
  status
};
