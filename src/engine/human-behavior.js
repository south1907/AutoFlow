"use strict";

const QWERTY_NEIGHBORS = Object.freeze({
  a: "qwsz", b: "vghn", c: "xdfv", d: "erfcxs", e: "wsdr",
  f: "rtgvcd", g: "tyhbvf", h: "yujnbg", i: "ujko", j: "uikmnh",
  k: "iolmj", l: "opk", m: "njk", n: "bhjm", o: "iklp",
  p: "ol", q: "wa", r: "edft", s: "wedxza", t: "rfgy",
  u: "yhji", v: "cfgb", w: "qase", x: "zsdc", y: "tghu", z: "asx"
});

function randomBetween(min, max, rng = Math.random) {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  return lo + rng() * (hi - lo);
}

function gaussianRandom(mean, stdDev, min, max, rng = Math.random) {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  const val = mean + z * stdDev;
  return Math.max(min, Math.min(max, val));
}

function sleep(ms, signal = null) {
  const duration = Math.max(0, Math.round(Number(ms) || 0));
  if (duration <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error("Đã dừng thao tác"));
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve();
    }, duration);
    function onAbort() {
      clearTimeout(timer);
      reject(new Error("Đã dừng thao tác"));
    }
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
  });
}

function pickBoxPoint(box, { marginRatio = 0.24, rng = Math.random } = {}) {
  const x = Number(box?.x) || 0;
  const y = Number(box?.y) || 0;
  const w = Math.max(2, Number(box?.width) || 2);
  const h = Math.max(2, Number(box?.height) || 2);
  const margin = Math.max(0.05, Math.min(0.45, Number(marginRatio) || 0.24));
  const rx = gaussianRandom(0.5, 0.16, margin, 1 - margin, rng);
  const ry = gaussianRandom(0.5, 0.16, margin, 1 - margin, rng);
  return {
    x: Math.round((x + w * rx) * 10) / 10,
    y: Math.round((y + h * ry) * 10) / 10
  };
}

function cubicBezier(t, p0, p1, p2, p3) {
  const u = 1 - t;
  return (u * u * u * p0) + (3 * u * u * t * p1) + (3 * u * t * t * p2) + (t * t * t * p3);
}

/**
 * Generate a natural cubic Bézier trajectory with Fitts-like easing, subtle jitter,
 * and optional slight overshoot + correction.
 */
function generateBezierPath(from, to, { steps = 0, spread = 0.28, overshoot = true, rng = Math.random } = {}) {
  const x0 = Number(from?.x) || 0;
  const y0 = Number(from?.y) || 0;
  const x3 = Number(to?.x) || 0;
  const y3 = Number(to?.y) || 0;
  const dx = x3 - x0;
  const dy = y3 - y0;
  const dist = Math.hypot(dx, dy);

  if (dist < 2) {
    return [{ x: x3, y: y3, delayMs: Math.round(randomBetween(8, 22, rng)) }];
  }

  const totalSteps = steps > 0
    ? Math.max(4, Math.min(80, Math.round(steps)))
    : Math.max(10, Math.min(48, Math.round(10 + Math.sqrt(dist) * 1.15)));

  // Perpendicular normal for organic curve bow
  const nx = -dy / dist;
  const ny = dx / dist;
  const sign = rng() < 0.5 ? -1 : 1;
  const bow1 = sign * dist * randomBetween(0.06, spread, rng);
  const bow2 = sign * dist * randomBetween(0.03, spread * 0.75, rng) * (rng() < 0.25 ? -1 : 1);

  const c1x = x0 + dx * randomBetween(0.2, 0.4, rng) + nx * bow1;
  const c1y = y0 + dy * randomBetween(0.2, 0.4, rng) + ny * bow1;
  const c2x = x0 + dx * randomBetween(0.6, 0.85, rng) + nx * bow2;
  const c2y = y0 + dy * randomBetween(0.6, 0.85, rng) + ny * bow2;

  const doOvershoot = overshoot && dist > 90 && rng() < 0.35;
  const overshootPx = doOvershoot ? randomBetween(2.5, 6.5, rng) : 0;
  const targetX = doOvershoot ? x3 + (dx / dist) * overshootPx : x3;
  const targetY = doOvershoot ? y3 + (dy / dist) * overshootPx : y3;

  const points = [];
  for (let i = 1; i <= totalSteps; i += 1) {
    const rawT = i / totalSteps;
    // Smoothstep ease-in-out so cursor accelerates then slows on approach
    const t = rawT * rawT * (3 - 2 * rawT);
    const jitterScale = (1 - Math.abs(rawT - 0.5) * 2) * Math.min(1.6, dist * 0.008);
    const jx = i === totalSteps ? 0 : randomBetween(-jitterScale, jitterScale, rng);
    const jy = i === totalSteps ? 0 : randomBetween(-jitterScale, jitterScale, rng);
    const px = cubicBezier(t, x0, c1x, c2x, targetX) + jx;
    const py = cubicBezier(t, y0, c1y, c2y, targetY) + jy;
    // Slightly longer frame dwell at start/end of movement
    const edgeSlow = rawT < 0.15 || rawT > 0.85 ? 1.5 : 1;
    const delayMs = Math.round(randomBetween(5, 16, rng) * edgeSlow);
    points.push({ x: Math.round(px * 10) / 10, y: Math.round(py * 10) / 10, delayMs });
  }

  if (doOvershoot) {
    const midX = (targetX + x3) / 2;
    const midY = (targetY + y3) / 2;
    points.push({ x: Math.round(midX * 10) / 10, y: Math.round(midY * 10) / 10, delayMs: Math.round(randomBetween(14, 28, rng)) });
    points.push({ x: x3, y: y3, delayMs: Math.round(randomBetween(12, 24, rng)) });
  }

  return points;
}

