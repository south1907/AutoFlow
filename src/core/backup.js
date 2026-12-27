"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Database = require("better-sqlite3");
const { createZipBuffer, extractZipBuffer } = require("./zip-codec");
const { KEY_FILENAME } = require("./crypto-vault");
const { SCHEMA_VERSION } = require("./db");

const BACKUP_FORMAT = "autoflow-backup";
const BACKUP_VERSION = 1;
const PROFILE_META_FILES = ["fingerprint.json", "cookies.json", "tabs.json", "geo.json"];
const MAX_FILES_BACKUP_BYTES = 50 * 1024 * 1024; // 50MB safety cap for data/files

const RESTORE_TABLES = [
  "meta",
  "profiles",
  "settings",
  "workflows",
  "proxies",
  "storage_tables",
  "runs",
  "schedules",
  "extensions",
  "extension_assignments",
  "developer_meta",
  "crawlers",
  "crawler_runs",
  "crawler_seen",
  "webhooks",
  "webhook_logs"
];

function collectFilesRecursive(rootDir, prefix, entries, budget) {
  if (!fs.existsSync(rootDir)) return;
  const items = fs.readdirSync(rootDir, { withFileTypes: true });
  for (const item of items) {
    if (item.name === ".DS_Store") continue;
    const abs = path.join(rootDir, item.name);
    const rel = `${prefix}/${item.name}`;
    if (item.isDirectory()) {
      collectFilesRecursive(abs, rel, entries, budget);
    } else if (item.isFile()) {
      const stat = fs.statSync(abs);
      if (budget.used + stat.size > budget.max) continue;
      budget.used += stat.size;
      entries.push({ name: rel, data: fs.readFileSync(abs), mtime: stat.mtime });
    }
  }
}

/**
 * Create a consistent .zip snapshot of the AutoFlow workspace:
 * - SQLite DB via db.backup() (WAL-safe)
 * - Profile metadata JSONs (fingerprint/cookies/tabs/geo — excludes heavy Chrome user-data cache)
 * - Optional data/files/
 * - Optional vault .autoflow.key (explicit opt-in)
 */
