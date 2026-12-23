"use strict";

/**
 * Visual Element Picker injected into an active Chrome page.
 * Hover highlights elements; click locks the picked selector (CSS + XPath + metadata).
 */
const PICKER_INSTALL_EXPR = `(() => {
  if (window.__afPicker && typeof window.__afPicker.stop === "function") {
    window.__afPicker.stop();
  }
  const state = { active: true, picked: null, hovered: null };

  const overlay = document.createElement("div");
  overlay.setAttribute("data-af-picker", "1");
  Object.assign(overlay.style, {
    position: "fixed",
    pointerEvents: "none",
    zIndex: "2147483646",
    border: "2px solid #2563eb",
    background: "rgba(37, 99, 235, 0.14)",
    borderRadius: "4px",
    transition: "all 40ms ease",
    display: "none"
  });

  const badge = document.createElement("div");
  badge.setAttribute("data-af-picker", "1");
  Object.assign(badge.style, {
    position: "fixed",
    pointerEvents: "none",
    zIndex: "2147483647",
    background: "#0f172a",
    color: "#f8fafc",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
    fontSize: "12px",
    lineHeight: "1.35",
    padding: "4px 8px",
    borderRadius: "6px",
    boxShadow: "0 4px 14px rgba(0,0,0,0.35)",
    maxWidth: "460px",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    display: "none"
  });

  const banner = document.createElement("div");
  banner.setAttribute("data-af-picker", "1");
  banner.textContent = "AutoFlow Picker: Di chuột & click để chọn phần tử (ESC để hủy)";
  Object.assign(banner.style, {
    position: "fixed",
    top: "10px",
    left: "50%",
    transform: "translateX(-50%)",
    zIndex: "2147483647",
    background: "#2563eb",
    color: "#fff",
    fontFamily: "system-ui, -apple-system, sans-serif",
    fontSize: "13px",
    fontWeight: "600",
    padding: "7px 14px",
    borderRadius: "999px",
    boxShadow: "0 6px 20px rgba(37,99,235,0.4)",
    pointerEvents: "none"
  });

  document.documentElement.append(overlay, badge, banner);

  const cssEscape = (s) => {
    if (window.CSS && CSS.escape) return CSS.escape(s);
    return String(s).replace(/([^a-zA-Z0-9_-])/g, "\\\\$1");
  };

  const buildCss = (el) => {
    if (!el || el.nodeType !== 1) return "";
    if (el.id && document.querySelectorAll("#" + cssEscape(el.id)).length === 1) {
      return "#" + cssEscape(el.id);
    }
    for (const attr of ["data-testid", "data-test", "name", "aria-label"]) {
      const v = el.getAttribute(attr);
      if (v && v.length < 80) {
        const sel = el.tagName.toLowerCase() + "[" + attr + "=" + JSON.stringify(v) + "]";
        try { if (document.querySelectorAll(sel).length === 1) return sel; } catch {}
      }
    }
    const parts = [];
    let cur = el;
    for (let depth = 0; cur && cur.nodeType === 1 && depth < 5; depth++) {
      let part = cur.tagName.toLowerCase();
      if (cur.id) {
        part = "#" + cssEscape(cur.id);
        parts.unshift(part);
        break;
      }
      const cls = [...(cur.classList || [])]
        .filter((c) => c && !/^(active|hover|focus|selected|open|show|ng-|js-)/i.test(c) && c.length < 40)
        .slice(0, 2);
      if (cls.length) part += "." + cls.map(cssEscape).join(".");
      const parent = cur.parentElement;
      if (parent) {
        const same = [...parent.children].filter((c) => c.tagName === cur.tagName);
        if (same.length > 1) part += ":nth-of-type(" + (same.indexOf(cur) + 1) + ")";
      }
      parts.unshift(part);
      const joined = parts.join(" > ");
      try { if (document.querySelectorAll(joined).length === 1) return joined; } catch {}
      cur = parent;
    }
    return parts.join(" > ");
  };

  const buildXPath = (el) => {
    if (!el || el.nodeType !== 1) return "";
    if (el.id) return "//*[@id=" + JSON.stringify(el.id) + "]";
    const parts = [];
    let cur = el;
    while (cur && cur.nodeType === 1) {
      let idx = 1;
      let sib = cur.previousElementSibling;
      while (sib) {
        if (sib.tagName === cur.tagName) idx++;
        sib = sib.previousElementSibling;
      }
      parts.unshift(cur.tagName.toLowerCase() + "[" + idx + "]");
      cur = cur.parentElement;
    }
    return "/" + parts.join("/");
  };

  const isPickerNode = (el) => el && el.getAttribute && el.getAttribute("data-af-picker") === "1";

  const onMove = (e) => {
    if (!state.active) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || isPickerNode(el)) return;
    state.hovered = el;
    const r = el.getBoundingClientRect();
    overlay.style.display = "block";
    overlay.style.left = r.left + "px";
    overlay.style.top = r.top + "px";
    overlay.style.width = r.width + "px";
    overlay.style.height = r.height + "px";
    const css = buildCss(el);
    badge.style.display = "block";
    badge.textContent = css;
    badge.style.left = Math.max(8, Math.min(window.innerWidth - 320, r.left)) + "px";
    badge.style.top = Math.max(46, r.top - 28) + "px";
  };

  const cleanup = () => {
    state.active = false;
    document.removeEventListener("mousemove", onMove, true);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("keydown", onKey, true);
    overlay.remove();
    badge.remove();
    banner.remove();
  };

  const onClick = (e) => {
    if (!state.active) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    const el = state.hovered || e.target;
    if (el && !isPickerNode(el)) {
      state.picked = {
        css: buildCss(el),
        xpath: buildXPath(el),
        tag: el.tagName.toLowerCase(),
        text: (el.innerText || el.value || "").trim().slice(0, 200),
        href: el.getAttribute("href") || "",
        src: el.getAttribute("src") || "",
        id: el.id || "",
        classes: [...(el.classList || [])].slice(0, 10)
      };
    }
    cleanup();
  };

  const onKey = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      state.cancelled = true;
      cleanup();
    }
  };

  document.addEventListener("mousemove", onMove, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("keydown", onKey, true);
  window.__afPicker = { state, stop: cleanup };
  return { ok: true };
})()`;

async function startPicker(client, profile) {
  await client.page(profile, "POST", "/evaluate", { script: PICKER_INSTALL_EXPR });
  return { ok: true, profile };
}

async function pollPicker(client, profile) {
  const res = await client.page(profile, "POST", "/evaluate", {
    script: "(() => window.__afPicker ? { active: window.__afPicker.state.active, picked: window.__afPicker.state.picked, cancelled: Boolean(window.__afPicker.state.cancelled) } : { active: false, picked: null, cancelled: false })()"
  });
  return res?.result || { active: false, picked: null, cancelled: false };
}

async function stopPicker(client, profile) {
  await client.page(profile, "POST", "/evaluate", {
    script: "(() => { if (window.__afPicker && window.__afPicker.stop) window.__afPicker.stop(); return true; })()"
  }).catch(() => {});
  return { ok: true };
}

module.exports = { startPicker, pollPicker, stopPicker };
