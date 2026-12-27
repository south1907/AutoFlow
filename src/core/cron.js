"use strict";

const MACROS = Object.freeze({
  "@hourly": "0 * * * *",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@weekly": "0 0 * * 0",
  "@monthly": "0 0 1 * *",
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *"
});

const MONTH_NAMES = Object.freeze({
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6,
  JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12
});

const DOW_NAMES = Object.freeze({
  SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6
});

const FIELD_SPECS = [
  { name: "minute", min: 0, max: 59, names: null, wrapSeven: false },
  { name: "hour", min: 0, max: 23, names: null, wrapSeven: false },
  { name: "dayOfMonth", min: 1, max: 31, names: null, wrapSeven: false },
  { name: "month", min: 1, max: 12, names: MONTH_NAMES, wrapSeven: false },
  { name: "dayOfWeek", min: 0, max: 7, names: DOW_NAMES, wrapSeven: true }
];

function parseAtom(token, spec) {
  const raw = String(token || "").trim().toUpperCase();
  if (!raw) throw new Error(`Trường ${spec.name} không hợp lệ`);
  if (spec.names && Object.prototype.hasOwnProperty.call(spec.names, raw)) {
    return spec.names[raw];
  }
  if (!/^\d+$/.test(raw)) {
    throw new Error(`Giá trị "${token}" không hợp lệ cho ${spec.name}`);
  }
  const num = Number(raw);
  if (num < spec.min || num > spec.max) {
    throw new Error(`Giá trị ${num} vượt ngoài phạm vi [${spec.min}-${spec.max}] của ${spec.name}`);
  }
  return num;
}

function parseField(part, spec) {
  const raw = String(part || "").trim();
  if (!raw) throw new Error(`Thiếu giá trị cho trường ${spec.name}`);
  const isWildcard = raw === "*";
  const values = new Set();

  for (const segment of raw.split(",")) {
    const piece = segment.trim();
    if (!piece) throw new Error(`Cú pháp dấu phẩy sai ở trường ${spec.name}`);
    const slashParts = piece.split("/");
    if (slashParts.length > 2) {
      throw new Error(`Cú pháp bước "/" không hợp lệ: "${piece}"`);
    }
    const base = slashParts[0];
    let step = 1;
    if (slashParts.length === 2) {
      if (!/^\d+$/.test(slashParts[1])) {
        throw new Error(`Bước nhảy không hợp lệ: "${piece}"`);
      }
      step = Number(slashParts[1]);
      if (step <= 0) throw new Error(`Bước nhảy phải > 0: "${piece}"`);
    }

    let start;
    let end;
    if (base === "*") {
      start = spec.min;
      end = spec.wrapSeven ? 6 : spec.max;
    } else if (base.includes("-")) {
      const range = base.split("-");
      if (range.length !== 2) throw new Error(`Khoảng giá trị không hợp lệ: "${piece}"`);
      start = parseAtom(range[0], spec);
      end = parseAtom(range[1], spec);
      if (spec.wrapSeven && end === 7 && start <= 6) {
        // e.g. 5-7 means Fri(5), Sat(6), Sun(0)
        for (let v = start; v <= 7; v += step) values.add(v === 7 ? 0 : v);
        continue;
      }
      if (spec.wrapSeven && start === 7) start = 0;
      if (spec.wrapSeven && end === 7) end = 0;
      if (start > end) {
        throw new Error(`Khoảng "${piece}" có bắt đầu > kết thúc`);
      }
    } else {
      start = parseAtom(base, spec);
      if (slashParts.length === 2) {
        end = spec.wrapSeven ? 6 : spec.max;
        if (spec.wrapSeven && start === 7) start = 0;
      } else {
        values.add(spec.wrapSeven && start === 7 ? 0 : start);
        continue;
      }
    }

    for (let v = start; v <= end; v += step) {
      values.add(spec.wrapSeven && v === 7 ? 0 : v);
    }
  }

  if (!values.size) throw new Error(`Trường ${spec.name} không khớp giá trị nào`);
  return { values, isWildcard };
}

function parseCron(expression) {
  const trimmed = String(expression || "").trim();
  if (!trimmed) throw new Error("Biểu thức cron không được để trống");
  const normalized = MACROS[trimmed.toLowerCase()] || trimmed;
  const parts = normalized.split(/\s+/);
  if (parts.length !== 5) {
    throw new Error("Biểu thức cron phải có đúng 5 trường (phút giờ ngày tháng thứ) hoặc macro (@hourly, @daily, @weekly, @monthly)");
  }
  const fields = parts.map((part, idx) => parseField(part, FIELD_SPECS[idx]));
  return {
    expression: trimmed,
    normalized,
    minute: fields[0].values,
    hour: fields[1].values,
    dayOfMonth: fields[2].values,
    month: fields[3].values,
    dayOfWeek: fields[4].values,
    domWild: fields[2].isWildcard,
    dowWild: fields[4].isWildcard
  };
}

