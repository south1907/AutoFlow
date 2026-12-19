"use strict";

function parseSnapshotCandidates(snapshot) {
  const text = typeof snapshot === "string" ? snapshot : (snapshot?.tree || snapshot?.snapshot || JSON.stringify(snapshot || ""));
  const lines = String(text).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const candidates = [];
  const seen = new Set();

  function push(item) {
    const key = `${item.action}:${item.selector}`;
    if (seen.has(key) || candidates.length >= 40) return;
    seen.add(key);
    candidates.push(item);
  }

  for (const line of lines) {
    const roleName = line.match(/^(button|link|textbox|checkbox|radio|combobox|heading|img|tab)\s+"([^"]+)"/i)
      || line.match(/role[=:]?\s*(button|link|textbox)[^\n]*name[=:]?\s*"([^"]+)"/i);
    if (roleName) {
      const role = roleName[1].toLowerCase();
      const name = roleName[2];
      const selector = `role=${role}[name="${name.replace(/"/g, '\\"')}"]`;
      push({
        label: `${role}: ${name}`.slice(0, 80),
        selector,
        action: role === "textbox" ? "type" : "click",
        steps: role === "textbox"
          ? [{ type: "type", selector, text: "", timeout: 10000, clear: true, submit: false }]
          : [{ type: "click", selector, timeout: 10000 }]
      });
      continue;
    }
    const textMatch = line.match(/text[=:]?\s*"([^"]{2,80})"/i) || line.match(/^"([^"]{2,80})"$/);
    if (textMatch) {
      const value = textMatch[1];
      const selector = `text=${value}`;
      push({
        label: `text: ${value}`.slice(0, 80),
        selector,
        action: "click",
        steps: [{ type: "click", selector, timeout: 10000 }]
      });
    }
    const cssMatch = line.match(/([#.][a-zA-Z][\w-]{1,40}|\[name="[^"]+"\])/);
    if (cssMatch && /input|button|a |select/i.test(line)) {
      const selector = cssMatch[1];
      push({
        label: `css: ${selector}`,
        selector,
        action: /input|textbox/i.test(line) ? "type" : "click",
        steps: /input|textbox/i.test(line)
          ? [{ type: "type", selector, text: "", timeout: 10000, clear: true, submit: false }]
          : [{ type: "click", selector, timeout: 10000 }]
      });
    }
  }
  return candidates;
}

function suggestSteps({ url, selector, action = "click", text = "" } = {}) {
  const steps = [];
  if (url) steps.push({ type: "navigate", url });
  if (selector && action === "click") steps.push({ type: "click", selector, timeout: 10000 });
  if (selector && action === "type") steps.push({ type: "type", selector, text: text || "", timeout: 10000, clear: true, submit: false });
  if (selector && action === "text") steps.push({ type: "text", selector, variable: "captured" });
  if (selector && action === "wait") steps.push({ type: "wait", selector, timeout: 10000 });
  return steps;
}

function recorderInstallScript() {
  return `(() => {
    if (window.__autoflowRecorder?.active) return { active: true, url: location.href };
    const state = window.__autoflowRecorder = { active: true, events: [], cleanup: [] };
    const selectorFor = el => {
      if (!el || el.nodeType !== 1) return "body";
      if (el.id) return "#" + CSS.escape(el.id);
      for (const attr of ["data-testid", "data-test", "name", "aria-label"]) {
        const value = el.getAttribute(attr);
        if (value) return el.tagName.toLowerCase() + "[" + attr + "=" + JSON.stringify(value) + "]";
      }
      const role = el.getAttribute("role");
      const label = el.getAttribute("aria-label") || (el.innerText || "").trim().replace(/\\s+/g, " ").slice(0, 60);
      if (role && label) return "role=" + role + "[name=" + JSON.stringify(label) + "]";
      const parts = [];
      let node = el;
      while (node && node.nodeType === 1 && parts.length < 5) {
        let part = node.tagName.toLowerCase();
        const classes = [...node.classList].filter(v => /^[a-zA-Z][\\w-]*$/.test(v)).slice(0, 2);
        if (classes.length) part += "." + classes.map(v => CSS.escape(v)).join(".");
        const siblings = node.parentElement ? [...node.parentElement.children].filter(x => x.tagName === node.tagName) : [];
        if (siblings.length > 1) part += ":nth-of-type(" + (siblings.indexOf(node) + 1) + ")";
        parts.unshift(part);
        node = node.parentElement;
      }
      return parts.join(" > ");
    };
    const push = event => state.events.push({ ...event, url: location.href, at: new Date().toISOString() });
    const on = (type, fn, options = true) => { document.addEventListener(type, fn, options); state.cleanup.push(() => document.removeEventListener(type, fn, options)); };
    on("click", event => push({ action: "click", selector: selectorFor(event.target), button: event.button }));
    on("input", event => {
      const target = event.target;
      if (!target || !("value" in target)) return;
      push({ action: "type", selector: selectorFor(target), text: target.type === "password" ? "{{variables.password}}" : String(target.value || ""), inputType: target.type || "" });
    });
    on("change", event => {
      const target = event.target;
      if (!target || !("value" in target)) return;
      push({ action: "type", selector: selectorFor(target), text: target.type === "password" ? "{{variables.password}}" : String(target.value || ""), inputType: target.type || "" });
    });
    on("keydown", event => { if (["Enter", "Tab", "Escape"].includes(event.key)) push({ action: "press", selector: selectorFor(event.target), key: event.key }); });
    let scrollTimer;
    on("scroll", () => {
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => push({ action: "scroll", x: Math.round(scrollX), y: Math.round(scrollY) }), 180);
    }, true);
    return { active: true, url: location.href, title: document.title };
  })()`;
}

function recorderDrainScript({ stop = false } = {}) {
  return `(() => {
    const state = window.__autoflowRecorder;
    if (!state) return { active: false, events: [], url: location.href, title: document.title };
    const events = state.events.splice(0, state.events.length);
    if (${stop ? "true" : "false"}) {
      for (const fn of state.cleanup || []) { try { fn(); } catch {} }
      state.active = false;
    }
    return { active: state.active, events, url: location.href, title: document.title };
  })()`;
}

function recordedEventsToSteps(events = []) {
  const steps = [];
  for (const event of events) {
    if (!event || typeof event !== "object") continue;
    if (event.action === "navigate" && event.url) {
      if (steps.at(-1)?.type !== "navigate" || steps.at(-1).url !== event.url) steps.push({ type: "navigate", url: event.url });
    } else if (event.action === "click" && event.selector) {
      steps.push({ type: "click", selector: event.selector, timeout: 10000 });
    } else if (event.action === "type" && event.selector) {
      const previous = steps.at(-1);
      if (previous?.type === "type" && previous.selector === event.selector) previous.text = String(event.text || "");
      else steps.push({ type: "type", selector: event.selector, text: String(event.text || ""), timeout: 10000, clear: true, submit: false });
    } else if (event.action === "press" && event.key) {
      steps.push({ type: "press", key: event.key });
    } else if (event.action === "scroll") {
      steps.push({ type: "scroll", selector: "", x: Number(event.x) || 0, y: Number(event.y) || 0, delta_x: 0, delta_y: 0 });
    }
  }
  return steps.slice(0, 200);
}

module.exports = {
  parseSnapshotCandidates, suggestSteps,
  recorderInstallScript, recorderDrainScript, recordedEventsToSteps
};