/**
 * Plan realistic human keystrokes with variable cadence, punctuation pauses,
 * and optional QWERTY neighbor typos followed by Backspace correction.
 */
function planHumanTyping(text, { baseDelay = 75, typoRate = 0, rng = Math.random } = {}) {
  const str = String(text ?? "");
  const mean = Math.max(15, Math.min(400, Number(baseDelay) || 75));
  const rate = Math.max(0, Math.min(0.15, Number(typoRate) || 0));
  const events = [];

  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    const lower = ch.toLowerCase();
    const neighbors = QWERTY_NEIGHBORS[lower];

    if (rate > 0 && neighbors && i > 0 && i < str.length - 1 && rng() < rate) {
      const wrongBase = neighbors[Math.floor(rng() * neighbors.length)];
      const wrongChar = ch === ch.toUpperCase() && ch !== lower ? wrongBase.toUpperCase() : wrongBase;
      events.push({
        type: "char",
        char: wrongChar,
        delayMs: Math.round(gaussianRandom(mean, mean * 0.3, 18, mean * 2.2, rng))
      });
      events.push({
        type: "backspace",
        delayMs: Math.round(randomBetween(110, 250, rng))
      });
    }

    let delay = gaussianRandom(mean, mean * 0.35, 16, mean * 2.8, rng);
    if (ch === " ") delay += randomBetween(15, 65, rng);
    else if (/[.,!?;:\n]/.test(ch)) delay += randomBetween(50, 160, rng);
    else if (i > 0 && str[i - 1] === ch) delay *= 0.72; // double letter faster

    events.push({ type: "char", char: ch, delayMs: Math.round(delay) });
  }

  return events;
}

/**
 * Split a scroll delta into smooth inertial wheel ticks whose sum matches (deltaX, deltaY).
 */
function planHumanScroll(deltaX = 0, deltaY = 0, { steps = 0, rng = Math.random } = {}) {
  const totalX = Number(deltaX) || 0;
  const totalY = Number(deltaY) || 0;
  const mag = Math.hypot(totalX, totalY);
  if (mag < 1) return [];

  const count = steps > 0
    ? Math.max(2, Math.min(40, Math.round(steps)))
    : Math.max(4, Math.min(22, Math.round(4 + Math.sqrt(mag) / 4.2)));

  // Ease-out bell weights (fast initial flick, decelerating inertia tail)
  const weights = [];
  let sumW = 0;
  for (let i = 0; i < count; i += 1) {
    const t = (i + 0.5) / count;
    const bell = Math.sin(Math.PI * Math.pow(t, 0.72));
    const w = Math.max(0.15, bell * randomBetween(0.85, 1.15, rng));
    weights.push(w);
    sumW += w;
  }

  const ticks = [];
  let accX = 0;
  let accY = 0;
  for (let i = 0; i < count; i += 1) {
    const isLast = i === count - 1;
    const frac = weights[i] / sumW;
    const stepX = isLast ? Math.round((totalX - accX) * 10) / 10 : Math.round(totalX * frac * 10) / 10;
    const stepY = isLast ? Math.round((totalY - accY) * 10) / 10 : Math.round(totalY * frac * 10) / 10;
    accX += stepX;
    accY += stepY;
    const progress = (i + 1) / count;
    const delayMs = Math.round(randomBetween(16, 48, rng) * (0.7 + progress * 0.8));
    ticks.push({ deltaX: stepX, deltaY: stepY, delayMs });
  }
  return ticks;
}

async function moveMouseHuman(page, from, to, { steps = 0, overshoot = true, signal = null } = {}) {
  const path = generateBezierPath(from, to, { steps, overshoot });
  for (const pt of path) {
    if (signal?.aborted) throw new Error("Đã dừng thao tác");
    await page.mouse.move(pt.x, pt.y);
    if (pt.delayMs > 0) await sleep(pt.delayMs, signal);
  }
  const last = path[path.length - 1] || to;
  return { x: last.x, y: last.y, steps: path.length };
}

async function typeHuman(page, text, { baseDelay = 75, typoRate = 0, signal = null } = {}) {
  const plan = planHumanTyping(text, { baseDelay, typoRate });
  for (const ev of plan) {
    if (signal?.aborted) throw new Error("Đã dừng thao tác");
    if (ev.type === "backspace") {
      await page.keyboard.press("Backspace");
    } else if (ev.char === "\n") {
      await page.keyboard.press("Enter");
    } else {
      await page.keyboard.type(ev.char);
    }
    if (ev.delayMs > 0) await sleep(ev.delayMs, signal);
  }
  return { events: plan.length };
}

async function scrollHuman(page, deltaX, deltaY, { steps = 0, signal = null } = {}) {
  const ticks = planHumanScroll(deltaX, deltaY, { steps });
  for (const tick of ticks) {
    if (signal?.aborted) throw new Error("Đã dừng thao tác");
    if (typeof page.mouse?.wheel === "function") {
      await page.mouse.wheel({ deltaX: tick.deltaX, deltaY: tick.deltaY });
    } else {
      await page.evaluate((dx, dy) => window.scrollBy(dx, dy), tick.deltaX, tick.deltaY);
    }
    if (tick.delayMs > 0) await sleep(tick.delayMs, signal);
  }
  return { ticks: ticks.length };
}

module.exports = {
  randomBetween,
  gaussianRandom,
  pickBoxPoint,
  generateBezierPath,
  planHumanTyping,
  planHumanScroll,
  moveMouseHuman,
  typeHuman,
  scrollHuman
};
