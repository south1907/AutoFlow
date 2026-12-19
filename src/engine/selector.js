"use strict";

/**
 * Playwright-compatible selector engine running natively on Puppeteer Page / Frame.
 * Supports:
 *   - CSS selectors (`#id`, `.cls`, `input[name="x"]`, `css=...`)
 *   - XPath (`xpath=//div`, `//div`, `(//button)[1]`)
 *   - Text (`text=Sign in`, `text="Exact text"`)
 *   - ARIA Role (`role=button[name="Submit"]`, `role=textbox[name="Email"]`)
 *   - Chained nth index (`... >> nth=2`, `... >> first`, `... >> last`)
 */

function parseSelector(rawSelector) {
  let raw = String(rawSelector || "").trim();
  if (!raw) return { kind: "css", query: "", nth: null, exact: false };

  let nth = null;
  const chainMatch = raw.match(/^(.*?)\s*>>\s*(nth=(-?\d+)|first|last)\s*$/i);
  if (chainMatch) {
    raw = chainMatch[1].trim();
    const token = chainMatch[2].toLowerCase();
    if (token === "first") nth = 0;
    else if (token === "last") nth = -1;
    else nth = Number(chainMatch[3]);
  }

  if (/^xpath=/i.test(raw)) {
    return { kind: "xpath", query: raw.slice(6).trim(), nth, exact: false };
  }
  if (/^(\/\/|\(\/\/|\(\.\/|\.\/)/.test(raw)) {
    return { kind: "xpath", query: raw, nth, exact: false };
  }
  if (/^css=/i.test(raw)) {
    return { kind: "css", query: raw.slice(4).trim(), nth, exact: false };
  }
  if (/^text=/i.test(raw)) {
    let val = raw.slice(5).trim();
    let exact = false;
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      exact = true;
      val = val.slice(1, -1);
    }
    return { kind: "text", query: val, nth, exact };
  }
  if (/^role=/i.test(raw)) {
    const body = raw.slice(5).trim();
    const m = body.match(/^([a-zA-Z_-]+)(?:\[\s*name\s*=\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^\]]+))\s*\])?$/i);
    if (m) {
      const role = m[1].toLowerCase();
      const nameRaw = m[2] ?? m[3] ?? m[4] ?? "";
      const name = nameRaw.replace(/\\"/g, '"').replace(/\\'/g, "'");
      return { kind: "role", role, name, query: raw, nth, exact: false };
    }
  }
  return { kind: "css", query: raw, nth, exact: false };
}

/**
 * Resolve all matching DOM nodes inside browser context and return ElementHandles.
 */
