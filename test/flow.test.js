"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { substitute, evaluateExpression, evaluateRules } = require("../src/core/expression");
const { validateFlow, exportFlowPackage, parseFlowImport } = require("../src/core/flow");

describe("Expression engine", () => {
  it("resolves nested paths, storage alias, loopData and builtin functions", () => {
    const ctx = {
      variables: { user: { name: "An" }, items: [{ url: "https://a.vn" }, { url: "https://b.vn" }] },
      storage: { Leads: [{ email: "hi@test.vn" }] },
      loopData: { L1: { $index: 2, data: "row-2" } }
    };
    assert.equal(substitute("Hi {{variables.user.name}}", ctx), "Hi An");
    assert.equal(substitute("{{variables.items[1].url}}", ctx), "https://b.vn");
    assert.equal(substitute("{{table.Leads[0].email}}", ctx), "hi@test.vn");
    assert.equal(substitute("{{loopData.L1}}#{{loopData.L1.$index}}", ctx), "row-2#2");
    assert.equal(substitute("{{$getLength(variables.items)}}", ctx), "2");
    assert.equal(substitute("{{!!2+3*4}}", ctx), "14");
    assert.equal(substitute("{{!!process.exit(1)}}", ctx), "");
    assert.match(substitute("{{$date('yyyy-MM-dd')}}", ctx), /^\d{4}-\d{2}-\d{2}$/);
    assert.match(substitute("{{$randData('?u?u?d?d')}}", ctx), /^[A-Z]{2}\d{2}$/);
  });

  it("evaluates conditions and multi-rules", () => {
    const ctx = { variables: { status: "active", count: 5, empty: "" } };
    assert.equal(evaluateExpression("{{variables.count}} >= 5 && {{variables.status}} == active", ctx), true);
    assert.equal(evaluateRules([
      { left: "{{variables.status}}", op: "contains", right: "act" },
      { left: "{{variables.empty}}", op: "empty", right: "" }
    ], ctx, "all"), true);
    assert.equal(evaluateRules([
      { left: "{{variables.count}}", op: ">", right: "100" },
      { left: "{{variables.status}}", op: "==", right: "active" }
    ], ctx, "any"), true);
  });
});

describe("Flow validation & JSON export/import", () => {
  it("validates re-entrant loop and rejects cycles", () => {
    const valid = validateFlow({
      name: "Loop Test",
      steps: [
        { id: "s1", type: "repeat_task", repeatFor: 3, loopId: "lp1" },
        { id: "s2", type: "log", message: "step {{loop.index}}" },
        { id: "s3", type: "loop_breakpoint", loopId: "lp1" }
      ],
      connections: [
        { from: "start", to: "s1", handle: "out" },
        { from: "s1", to: "s2", handle: "out" },
        { from: "s2", to: "s3", handle: "out" },
        { from: "s3", to: "end", handle: "out" }
      ]
    });
    assert.equal(valid.steps.length, 3);

    assert.throws(() => validateFlow({
      name: "Cycle",
      steps: [{ id: "a", type: "log", message: "1" }, { id: "b", type: "log", message: "2" }],
      connections: [
        { from: "start", to: "a", handle: "out" },
        { from: "a", to: "b", handle: "out" },
        { from: "b", to: "a", handle: "out" }
      ]
    }));
  });

  it("roundtrips AutoFlow JSON export and import", () => {
    const flow = validateFlow({
      name: "Roundtrip Flow",
      steps: [
        { id: "n1", type: "navigate", url: "https://example.com" },
        { id: "n2", type: "log", message: "done" }
      ],
      connections: [
        { from: "start", to: "n1", handle: "out" },
        { from: "n1", to: "n2", handle: "out" },
        { from: "n2", to: "end", handle: "out" }
      ]
    });
    const pkg = exportFlowPackage(flow);
    const reimported = parseFlowImport(pkg);
    assert.equal(reimported.name, flow.name);
    assert.equal(reimported.steps.length, 2);
  });
});
