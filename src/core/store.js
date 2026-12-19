"use strict";

const path = require("node:path");
const { validateFlow } = require("./flow");
const { openDatabase, defaultDataDir } = require("./db");

function resolveDb(dbOrDir) {
  if (dbOrDir && typeof dbOrDir.prepare === "function") return dbOrDir;
  if (typeof dbOrDir === "string") {
    const looksLikeFile = /\.(json|sqlite|db)$/i.test(dbOrDir);
    const dir = looksLikeFile ? path.dirname(dbOrDir) : dbOrDir;
    return openDatabase(dir);
  }
  return openDatabase(defaultDataDir());
}

class FlowStore {
  constructor(dbOrDir) {
    this.db = resolveDb(dbOrDir);
    for (const flow of this.all()) {
      try {
        validateFlow(flow);
      } catch (error) {
        console.warn(`[FlowStore] Bỏ qua flow hỏng "${flow?.name || flow?.id}": ${error.message}`);
        this.db.prepare("DELETE FROM workflows WHERE id = ?").run(flow.id);
      }
    }
  }

  _parse(row) {
    try { return JSON.parse(row.document); } catch { return null; }
  }

  all() {
    const rows = this.db.prepare("SELECT document FROM workflows ORDER BY updated_at ASC").all();
    const flows = [];
    for (const row of rows) {
      const flow = this._parse(row);
      if (!flow) continue;
      try { flows.push(validateFlow(flow)); } catch {}
    }
    return flows;
  }

  get(id) {
    const row = this.db.prepare("SELECT document FROM workflows WHERE id = ?").get(id);
    if (!row) return null;
    const flow = this._parse(row);
    if (!flow) return null;
    try { return validateFlow(flow); } catch { return null; }
  }

  put(input, id, { preserveId = false } = {}) {
    const isUpdate = typeof id === "string" && id.length > 0 && !preserveId;
    const existing = isUpdate ? this.get(id) : null;
    if (isUpdate && !existing) return null;
    const now = new Date().toISOString();
    const { id: bodyId, ...rest } = input || {};
    const targetId = isUpdate ? id : (preserveId ? (id || bodyId) : undefined);
    const flow = validateFlow({
      ...rest,
      id: targetId,
      createdAt: existing?.createdAt || input?.createdAt || now,
      updatedAt: now
    });
    this.db.prepare(`
      INSERT INTO workflows(id, name, description, created_at, updated_at, document)
      VALUES(@id, @name, @description, @created_at, @updated_at, @document)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        description = excluded.description,
        created_at = excluded.created_at,
        updated_at = excluded.updated_at,
        document = excluded.document
    `).run({
      id: flow.id,
      name: flow.name,
      description: flow.description || "",
      created_at: flow.createdAt,
      updated_at: flow.updatedAt,
      document: JSON.stringify(flow)
    });
    return flow;
  }

  delete(id) {
    return this.db.prepare("DELETE FROM workflows WHERE id = ?").run(id).changes > 0;
  }
}

module.exports = { FlowStore };