async function queryAllHandles(root, rawSelector) {
  const spec = parseSelector(rawSelector);
  if (!spec.query && spec.kind !== "role") return [];

  const listHandle = await root.evaluateHandle((specArg) => {
    const normalize = (s) => String(s || "").replace(/\s+/g, " ").trim();

    if (specArg.kind === "css") {
      try {
        return Array.from(document.querySelectorAll(specArg.query));
      } catch {
        return [];
      }
    }

    if (specArg.kind === "xpath") {
      try {
        const snap = document.evaluate(
          specArg.query,
          document,
          null,
          XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
          null
        );
        const out = [];
        for (let i = 0; i < snap.snapshotLength; i += 1) {
          const item = snap.snapshotItem(i);
          if (item && item.nodeType === 1) out.push(item);
        }
        return out;
      } catch {
        return [];
      }
    }

    if (specArg.kind === "text") {
      const needle = normalize(specArg.query);
      const needleLow = needle.toLowerCase();
      if (!needle) return [];
      const all = Array.from(document.querySelectorAll("*"));
      const matches = [];
      for (const el of all) {
        if (["SCRIPT", "STYLE", "NOSCRIPT", "META", "LINK", "HEAD"].includes(el.tagName)) continue;
        const ownText = normalize(el.innerText || el.textContent || "");
        const matched = specArg.exact
          ? ownText === needle
          : ownText.toLowerCase().includes(needleLow);
        if (!matched) continue;
        // Prefer innermost element that still matches
        const childMatches = Array.from(el.children).some((child) => {
          const ct = normalize(child.innerText || child.textContent || "");
          return specArg.exact ? ct === needle : ct.toLowerCase().includes(needleLow);
        });
        if (!childMatches) matches.push(el);
      }
      return matches;
    }

    if (specArg.kind === "role") {
      const role = specArg.role;
      const targetName = normalize(specArg.name).toLowerCase();
      const implicitMap = {
        button: 'button, input[type="button"], input[type="submit"], input[type="reset"], [role="button"]',
        link: 'a[href], [role="link"]',
        textbox: 'input:not([type]), input[type="text"], input[type="email"], input[type="password"], input[type="search"], input[type="url"], input[type="tel"], input[type="number"], textarea, [contenteditable="true"], [role="textbox"]',
        checkbox: 'input[type="checkbox"], [role="checkbox"]',
        radio: 'input[type="radio"], [role="radio"]',
        combobox: 'select, [role="combobox"]',
        heading: 'h1, h2, h3, h4, h5, h6, [role="heading"]',
        img: 'img, [role="img"]',
        tab: '[role="tab"]',
        listitem: 'li, [role="listitem"]',
        option: 'option, [role="option"]',
        menuitem: '[role="menuitem"]'
      };
      const css = implicitMap[role] || `[role="${role}"]`;
      const candidates = Array.from(document.querySelectorAll(css));
      if (!targetName) return candidates;
      const accessibleName = (el) => {
        const aria = el.getAttribute("aria-label");
        if (aria) return normalize(aria);
        const labelledBy = el.getAttribute("aria-labelledby");
        if (labelledBy) {
          const lbl = labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.textContent || "").join(" ");
          if (normalize(lbl)) return normalize(lbl);
        }
        if (el.id) {
          const labelEl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
          if (labelEl) return normalize(labelEl.textContent);
        }
        return normalize(
          el.getAttribute("title")
          || el.getAttribute("placeholder")
          || el.getAttribute("alt")
          || el.value
          || el.innerText
          || el.textContent
          || ""
        );
      };
      return candidates.filter((el) => accessibleName(el).toLowerCase().includes(targetName));
    }

    return [];
  }, spec);

  try {
    const props = await listHandle.getProperties();
    const handles = [];
    for (const [key, handle] of props.entries()) {
      if (!/^\d+$/.test(key)) continue;
      const el = handle.asElement();
      if (el) handles.push(el);
      else await handle.dispose();
    }
    if (spec.nth !== null) {
      const idx = spec.nth < 0 ? handles.length + spec.nth : spec.nth;
      const chosen = idx >= 0 && idx < handles.length ? handles[idx] : null;
      for (const h of handles) {
        if (h !== chosen) await h.dispose().catch(() => {});
      }
      return chosen ? [chosen] : [];
    }
    return handles;
  } finally {
    await listHandle.dispose().catch(() => {});
  }
}

async function queryFirstHandle(root, rawSelector) {
  const all = await queryAllHandles(root, rawSelector);
  const first = all[0] || null;
  for (let i = 1; i < all.length; i += 1) {
    await all[i].dispose().catch(() => {});
  }
  return first;
}

async function waitForElement(root, rawSelector, { timeout = 10_000, visible = false, signal = null } = {}) {
  const deadline = Date.now() + Math.max(100, Number(timeout) || 10_000);
  while (true) {
    if (signal?.aborted) throw new Error("Đã dừng flow");
    try {
      const handle = await queryFirstHandle(root, rawSelector);
      if (handle) {
        if (!visible) return handle;
        const isVis = await handle.evaluate((el) => {
          const style = window.getComputedStyle(el);
          if (!style || style.display === "none" || style.visibility === "hidden") return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        }).catch(() => false);
        if (isVis) return handle;
        await handle.dispose().catch(() => {});
      }
    } catch {
      // Page navigating or execution context destroyed — retry until deadline
    }
    if (Date.now() >= deadline) {
      throw new Error(`Hết thời gian chờ phần tử (${timeout}ms): ${rawSelector}`);
    }
    await new Promise((r) => setTimeout(r, 120));
  }
}

module.exports = {
  parseSelector,
  queryAllHandles,
  queryFirstHandle,
  waitForElement
};
