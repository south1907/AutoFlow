"use strict";

const fs = require("node:fs");
const path = require("node:path");
const Database = require("better-sqlite3");

const SCHEMA_VERSION = 5;

function defaultDataDir() {
  return process.env.AUTOFLOW_DATA_DIR
    || process.env.FOXLOGIN_DATA_DIR
    || path.resolve(__dirname, "../../data");
}

function dbPath(dataDir = defaultDataDir()) {
  return path.join(dataDir, "autoflow.sqlite");
}

function ensureColumn(db, table, column, ddl) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (cols.some((c) => c.name === column)) return;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
}

function getMeta(db, key) {
  const row = db.prepare("SELECT value FROM meta WHERE key = ?").get(key);
  return row ? row.value : null;
}

function setMeta(db, key, value) {
  db.prepare(`
    INSERT INTO meta(key, value) VALUES(?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, String(value));
}

function migrateSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS profiles (
      name TEXT PRIMARY KEY,
      engine TEXT NOT NULL DEFAULT 'chrome',
      os_type TEXT NOT NULL DEFAULT 'windows',
      proxy TEXT NOT NULL DEFAULT '',
      timezone TEXT,
      locale TEXT,
      headless INTEGER NOT NULL DEFAULT 0,
      turnstile INTEGER NOT NULL DEFAULT 0,
      restore_tabs INTEGER NOT NULL DEFAULT 1,
      executable_path TEXT NOT NULL DEFAULT '',
      args_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT,
      updated_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_profiles_created ON profiles(created_at);

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workflows (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT,
      updated_at TEXT,
      document TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_workflows_updated ON workflows(updated_at);

    CREATE TABLE IF NOT EXISTS proxies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      value TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      last_check TEXT,
      created_at TEXT,
      updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS storage_tables (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      rows_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT,
      updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS runs (
      id TEXT PRIMARY KEY,
      flow_id TEXT,
      flow_name TEXT,
      profile TEXT,
      batch_id TEXT,
      schedule_id TEXT,
      status TEXT,
      started_at TEXT,
      finished_at TEXT,
      error TEXT,
      total_steps INTEGER,
      entry_count INTEGER,
      document TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_runs_started ON runs(started_at DESC);

    CREATE TABLE IF NOT EXISTS schedules (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      flow_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      cron TEXT NOT NULL DEFAULT '',
      interval_minutes INTEGER,
      enabled INTEGER NOT NULL DEFAULT 1,
      catch_up INTEGER NOT NULL DEFAULT 1,
      close_profile_after INTEGER NOT NULL DEFAULT 1,
      retry_count INTEGER NOT NULL DEFAULT 0,
      retry_backoff_seconds INTEGER NOT NULL DEFAULT 30,
      last_run_at TEXT,
      last_finished_at TEXT,
      last_status TEXT,
      last_error TEXT,
      last_run_id TEXT,
      retry_attempt INTEGER NOT NULL DEFAULT 0,
      retry_at TEXT,
      profiles_json TEXT NOT NULL DEFAULT '[]',
      run_history_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT,
      updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS extensions (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      path TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT,
      updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS extension_assignments (
      profile TEXT PRIMARY KEY,
      extension_ids_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS developer_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS crawlers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      config_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT,
      updated_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_crawlers_updated ON crawlers(updated_at DESC);

    CREATE TABLE IF NOT EXISTS crawler_runs (
      id TEXT PRIMARY KEY,
      crawler_id TEXT NOT NULL,
      crawler_name TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'running',
      started_at TEXT,
      finished_at TEXT,
      pages_crawled INTEGER NOT NULL DEFAULT 0,
      items_count INTEGER NOT NULL DEFAULT 0,
      new_items_count INTEGER NOT NULL DEFAULT 0,
      duplicate_count INTEGER NOT NULL DEFAULT 0,
      schedule_id TEXT,
      error TEXT,
      items_json TEXT NOT NULL DEFAULT '[]',
      logs_json TEXT NOT NULL DEFAULT '[]'
    );
    CREATE INDEX IF NOT EXISTS idx_crawler_runs_started ON crawler_runs(started_at DESC);

    CREATE TABLE IF NOT EXISTS crawler_seen (
      crawler_id TEXT NOT NULL,
      dedupe_hash TEXT NOT NULL,
      item_key TEXT,
      first_seen_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      last_hash TEXT,
      PRIMARY KEY (crawler_id, dedupe_hash)
    );
    CREATE INDEX IF NOT EXISTS idx_crawler_seen_crawler ON crawler_seen(crawler_id);

    CREATE TABLE IF NOT EXISTS webhooks (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      secret TEXT NOT NULL,
      target_type TEXT NOT NULL DEFAULT 'flow',
      target_id TEXT NOT NULL,
      profiles_json TEXT NOT NULL DEFAULT '["default"]',
      enabled INTEGER NOT NULL DEFAULT 1,
      wait_for_result INTEGER NOT NULL DEFAULT 0,
      close_profile_after INTEGER NOT NULL DEFAULT 0,
      trigger_count INTEGER NOT NULL DEFAULT 0,
      last_triggered_at TEXT,
      last_status TEXT,
      last_run_id TEXT,
      last_error TEXT,
      created_at TEXT,
      updated_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_webhooks_slug ON webhooks(slug);

    CREATE TABLE IF NOT EXISTS webhook_logs (
      id TEXT PRIMARY KEY,
      webhook_id TEXT NOT NULL,
      slug TEXT NOT NULL,
      status TEXT NOT NULL,
      run_id TEXT,
      remote_ip TEXT,
      payload_preview TEXT,
      error TEXT,
      created_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_webhook_logs_hook ON webhook_logs(webhook_id, created_at DESC);
  `);

  ensureColumn(db, "schedules", "close_profile_after", "INTEGER NOT NULL DEFAULT 1");
  ensureColumn(db, "schedules", "target_type", "TEXT NOT NULL DEFAULT 'flow'");
  ensureColumn(db, "schedules", "crawler_id", "TEXT");
  ensureColumn(db, "profiles", "restore_tabs", "INTEGER NOT NULL DEFAULT 1");
  ensureColumn(db, "profiles", "tags_json", "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, "profiles", "human_mode", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "profiles", "auto_rotate_proxy", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "proxies", "status", "TEXT NOT NULL DEFAULT 'unknown'");
  ensureColumn(db, "proxies", "fail_count", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "proxies", "disabled_until", "TEXT");
  ensureColumn(db, "proxies", "last_latency_ms", "INTEGER");
  ensureColumn(db, "crawler_runs", "new_items_count", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "crawler_runs", "duplicate_count", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "crawler_runs", "schedule_id", "TEXT");

  const row = db.prepare("SELECT value FROM meta WHERE key = ?").get("schema_version");
  if (!row) {
    setMeta(db, "schema_version", SCHEMA_VERSION);
  } else if (Number(row.value) < SCHEMA_VERSION) {
    setMeta(db, "schema_version", SCHEMA_VERSION);
  }
}

function openDatabase(dataDir = defaultDataDir()) {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = dbPath(dataDir);
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrateSchema(db);
  db.dataDir = dataDir;
  db.dbFile = file;
  return db;
}

module.exports = {
  SCHEMA_VERSION,
  defaultDataDir,
  dbPath,
  openDatabase,
  getMeta,
  setMeta,
  migrateSchema
};
