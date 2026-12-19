"use strict";

const { describe, it, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { openDatabase } = require("../src/core/db");
const { LogStore, StorageStore, ScheduleStore } = require("../src/core/app-data");
const { FlowStore } = require("../src/core/store");
const { FlowRunner } = require("../src/core/runner");
const { Scheduler, cronMatches } = require("../src/core/scheduler");
const { generateTotp, executeDataAction } = require("../src/core/data-actions");

function waitUntil(fn, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const tick = () => {
      if (fn()) return resolve();
      if (Date.now() - start > timeoutMs) return reject(new Error("waitUntil timeout"));
      setTimeout(tick, 20);
    };
    tick();
  });
}

function createFakeClient() {
  const running = new Set();
  const stopped = [];
  return {
    running,
    stopped,
    async status(name) { return { is_running: running.has(name) }; },
    async launch(name) { running.add(name); return { success: true }; },
    async stop(name) { running.delete(name); stopped.push(name); return { success: true }; },
    async page(_name, method, route) {
      if (method === "GET" && route === "/tabs") return { tabs: [{ index: 0, url: "https://example.com", active: true }] };
      return { ok: true, url: "https://example.com" };
    }
  };
}

describe("FlowRunner, Data Actions & Scheduler", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "autoflow-runner-"));
  const filesRoot = path.join(tmpDir, "files");
  fs.mkdirSync(filesRoot, { recursive: true });
  const db = openDatabase(tmpDir);
  const logs = new LogStore(db);
  const storage = new StorageStore(db);
  const schedules = new ScheduleStore(db);
  const flows = new FlowStore(db);

  after(() => {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("executes js_code, loops, conditions, and storage data", async () => {
    const client = createFakeClient();
    const runner = new FlowRunner(client, { logStore: logs, filesRoot });
    storage.put({ name: "Items", rows: [{ v: 10 }, { v: 20 }, { v: 30 }] });
    runner.setStorageProvider(() => storage.asContext());
    runner.setStorageStore(storage);

    const flow = flows.put({
      name: "Sum Flow",
      variables: { sum: 0 },
      steps: [
        { id: "loop1", type: "loop_data", source: "storage.Items", itemVariable: "row", loopId: "L1" },
        { id: "js1", type: "js_code", code: "const s = Number(RefData('variables', 'sum') || 0); const r = RefData('variables', 'row'); SetVariable('sum', s + Number(r.v));" },
        { id: "brk1", type: "loop_breakpoint", loopId: "L1" },
        { id: "cond1", type: "conditions", rules: [{ left: "{{variables.sum}}", op: "==", right: "60" }], match: "all" },
        { id: "ok1", type: "set_variable", variable: "status", value: "passed" },
        { id: "no1", type: "set_variable", variable: "status", value: "failed" }
      ],
      connections: [
        { from: "start", to: "loop1", handle: "out" },
        { from: "loop1", to: "js1", handle: "out" },
        { from: "js1", to: "brk1", handle: "out" },
        { from: "brk1", to: "cond1", handle: "out" },
        { from: "cond1", to: "ok1", handle: "true" },
        { from: "cond1", to: "no1", handle: "false" },
        { from: "ok1", to: "end", handle: "out" },
        { from: "no1", to: "end", handle: "out" }
      ]
    });

    const run = runner.start(flow, "p1", { closeProfileAfter: true });
    await waitUntil(() => run.status === "success" || run.status === "error");
    assert.equal(run.status, "success", run.error || "");
    assert.equal(run.variables.sum, 60);
    assert.equal(run.variables.status, "passed");
    assert.equal(client.stopped.includes("p1"), true);
  });

  it("supports breakpoint pause & resume", async () => {
    const client = createFakeClient();
    const runner = new FlowRunner(client, { logStore: logs, filesRoot });
    const flow = flows.put({
      name: "Debug Flow",
      steps: [
        { id: "s1", type: "set_variable", variable: "a", value: "1", breakpoint: true },
        { id: "s2", type: "set_variable", variable: "b", value: "2" }
      ]
    });
    const run = runner.start(flow, "p_dbg");
    await waitUntil(() => run.status === "paused");
    assert.equal(run.pausedAtStepId, "s1");
    runner.resume(run.id, { step: true });
    await waitUntil(() => run.status === "paused" && run.pausedAtStepId === "s2");
    runner.resume(run.id, { step: false });
    await waitUntil(() => run.status === "success");
    assert.equal(run.variables.b, "2");
  });

  it("handles File, Excel, CSV, TOTP and blocks path traversal", () => {
    const ctx = { variables: { rows: [{ name: "A", score: 9 }, { name: "B", score: 7 }] }, storage: {} };
    executeDataAction({ type: "excel_write", path: "report.xlsx", sheet: "S1", source: "variables.rows" }, ctx, { filesRoot });
    executeDataAction({ type: "excel_read", path: "report.xlsx", sheet: "S1", variable: "readBack" }, ctx, { filesRoot });
    assert.equal(ctx.variables.readBack.length, 2);
    assert.equal(ctx.variables.readBack[0].name, "A");

    executeDataAction({ type: "export_data", source: "variables.rows", format: "csv", path: "report.csv", assignVariable: true, variableName: "csvPath" }, ctx, { filesRoot });
    assert.ok(fs.readFileSync(ctx.variables.csvPath, "utf8").includes("name,score"));

    // RFC 6238 test vector for base32 "JBSWY3DPEHPK3PXP"
    const otp = generateTotp("JBSWY3DPEHPK3PXP", 1700000000000);
    assert.match(otp, /^\d{6}$/);

    assert.throws(() => executeDataAction({ type: "read_file", path: "../../etc/passwd", variable: "x" }, ctx, { filesRoot }));
  });

  it("matches cron expressions and tracks schedule history", async () => {
    assert.equal(cronMatches("*/15 10 * * *", new Date(2026, 5, 1, 10, 30)), true);
    assert.equal(cronMatches("*/15 10 * * *", new Date(2026, 5, 1, 10, 31)), false);

    const client = createFakeClient();
    const runner = new FlowRunner(client, { logStore: logs, filesRoot });
    const flow = flows.put({ name: "Cron Flow", steps: [{ id: "l1", type: "log", message: "ping" }] });
    const sched = schedules.put({ name: "Every 10m", flowId: flow.id, profiles: ["p_cron"], kind: "interval", intervalMinutes: 10 });
    const scheduler = new Scheduler({ scheduleStore: schedules, flowStore: flows, runner });

    const job = scheduler.runNow(sched.id);
    await waitUntil(() => job.status === "success");
    scheduler.reconcile();
    const hist = scheduler.history(sched.id);
    assert.equal(hist.runs.length, 1);
    assert.equal(hist.runs[0].status, "success");
  });
});
