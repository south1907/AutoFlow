"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const ENC_PREFIX = "enc:v1:";
const KEY_FILENAME = ".autoflow.key";
const SCRYPT_SALT = Buffer.from("autoflow-credential-vault-v1", "utf8");
const SENSITIVE_SETTINGS_KEYS = new Set(["telegramBotToken", "discordWebhookUrl", "webhookUrl"]);

function deriveKey(raw) {
  if (Buffer.isBuffer(raw) && raw.length === 32) return Buffer.from(raw);
  const str = String(raw || "").trim();
  if (!str) return null;
  if (/^[0-9a-fA-F]{64}$/.test(str)) {
    return Buffer.from(str, "hex");
  }
  return crypto.scryptSync(str, SCRYPT_SALT, 32);
}

class CryptoVault {
  /**
   * AES-256-GCM credential vault for sensitive values persisted in SQLite.
   * Backward-compatible: plaintext values read cleanly and are encrypted on write
   * or in batch via encryptExistingDatabase().
   */
  constructor({ dataDir = null, key = null } = {}) {
    this.dataDir = dataDir || null;
    this.keyFile = dataDir ? path.join(dataDir, KEY_FILENAME) : null;
    this.source = "ephemeral";
    this._key = null;

    if (key) {
      this._key = deriveKey(key);
      this.source = "custom";
    } else if (process.env.AUTOFLOW_ENCRYPTION_KEY) {
      this._key = deriveKey(process.env.AUTOFLOW_ENCRYPTION_KEY);
      this.source = "env";
    } else if (this.keyFile) {
      this._key = this._loadOrCreateKeyFile(this.keyFile);
      this.source = "keyfile";
    } else {
      this._key = crypto.randomBytes(32);
      this.source = "ephemeral";
    }
  }