function matchesParsed(parsed, date) {
  if (!parsed.minute.has(date.getMinutes())) return false;
  if (!parsed.hour.has(date.getHours())) return false;
  if (!parsed.month.has(date.getMonth() + 1)) return false;

  const domOk = parsed.dayOfMonth.has(date.getDate());
  const dowOk = parsed.dayOfWeek.has(date.getDay());
  if (!parsed.domWild && !parsed.dowWild) {
    return domOk || dowOk;
  }
  return domOk && dowOk;
}

function cronMatches(cron, date = new Date()) {
  try {
    const parsed = parseCron(cron);
    return matchesParsed(parsed, date);
  } catch {
    return false;
  }
}

function nextCronRun(cron, fromDate = new Date(), maxYears = 4) {
  const parsed = typeof cron === "string" ? parseCron(cron) : cron;
  const start = fromDate instanceof Date ? new Date(fromDate.getTime()) : new Date(fromDate);
  if (Number.isNaN(start.getTime())) return null;

  // Start checking from the next full minute
  const cursor = new Date(start.getTime());
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);

  const endYear = cursor.getFullYear() + maxYears;
  let guard = 0;

  while (cursor.getFullYear() <= endYear && guard < 100_000) {
    guard += 1;
    const month = cursor.getMonth() + 1;
    if (!parsed.month.has(month)) {
      cursor.setMonth(cursor.getMonth() + 1, 1);
      cursor.setHours(0, 0, 0, 0);
      continue;
    }

    const domOk = parsed.dayOfMonth.has(cursor.getDate());
    const dowOk = parsed.dayOfWeek.has(cursor.getDay());
    const dayMatches = (!parsed.domWild && !parsed.dowWild) ? (domOk || dowOk) : (domOk && dowOk);
    if (!dayMatches) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(0, 0, 0, 0);
      continue;
    }

    if (!parsed.hour.has(cursor.getHours())) {
      cursor.setHours(cursor.getHours() + 1, 0, 0, 0);
      continue;
    }

    if (!parsed.minute.has(cursor.getMinutes())) {
      cursor.setMinutes(cursor.getMinutes() + 1, 0, 0);
      continue;
    }

    return new Date(cursor.getTime());
  }
  return null;
}

function cronWasDueSince(cron, from, to, maxMinutes = 1440) {
  const start = from ? new Date(from) : null;
  if (!start || Number.isNaN(start.getTime())) return false;
  const end = to instanceof Date ? to : new Date(to);
  if (Number.isNaN(end.getTime()) || end <= start) return false;
  let parsed;
  try {
    parsed = parseCron(cron);
  } catch {
    return false;
  }
  const earliest = new Date(Math.max(start.getTime(), end.getTime() - maxMinutes * 60_000));
  const next = nextCronRun(parsed, earliest, 1);
  return Boolean(next && next.getTime() <= end.getTime());
}

function validateCron(expression) {
  try {
    const parsed = parseCron(expression);
    const next = nextCronRun(parsed, new Date());
    return {
      valid: true,
      error: null,
      normalized: parsed.normalized,
      nextRunAt: next ? next.toISOString() : null
    };
  } catch (err) {
    return {
      valid: false,
      error: err.message,
      normalized: null,
      nextRunAt: null
    };
  }
}

function nextScheduleRun(schedule, fromDate = new Date()) {
  if (!schedule || schedule.enabled === false) return null;
  const now = fromDate instanceof Date ? fromDate : new Date(fromDate);
  if (schedule.retryAt) {
    const retryMs = Date.parse(schedule.retryAt);
    if (Number.isFinite(retryMs) && retryMs > now.getTime()) {
      return new Date(retryMs).toISOString();
    }
  }
  if (schedule.kind === "cron") {
    try {
      const next = nextCronRun(schedule.cron, now);
      return next ? next.toISOString() : null;
    } catch {
      return null;
    }
  }
  const intervalMs = Math.max(1, Number(schedule.intervalMinutes) || 60) * 60_000;
  const lastMs = schedule.lastRunAt ? Date.parse(schedule.lastRunAt) : 0;
  if (!lastMs || Number.isNaN(lastMs)) {
    return now.toISOString();
  }
  const target = lastMs + intervalMs;
  return new Date(Math.max(target, now.getTime())).toISOString();
}

module.exports = {
  MACROS,
  parseCron,
  cronMatches,
  nextCronRun,
  cronWasDueSince,
  validateCron,
  nextScheduleRun
};
