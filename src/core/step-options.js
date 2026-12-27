"use strict";

const FIND_BY = new Set(["cssSelector", "xpath", "text"]);

function optionalString(value, max = 20_000) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new Error("Giá trị phải là chuỗi");
  if (value.length > max) throw new Error(`Chuỗi tối đa ${max} ký tự`);
  return value;
}

function validateDelay(input, label) {
  const delay = input === undefined || input === "" ? 0 : Number(input);
  if (!Number.isInteger(delay) || delay < 0 || delay > 120_000) {
    throw new Error(`${label}: delay phải từ 0 đến 120000 ms`);
  }
  return delay;
}

function validateTimeout(input, label, fallback = 10_000) {
  const timeout = input === undefined || input === "" ? fallback : Number(input);
  if (!Number.isInteger(timeout) || timeout < 100 || timeout > 55_000) {
    throw new Error(`${label}: timeout phải từ 100 đến 55000 ms`);
  }
  return timeout;
}

function applyCommonMeta(step, input, label) {
  step.description = optionalString(input.description, 500);
  step.disableBlock = input.disableBlock === true;
  step.breakpoint = input.breakpoint === true;
  step.delay = validateDelay(input.delay, label);
  const rc = input.stepRetryCount === undefined || input.stepRetryCount === "" ? 0 : Number(input.stepRetryCount);
  step.stepRetryCount = Number.isInteger(rc) && rc >= 0 && rc <= 10 ? rc : 0;
  const rd = input.stepRetryDelayMs === undefined || input.stepRetryDelayMs === "" ? 1000 : Number(input.stepRetryDelayMs);
  step.stepRetryDelayMs = Number.isInteger(rd) && rd >= 0 && rd <= 60_000 ? rd : 1000;
  step.continueOnError = input.continueOnError === true;
  step.enableErrorBranch = input.enableErrorBranch === true;
  step.errorVariable = optionalString(input.errorVariable, 120);
  return step;
}

function applySelectorMeta(step, input, label, { required = true } = {}) {
  const findBy = String(input.findBy || "cssSelector");
  if (!FIND_BY.has(findBy)) throw new Error(`${label}: findBy không hợp lệ`);
  step.findBy = findBy;
  const selector = optionalString(input.selector, 2000);
  if (required && !selector.trim()) throw new Error(`${label}: selector không được để trống`);
  step.selector = selector.trim();
  step.waitForSelector = input.waitForSelector === true;
  step.waitSelectorTimeout = validateTimeout(
    input.waitSelectorTimeout,
    label,
    step.waitForSelector ? 5_000 : (input.timeout !== undefined && input.timeout !== "" ? Number(input.timeout) || 10_000 : 10_000)
  );
  return step;
}

function applyVariableMeta(step, input, { defaultName = "", defaultAssign = true } = {}) {
  const name = optionalString(input.variableName ?? input.variable, 120) || defaultName;
  step.assignVariable = input.assignVariable === undefined ? defaultAssign : input.assignVariable === true;
  step.variableName = name;
  step.variable = name;
  return step;
}

function playwrightSelector(step) {
  const sel = String(step?.selector || "").trim();
  if (!sel) return sel;
  if (/^(xpath=|text=|role=|css=)/i.test(sel)) return sel;
  if (step.findBy === "xpath") return `xpath=${sel}`;
  if (step.findBy === "text") return `text=${sel}`;
  return sel;
}

function effectiveTimeout(step, fallback = 10_000) {
  if (step.waitForSelector) return Number(step.waitSelectorTimeout) || 5_000;
  const t = Number(step.timeout);
  if (Number.isInteger(t) && t >= 100) return t;
  return Number(step.waitSelectorTimeout) || fallback;
}

function shouldAssign(step) {
  if (step.assignVariable === false) return false;
  return Boolean(step.variableName || step.variable);
}

function assignName(step) {
  return step.variableName || step.variable || "";
}

module.exports = {
  FIND_BY,
  optionalString,
  validateDelay,
  validateTimeout,
  applyCommonMeta,
  applySelectorMeta,
  applyVariableMeta,
  playwrightSelector,
  effectiveTimeout,
  shouldAssign,
  assignName
};
