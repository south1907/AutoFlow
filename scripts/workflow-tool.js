#!/usr/bin/env node
"use strict";

/**
 * AutoFlow Workflow CLI — list / get / types / validate / build / patch / delete / export / import.
 * Supports AutoFlow JSON and FoxLogin JSON files.
 *
 * Usage:
 *   npm run workflow -- list
 *   npm run workflow -- import --file "/tmp/flow.json"
 *   npm run workflow -- export <id|name> --out /tmp/flow.json
 */

const fs = require("node:fs");
const path = require("node:path");
const { FlowStore } = require("../src/core/store");
const { openDatabase, defaultDataDir } = require("../src/core/db");
const {
  STEP_TYPES,
  validateFlow,
  exportFlowPackage,
  parseFlowImport,
  uniqueFlowName
} = require("../src/core/flow");

function die(message, code = 1) {
  console.error(message);
  process.exit(code);
}

function parseArgs(argv) {
  const args = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--") continue;
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) args.flags[key] = true;
      else { args.flags[key] = next; i += 1; }
    } else {
      args._.push(token);
    }
  }
  return args;
}

function openStore(flags) {
  const dataDir = path.resolve(flags.data || defaultDataDir());
  return new FlowStore(openDatabase(dataDir));
}

function readPayload(flags) {
  if (flags.stdin || flags.file === "-") return JSON.parse(fs.readFileSync(0, "utf8") || "{}");
  if (flags.file) return JSON.parse(fs.readFileSync(path.resolve(flags.file), "utf8"));
  die("Cần --file <path> hoặc --stdin");
}

function findFlow(store, key) {
  if (!key) return null;
  const byId = store.get(key);
  if (byId) return byId;
  const lower = String(key).toLowerCase();
  return store.all().find((f) => f.name.toLowerCase() === lower)
    || store.all().find((f) => f.name.toLowerCase().includes(lower))
    || null;
}

const args = parseArgs(process.argv.slice(2));
const cmd = args._[0] || "help";

if (cmd === "help" || cmd === "-h" || cmd === "--help") {
  console.log(`AutoFlow Workflow CLI
Commands:
  list [--json]
  get <id|name>
  types [--category <cat>] [--json]
  validate --file <path>
  import --file <path.json> [--name <newName>]
  export <id|name> [--out <path>]
  delete <id|name>`);
  process.exit(0);
}

if (cmd === "types") {
  const cat = args.flags.category;
  const entries = Object.entries(STEP_TYPES)
    .filter(([, meta]) => !cat || meta.category === cat)
    .map(([type, meta]) => ({ type, ...meta }));
  if (args.flags.json) console.log(JSON.stringify(entries, null, 2));
  else entries.forEach((e) => console.log(`${e.type.padEnd(22)} [${e.category}] ${e.label}`));
  process.exit(0);
}

if (cmd === "validate") {
  const raw = readPayload(args.flags);
  const parsed = parseFlowImport(raw);
  const valid = validateFlow(parsed);
  console.log(JSON.stringify({ ok: true, name: valid.name, steps: valid.steps.length, connections: valid.connections.length }, null, 2));
  process.exit(0);
}

const store = openStore(args.flags);

if (cmd === "list") {
  const flows = store.all();
  if (args.flags.json) console.log(JSON.stringify(flows, null, 2));
  else {
    if (!flows.length) console.log("(chưa có flow)");
    for (const f of flows) console.log(`${f.id}  |  ${f.name}  (${f.steps.length} nodes)`);
  }
  process.exit(0);
}

if (cmd === "get") {
  const flow = findFlow(store, args._[1]);
  if (!flow) die(`Không tìm thấy flow: ${args._[1]}`);
  console.log(JSON.stringify(flow, null, 2));
  process.exit(0);
}

if (cmd === "import") {
  const raw = readPayload(args.flags);
  const draft = parseFlowImport(raw, { name: args.flags.name });
  draft.name = uniqueFlowName(store.all().map((f) => f.name), draft.name);
  const saved = store.put(draft);
  console.log(JSON.stringify({ ok: true, id: saved.id, name: saved.name, steps: saved.steps.length }, null, 2));
  process.exit(0);
}

if (cmd === "export") {
  const flow = findFlow(store, args._[1]);
  if (!flow) die(`Không tìm thấy flow: ${args._[1]}`);
  const pkg = exportFlowPackage(flow);
  const text = JSON.stringify(pkg, null, 2);
  if (args.flags.out) {
    fs.writeFileSync(path.resolve(args.flags.out), text, "utf8");
    console.log(`Đã xuất flow "${flow.name}" → ${args.flags.out}`);
  } else {
    console.log(text);
  }
  process.exit(0);
}

if (cmd === "delete") {
  const flow = findFlow(store, args._[1]);
  if (!flow) die(`Không tìm thấy flow: ${args._[1]}`);
  store.delete(flow.id);
  console.log(`Đã xóa flow "${flow.name}" (${flow.id})`);
  process.exit(0);
}

die(`Lệnh không hỗ trợ: ${cmd}`);