async function exportWorkspaceBackup({
  db,
  dataDir,
  filesRoot = null,
  appVersion = "3.0.0",
  includeFiles = true,
  includeProfileMeta = true,
  includeKey = false
} = {}) {
  if (!db) throw new Error("Thiếu kết nối SQLite database");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "autoflow-backup-"));
  const snapFile = path.join(tmpDir, "autoflow.sqlite");
  try {
    await db.backup(snapFile);
    const dbBytes = fs.readFileSync(snapFile);

    const entries = [];
    const includedProfiles = [];
    let filesCount = 0;

    entries.push({ name: "autoflow.sqlite", data: dbBytes });

    if (includeProfileMeta && dataDir) {
      const profilesRoot = path.join(dataDir, "profiles");
      if (fs.existsSync(profilesRoot)) {
        for (const dirEntry of fs.readdirSync(profilesRoot, { withFileTypes: true })) {
          if (!dirEntry.isDirectory()) continue;
          const pName = dirEntry.name;
          let addedAny = false;
          for (const fname of PROFILE_META_FILES) {
            const fpath = path.join(profilesRoot, pName, fname);
            if (fs.existsSync(fpath) && fs.statSync(fpath).isFile()) {
              entries.push({
                name: `profiles/${pName}/${fname}`,
                data: fs.readFileSync(fpath),
                mtime: fs.statSync(fpath).mtime
              });
              addedAny = true;
            }
          }
          if (addedAny) includedProfiles.push(pName);
        }
      }
    }

    if (includeFiles) {
      const fRoot = filesRoot || (dataDir ? path.join(dataDir, "files") : null);
      if (fRoot && fs.existsSync(fRoot)) {
        const before = entries.length;
        collectFilesRecursive(fRoot, "files", entries, { used: 0, max: MAX_FILES_BACKUP_BYTES });
        filesCount = entries.length - before;
      }
    }

    let keyIncluded = false;
    if (includeKey && dataDir) {
      const keyPath = path.join(dataDir, KEY_FILENAME);
      if (fs.existsSync(keyPath)) {
        entries.push({ name: KEY_FILENAME, data: fs.readFileSync(keyPath) });
        keyIncluded = true;
      }
    }

    const manifest = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      schemaVersion: SCHEMA_VERSION,
      appVersion,
      createdAt: new Date().toISOString(),
      contents: {
        database: "autoflow.sqlite",
        profilesMetaCount: includedProfiles.length,
        profiles: includedProfiles,
        filesCount,
        keyIncluded
      }
    };
    entries.unshift({ name: "manifest.json", data: JSON.stringify(manifest, null, 2) });

    const buffer = createZipBuffer(entries);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    return {
      filename: `autoflow-backup-${stamp}.zip`,
      buffer,
      manifest
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function copyTablesFromAttachedDb(liveDb, sourceDbPath) {
  const escaped = sourceDbPath.replace(/'/g, "''");
  liveDb.exec(`ATTACH DATABASE '${escaped}' AS restore_src`);
  const restoredCounts = {};
  try {
    const srcTables = new Set(
      liveDb.prepare("SELECT name FROM restore_src.sqlite_master WHERE type = 'table'").all().map((r) => r.name)
    );
    const dstTables = new Set(
      liveDb.prepare("SELECT name FROM main.sqlite_master WHERE type = 'table'").all().map((r) => r.name)
    );

    const tx = liveDb.transaction(() => {
      liveDb.pragma("foreign_keys = OFF");
      for (const table of RESTORE_TABLES) {
        if (!dstTables.has(table)) continue;
        liveDb.exec(`DELETE FROM main."${table}"`);
        if (!srcTables.has(table)) {
          restoredCounts[table] = 0;
          continue;
        }
        const srcCols = liveDb.prepare(`PRAGMA restore_src.table_info("${table}")`).all().map((c) => c.name);
        const dstCols = new Set(liveDb.prepare(`PRAGMA main.table_info("${table}")`).all().map((c) => c.name));
        const commonCols = srcCols.filter((c) => dstCols.has(c));
        if (!commonCols.length) {
          restoredCounts[table] = 0;
          continue;
        }
        const colSql = commonCols.map((c) => `"${c}"`).join(", ");
        const res = liveDb.prepare(`INSERT INTO main."${table}" (${colSql}) SELECT ${colSql} FROM restore_src."${table}"`).run();
        restoredCounts[table] = res.changes;
      }
      liveDb.pragma("foreign_keys = ON");
    });
    tx();
  } finally {
    try { liveDb.exec("DETACH DATABASE restore_src"); } catch {}
  }
  return restoredCounts;
}

/**
 * Restore a .zip backup directly into the running AutoFlow instance without requiring a restart.
 * Creates an automatic pre-restore safety snapshot before modifying any state.
 */
async function restoreWorkspaceBackup({
  buffer,
  db,
  dataDir,
  filesRoot = null,
  client = null,
  developerMeta = null,
  restoreFiles = true,
  restoreProfileMeta = true
} = {}) {
  if (!db) throw new Error("Thiếu kết nối SQLite database");
  if (!buffer || !buffer.length) throw new Error("File backup trống");

  const entries = extractZipBuffer(buffer);
  const byName = new Map(entries.map((e) => [e.name, e.data]));

  const manifestRaw = byName.get("manifest.json");
  if (!manifestRaw) throw new Error("Backup không hợp lệ: thiếu manifest.json");
  let manifest;
  try {
    manifest = JSON.parse(manifestRaw.toString("utf8"));
  } catch {
    throw new Error("Backup không hợp lệ: manifest.json bị lỗi JSON");
  }
  if (manifest.format !== BACKUP_FORMAT) {
    throw new Error(`Định dạng backup không được hỗ trợ: ${manifest.format}`);
  }
  if (Number(manifest.version) > BACKUP_VERSION) {
    throw new Error(`Phiên bản backup quá mới (v${manifest.version})`);
  }

  const dbBuf = byName.get("autoflow.sqlite");
  if (!dbBuf || dbBuf.length < 100) {
    throw new Error("Backup không hợp lệ: thiếu hoặc hỏng file autoflow.sqlite");
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "autoflow-restore-"));
  const extractedDbPath = path.join(tmpDir, "autoflow.sqlite");
  try {
    fs.writeFileSync(extractedDbPath, dbBuf);

    // Verify SQLite integrity before touching live database
    const probe = new Database(extractedDbPath, { readonly: true });
    try {
      const check = probe.pragma("integrity_check", { simple: true });
      if (String(check).toLowerCase() !== "ok") {
        throw new Error(`SQLite integrity_check thất bại: ${check}`);
      }
    } finally {
      probe.close();
    }

    // Create automatic pre-restore safety backup
    let safetyBackupPath = null;
    if (dataDir) {
      const backupsDir = path.join(dataDir, "backups");
      fs.mkdirSync(backupsDir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      safetyBackupPath = path.join(backupsDir, `pre-restore-${stamp}.sqlite`);
      await db.backup(safetyBackupPath);
    }

    // Stop any running browser sessions cleanly
    if (client && typeof client.stopAll === "function") {
      await client.stopAll().catch(() => {});
    }

    // Live SQLite restore in single transaction via ATTACH DATABASE
    const restoredTables = copyTablesFromAttachedDb(db, extractedDbPath);

    // Restore profile metadata JSONs
    let restoredMetaFiles = 0;
    if (restoreProfileMeta && dataDir) {
      const profilesRoot = path.resolve(dataDir, "profiles");
      for (const [entryName, data] of byName.entries()) {
        if (!entryName.startsWith("profiles/")) continue;
        const parts = entryName.split("/");
        if (parts.length !== 3 || !PROFILE_META_FILES.includes(parts[2])) continue;
        const target = path.resolve(profilesRoot, parts[1], parts[2]);
        if (!target.startsWith(`${profilesRoot}${path.sep}`)) continue;
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, data);
        restoredMetaFiles += 1;
      }
    }

    // Restore data/files/**
    let restoredUserFiles = 0;
    if (restoreFiles && (filesRoot || dataDir)) {
      const targetRoot = path.resolve(filesRoot || path.join(dataDir, "files"));
      fs.mkdirSync(targetRoot, { recursive: true });
      for (const [entryName, data] of byName.entries()) {
        if (!entryName.startsWith("files/")) continue;
        const rel = entryName.slice("files/".length);
        if (!rel) continue;
        const target = path.resolve(targetRoot, rel);
        if (!target.startsWith(`${targetRoot}${path.sep}`)) continue;
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, data);
        restoredUserFiles += 1;
      }
    }

    // Reload in-memory metadata cache
    if (developerMeta && typeof developerMeta.reload === "function") {
      developerMeta.reload();
    }

    return {
      ok: true,
      manifest,
      safetyBackupPath,
      restoredTables,
      restoredMetaFiles,
      restoredUserFiles
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

module.exports = {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  exportWorkspaceBackup,
  restoreWorkspaceBackup
};