  _loadOrCreateKeyFile(file) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (fs.existsSync(file)) {
      const hex = fs.readFileSync(file, "utf8").trim();
      const parsed = deriveKey(hex);
      if (parsed && parsed.length === 32) return parsed;
    }
    const fresh = crypto.randomBytes(32);
    fs.writeFileSync(file, fresh.toString("hex") + "\n", { mode: 0o600 });
    try { fs.chmodSync(file, 0o600); } catch {}
    return fresh;
  }

  isEncrypted(value) {
    return typeof value === "string" && value.startsWith(ENC_PREFIX);
  }

  encrypt(plaintext) {
    if (plaintext === null || plaintext === undefined) return "";
    const str = String(plaintext);
    if (!str) return "";
    if (this.isEncrypted(str)) return str;
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", this._key, iv);
    const ct = Buffer.concat([cipher.update(str, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${ENC_PREFIX}${iv.toString("base64")}:${tag.toString("base64")}:${ct.toString("base64")}`;
  }

  decrypt(value, { fallbackOnError = true } = {}) {
    if (value === null || value === undefined) return "";
    const str = String(value);
    if (!this.isEncrypted(str)) return str;
    const body = str.slice(ENC_PREFIX.length);
    const parts = body.split(":");
    if (parts.length !== 3) {
      if (fallbackOnError) return str;
      throw new Error("Dữ liệu mã hoá không đúng định dạng");
    }
    try {
      const iv = Buffer.from(parts[0], "base64");
      const tag = Buffer.from(parts[1], "base64");
      const ct = Buffer.from(parts[2], "base64");
      const decipher = crypto.createDecipheriv("aes-256-gcm", this._key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
    } catch (err) {
      if (fallbackOnError) return "";
      throw new Error(`Không giải mã được dữ liệu Vault: ${err.message}`);
    }
  }

  encryptDeveloperMetaDoc(doc) {
    if (!doc || typeof doc !== "object") return doc;
    const clone = JSON.parse(JSON.stringify(doc));
    if (clone.profiles && typeof clone.profiles === "object") {
      for (const meta of Object.values(clone.profiles)) {
        if (!meta || typeof meta !== "object") continue;
        if (meta.socialCommon && typeof meta.socialCommon.password === "string" && meta.socialCommon.password) {
          meta.socialCommon.password = this.encrypt(meta.socialCommon.password);
        }
        if (meta.socialAccounts && typeof meta.socialAccounts === "object") {
          for (const acc of Object.values(meta.socialAccounts)) {
            if (acc && typeof acc.password === "string" && acc.password) {
              acc.password = this.encrypt(acc.password);
            }
          }
        }
      }
    }
    return clone;
  }

  decryptDeveloperMetaDoc(doc) {
    if (!doc || typeof doc !== "object") return doc;
    if (doc.profiles && typeof doc.profiles === "object") {
      for (const meta of Object.values(doc.profiles)) {
        if (!meta || typeof meta !== "object") continue;
        if (meta.socialCommon && typeof meta.socialCommon.password === "string" && this.isEncrypted(meta.socialCommon.password)) {
          meta.socialCommon.password = this.decrypt(meta.socialCommon.password);
        }
        if (meta.socialAccounts && typeof meta.socialAccounts === "object") {
          for (const acc of Object.values(meta.socialAccounts)) {
            if (acc && typeof acc.password === "string" && this.isEncrypted(acc.password)) {
              acc.password = this.decrypt(acc.password);
            }
          }
        }
      }
    }
    return doc;
  }

  inspectDatabase(db) {
    const counts = {
      profilesProxy: { encrypted: 0, plaintext: 0 },
      proxies: { encrypted: 0, plaintext: 0 },
      settings: { encrypted: 0, plaintext: 0 },
      socialPasswords: { encrypted: 0, plaintext: 0 },
      webhooks: { encrypted: 0, plaintext: 0 }
    };

    const tally = (bucket, val) => {
      if (!val) return;
      if (this.isEncrypted(val)) bucket.encrypted += 1;
      else bucket.plaintext += 1;
    };

    for (const row of db.prepare("SELECT proxy FROM profiles").all()) {
      tally(counts.profilesProxy, row.proxy);
    }
    for (const row of db.prepare("SELECT value FROM proxies").all()) {
      tally(counts.proxies, row.value);
    }
    for (const row of db.prepare("SELECT key, value FROM settings").all()) {
      if (SENSITIVE_SETTINGS_KEYS.has(row.key)) tally(counts.settings, row.value);
    }
    try {
      for (const row of db.prepare("SELECT secret FROM webhooks").all()) {
        tally(counts.webhooks, row.secret);
      }
    } catch {}
    const metaRow = db.prepare("SELECT value FROM developer_meta WHERE key = ?").get("document");
    if (metaRow?.value) {
      try {
        const doc = JSON.parse(metaRow.value);
        for (const meta of Object.values(doc.profiles || {})) {
          if (meta?.socialCommon?.password) tally(counts.socialPasswords, meta.socialCommon.password);
          for (const acc of Object.values(meta?.socialAccounts || {})) {
            if (acc?.password) tally(counts.socialPasswords, acc.password);
          }
        }
      } catch {}
    }

    const totalEncrypted = Object.values(counts).reduce((sum, b) => sum + b.encrypted, 0);
    const totalPlaintext = Object.values(counts).reduce((sum, b) => sum + b.plaintext, 0);
    return {
      active: true,
      algorithm: "aes-256-gcm",
      source: this.source,
      hasKeyFile: Boolean(this.keyFile && fs.existsSync(this.keyFile)),
      totalEncrypted,
      totalPlaintext,
      counts
    };
  }

  encryptExistingDatabase(db) {
    let migrated = 0;
    const tx = db.transaction(() => {
      const updProfile = db.prepare("UPDATE profiles SET proxy = ? WHERE name = ?");
      for (const row of db.prepare("SELECT name, proxy FROM profiles").all()) {
        if (row.proxy && !this.isEncrypted(row.proxy)) {
          updProfile.run(this.encrypt(row.proxy), row.name);
          migrated += 1;
        }
      }

      const updProxy = db.prepare("UPDATE proxies SET value = ? WHERE id = ?");
      for (const row of db.prepare("SELECT id, value FROM proxies").all()) {
        if (row.value && !this.isEncrypted(row.value)) {
          updProxy.run(this.encrypt(row.value), row.id);
          migrated += 1;
        }
      }

      const updSetting = db.prepare("UPDATE settings SET value = ? WHERE key = ?");
      for (const row of db.prepare("SELECT key, value FROM settings").all()) {
        if (SENSITIVE_SETTINGS_KEYS.has(row.key) && row.value && !this.isEncrypted(row.value)) {
          updSetting.run(this.encrypt(row.value), row.key);
          migrated += 1;
        }
      }

      try {
        const updHook = db.prepare("UPDATE webhooks SET secret = ? WHERE id = ?");
        for (const row of db.prepare("SELECT id, secret FROM webhooks").all()) {
          if (row.secret && !this.isEncrypted(row.secret)) {
            updHook.run(this.encrypt(row.secret), row.id);
            migrated += 1;
          }
        }
      } catch {}

      const metaRow = db.prepare("SELECT value FROM developer_meta WHERE key = ?").get("document");
      if (metaRow?.value) {
        try {
          const doc = JSON.parse(metaRow.value);
          const beforeStr = metaRow.value;
          const encryptedDoc = this.encryptDeveloperMetaDoc(doc);
          const afterStr = JSON.stringify(encryptedDoc);
          if (afterStr !== beforeStr) {
            db.prepare("UPDATE developer_meta SET value = ? WHERE key = ?").run(afterStr, "document");
            migrated += 1;
          }
        } catch {}
      }
    });
    tx();
    return { ok: true, migrated, status: this.inspectDatabase(db) };
  }
}

module.exports = {
  CryptoVault,
  ENC_PREFIX,
  KEY_FILENAME,
  SENSITIVE_SETTINGS_KEYS,
  deriveKey
};
