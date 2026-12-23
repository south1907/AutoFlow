"use strict";

const { randomUUID } = require("node:crypto");
const XLSX = require("xlsx");

function normalizeField(f = {}) {
  const name = String(f.name || "").trim().slice(0, 80);
  const selector = String(f.selector || "").trim().slice(0, 1000);
  const type = ["text", "html", "href", "src", "attr"].includes(String(f.type || "text"))
    ? String(f.type || "text")
    : "text";
  const attr = String(f.attr || "").trim().slice(0, 80);
  const regex = String(f.regex || "").trim().slice(0, 300);
  return { name, selector, type, attr, regex };
}

function normalizeCrawlerConfig(raw = {}) {
  const startUrls = (Array.isArray(raw.startUrls) ? raw.startUrls : String(raw.startUrls || "").split(/\r?\n/))
    .map((u) => String(u || "").trim())
    .filter((u) => /^https?:\/\//i.test(u))
    .slice(0, 200);

  const extractor = raw.extractor || {};
  const containerSelector = String(extractor.containerSelector ?? raw.containerSelector ?? "").trim().slice(0, 1000);
  const rawFields = Array.isArray(extractor.fields) ? extractor.fields : (Array.isArray(raw.fields) ? raw.fields : []);
  const fields = rawFields.map(normalizeField).filter((f) => f.name && f.selector).slice(0, 50);

  const pag = raw.pagination || {};
  const pagMode = ["none", "click", "url_param", "scroll"].includes(String(pag.mode || "none"))
    ? String(pag.mode || "none")
    : "none";
  const pagination = {
    mode: pagMode,
    selector: String(pag.selector || "").trim().slice(0, 1000),
    paramName: String(pag.paramName || "page").trim().slice(0, 60) || "page",
    startPage: Math.max(1, Number(pag.startPage) || 1),
    maxPages: Math.max(1, Math.min(200, Number(pag.maxPages) || 1)),
    delayMs: Math.max(0, Math.min(60_000, Number(pag.delayMs) || 1200))
  };

  const fl = raw.followLinks || {};
  const detailFields = (Array.isArray(fl.fields) ? fl.fields : []).map(normalizeField).filter((f) => f.name && f.selector).slice(0, 50);
  const followLinks = {
    enabled: fl.enabled === true,
    selector: String(fl.selector || "").trim().slice(0, 1000),
    maxLinksPerPage: Math.max(1, Math.min(100, Number(fl.maxLinksPerPage) || 10)),
    fields: detailFields
  };

  const poolRaw = raw.pool || {};
  const profiles = (Array.isArray(poolRaw.profiles) ? poolRaw.profiles : (raw.profile ? [raw.profile] : ["default"]))
    .map((p) => String(p || "").trim())
    .filter(Boolean);
  const pool = {
    profiles: profiles.length ? [...new Set(profiles)] : ["default"],
    concurrency: Math.max(1, Math.min(10, Number(poolRaw.concurrency) || 1))
  };

  const rateRaw = raw.rateLimit || {};
  const rateLimit = {
    delayMs: Math.max(0, Math.min(60_000, Number(rateRaw.delayMs) || 800))
  };

  return {
    startUrls,
    storageTable: String(raw.storageTable || "").trim().slice(0, 80),
    closeProfileAfter: raw.closeProfileAfter === true,
    extractor: { containerSelector, fields },
    pagination,
    followLinks,
    pool,
    rateLimit
  };
}

class CrawlerStore {
  constructor(db) {
    this.db = db;
  }

  _rowToCrawler(row) {
    if (!row) return null;
    let config = {};
    try { config = JSON.parse(row.config_json || "{}"); } catch {}
    return {
      id: row.id,
      name: row.name,
      description: row.description || "",
      config: normalizeCrawlerConfig(config),
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  list() {
    const rows = this.db.prepare("SELECT * FROM crawlers ORDER BY updated_at DESC").all();
    return rows.map((r) => this._rowToCrawler(r));
  }

  get(id) {
    const row = this.db.prepare("SELECT * FROM crawlers WHERE id = ?").get(id);
    return this._rowToCrawler(row);
  }

  save(input = {}) {
    const name = String(input.name || "").trim().slice(0, 120);
    if (!name) throw new Error("Tên crawler không được để trống");
    const id = input.id && this.get(input.id) ? input.id : (input.id || randomUUID());
    const existing = this.get(id);
    const config = normalizeCrawlerConfig(input.config || input);
    if (!config.startUrls.length) throw new Error("Nhập ít nhất một URL bắt đầu (http:// hoặc https://)");
    if (!config.extractor.fields.length && !(config.followLinks.enabled && config.followLinks.fields.length)) {
      throw new Error("Thêm ít nhất một trường dữ liệu cần trích xuất");
    }
    const now = new Date().toISOString();
    const description = String(input.description || "").trim().slice(0, 500);
    this.db.prepare(`
      INSERT INTO crawlers(id, name, description, config_json, created_at, updated_at)
      VALUES(@id, @name, @description, @config_json, @created_at, @updated_at)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        description = excluded.description,
        config_json = excluded.config_json,
        updated_at = excluded.updated_at
    `).run({
      id,
      name,
      description,
      config_json: JSON.stringify(config),
      created_at: existing?.createdAt || now,
      updated_at: now
    });
    return this.get(id);
  }

  delete(id) {
    const res = this.db.prepare("DELETE FROM crawlers WHERE id = ?").run(id);
    return res.changes > 0;
  }

  upsertRun(run) {
    this.db.prepare(`
      INSERT INTO crawler_runs(id, crawler_id, crawler_name, status, started_at, finished_at, pages_crawled, items_count, error, items_json, logs_json)
      VALUES(@id, @crawlerId, @crawlerName, @status, @startedAt, @finishedAt, @pagesCrawled, @itemsCount, @error, @itemsJson, @logsJson)
      ON CONFLICT(id) DO UPDATE SET
        status = excluded.status,
        finished_at = excluded.finished_at,
        pages_crawled = excluded.pages_crawled,
        items_count = excluded.items_count,
        error = excluded.error,
        items_json = excluded.items_json,
        logs_json = excluded.logs_json
    `).run({
      id: run.id,
      crawlerId: run.crawlerId,
      crawlerName: run.crawlerName,
      status: run.status,
      startedAt: run.startedAt,
      finishedAt: run.finishedAt || null,
      pagesCrawled: run.pagesCrawled || 0,
      itemsCount: run.items.length,
      error: run.error || null,
      itemsJson: JSON.stringify(run.items),
      logsJson: JSON.stringify(run.logs.slice(-200))
    });
  }

  listRuns(limit = 50) {
    const rows = this.db.prepare("SELECT id, crawler_id, crawler_name, status, started_at, finished_at, pages_crawled, items_count, error FROM crawler_runs ORDER BY started_at DESC LIMIT ?").all(limit);
    return rows.map((r) => ({
      id: r.id,
      crawlerId: r.crawler_id,
      crawlerName: r.crawler_name,
      status: r.status,
      startedAt: r.started_at,
      finishedAt: r.finished_at,
      pagesCrawled: r.pages_crawled,
      itemsCount: r.items_count,
      error: r.error
    }));
  }

  getRun(id) {
    const r = this.db.prepare("SELECT * FROM crawler_runs WHERE id = ?").get(id);
    if (!r) return null;
    let items = [];
    let logs = [];
    try { items = JSON.parse(r.items_json || "[]"); } catch {}
    try { logs = JSON.parse(r.logs_json || "[]"); } catch {}
    return {
      id: r.id,
      crawlerId: r.crawler_id,
      crawlerName: r.crawler_name,
      status: r.status,
      startedAt: r.started_at,
      finishedAt: r.finished_at,
      pagesCrawled: r.pages_crawled,
      itemsCount: r.items_count,
      error: r.error,
      items,
      logs
    };
  }
}

function buildExtractExpression(containerSelector, fields) {
  const cfg = JSON.stringify({ containerSelector: containerSelector || "", fields });
  return `(() => {
    const cfg = ${cfg};
    const qAll = (root, sel) => {
      if (!sel) return [];
      if (sel.startsWith("//") || sel.startsWith("(") || sel.startsWith("xpath=")) {
        const xp = sel.replace(/^xpath=/i, "");
        const res = document.evaluate(xp, root, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
        const arr = [];
        for (let i = 0; i < res.snapshotLength; i++) arr.push(res.snapshotItem(i));
        return arr;
      }
      try { return [...root.querySelectorAll(sel)]; } catch { return []; }
    };
    const qOne = (root, sel) => qAll(root, sel)[0] || null;
    const readField = (el, f) => {
      if (!el) return "";
      let val = "";
      if (f.type === "html") val = el.innerHTML || "";
      else if (f.type === "href") val = el.href || el.getAttribute("href") || "";
      else if (f.type === "src") val = el.src || el.getAttribute("src") || "";
      else if (f.type === "attr") val = el.getAttribute(f.attr || "") || "";
      else val = (el.innerText || el.textContent || "").trim();
      if (f.regex && val) {
        try {
          const m = val.match(new RegExp(f.regex));
          val = m ? (m[1] !== undefined ? m[1] : m[0]) : "";
        } catch {}
      }
      return val;
    };
    if (cfg.containerSelector) {
      const containers = qAll(document, cfg.containerSelector);
      return containers.map((box) => {
        const row = { _url: location.href };
        for (const f of cfg.fields) row[f.name] = readField(qOne(box, f.selector), f);
        return row;
      });
    }
    const row = { _url: location.href };
    for (const f of cfg.fields) row[f.name] = readField(qOne(document, f.selector), f);
    return [row];
  })()`;
}

function buildLinksExpression(selector, maxLinks) {
  const cfg = JSON.stringify({ selector, maxLinks });
  return `(() => {
    const cfg = ${cfg};
    const sel = cfg.selector;
    let els = [];
    if (sel.startsWith("//") || sel.startsWith("(") || sel.startsWith("xpath=")) {
      const xp = sel.replace(/^xpath=/i, "");
      const res = document.evaluate(xp, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      for (let i = 0; i < res.snapshotLength; i++) els.push(res.snapshotItem(i));
    } else {
      try { els = [...document.querySelectorAll(sel)]; } catch {}
    }
    const seen = new Set();
    const out = [];
    for (const el of els) {
      const raw = el.href || el.getAttribute("href") || "";
      if (!raw) continue;
      let abs = "";
      try { abs = new URL(raw, location.href).toString(); } catch { continue; }
      if (!/^https?:\\/\\//i.test(abs) || seen.has(abs)) continue;
      seen.add(abs);
      out.push(abs);
      if (out.length >= cfg.maxLinks) break;
    }
    return out;
  })()`;
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error("Đã dừng crawler"));
    const t = setTimeout(() => {
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(t);
      reject(new Error("Đã dừng crawler"));
    }
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
  });
}

function exportCrawlerItems(items = [], format = "csv") {
  const fmt = String(format || "csv").toLowerCase();
  if (fmt === "json") {
    return {
      contentType: "application/json; charset=utf-8",
      ext: "json",
      buffer: Buffer.from(JSON.stringify(items, null, 2), "utf8")
    };
  }
  const sheet = XLSX.utils.json_to_sheet(items.length ? items : [{}]);
  if (fmt === "xlsx") {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, "CrawlData");
    return {
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ext: "xlsx",
      buffer: XLSX.write(wb, { type: "buffer", bookType: "xlsx" })
    };
  }
  const csv = XLSX.utils.sheet_to_csv(sheet);
  return {
    contentType: "text/csv; charset=utf-8",
    ext: "csv",
    buffer: Buffer.from("\uFEFF" + csv, "utf8")
  };
}

class CrawlerEngine {
  constructor({ client, crawlerStore, storageStore = null, onRunFinished = null }) {
    this.client = client;
    this.store = crawlerStore;
    this.storageStore = storageStore;
    this.onRunFinished = onRunFinished;
    this.activeRuns = new Map(); // runId -> { run, controller }
  }

  start(crawlerId) {
    const crawler = this.store.get(crawlerId);
    if (!crawler) throw Object.assign(new Error("Không tìm thấy crawler"), { status: 404 });
    const run = {
      id: randomUUID(),
      crawlerId: crawler.id,
      crawlerName: crawler.name,
      status: "running",
      startedAt: new Date().toISOString(),
      finishedAt: null,
      pagesCrawled: 0,
      items: [],
      logs: []
    };
    const controller = new AbortController();
    this.activeRuns.set(run.id, { run, controller });
    this.store.upsertRun(run);
    this._execute(run, crawler.config, controller.signal).finally(() => {
      this.activeRuns.delete(run.id);
    });
    return {
      id: run.id,
      crawlerId: run.crawlerId,
      crawlerName: run.crawlerName,
      status: run.status,
      startedAt: run.startedAt
    };
  }

  stop(runId) {
    const active = this.activeRuns.get(runId);
    if (!active) return false;
    active.controller.abort();
    return true;
  }

  async _ensureProfile(profile, signal) {
    const st = await this.client.status(profile, signal);
    if (!st.is_running) {
      const res = await this.client.launch(profile, signal);
      if (!res.success) throw new Error(res.message || `Không mở được profile ${profile}`);
    }
  }

  async _execute(run, cfg, signal) {
    const log = (msg) => {
      run.logs.push(`[${new Date().toISOString()}] ${msg}`);
      if (run.logs.length > 300) run.logs.shift();
      this.store.upsertRun(run);
    };
    const profiles = cfg.pool.profiles;
    const openedProfiles = new Set();
    let pIdx = 0;
    const pickProfile = () => profiles[(pIdx++) % profiles.length];

    try {
      for (const startUrl of cfg.startUrls) {
        if (signal.aborted) throw new Error("Đã dừng crawler");
        const profile = pickProfile();
        await this._ensureProfile(profile, signal);
        openedProfiles.add(profile);

        const maxPages = cfg.pagination.mode === "none" ? 1 : cfg.pagination.maxPages;
        for (let pageNum = 0; pageNum < maxPages; pageNum++) {
          if (signal.aborted) throw new Error("Đã dừng crawler");
          let targetUrl = startUrl;
          if (cfg.pagination.mode === "url_param") {
            const u = new URL(startUrl);
            u.searchParams.set(cfg.pagination.paramName || "page", String(cfg.pagination.startPage + pageNum));
            targetUrl = u.toString();
          }
          if (pageNum === 0 || cfg.pagination.mode === "url_param") {
            log(`[${profile}] Mở ${targetUrl}`);
            await this.client.page(profile, "POST", "/navigate", { url: targetUrl, wait_until: "domcontentloaded", timeout: 30_000 }, signal);
            if (cfg.rateLimit.delayMs > 0) await sleep(cfg.rateLimit.delayMs, signal);
          }

          if (cfg.pagination.mode === "scroll" && pageNum > 0) {
            await this.client.page(profile, "POST", "/evaluate", { script: "window.scrollTo(0, document.body.scrollHeight)" }, signal);
            await sleep(cfg.pagination.delayMs || 1200, signal);
          }

          run.pagesCrawled += 1;

          // Extract list / current page fields
          if (cfg.extractor.fields.length) {
            const expr = buildExtractExpression(cfg.extractor.containerSelector, cfg.extractor.fields);
            const res = await this.client.page(profile, "POST", "/evaluate", { script: expr }, signal);
            const rows = Array.isArray(res?.result) ? res.result : [];
            for (const row of rows) run.items.push(row);
            log(`[${profile}] Trang ${pageNum + 1}: lấy được ${rows.length} dòng (tổng ${run.items.length})`);
          }

          // Follow detail links if enabled
          if (cfg.followLinks.enabled && cfg.followLinks.selector && cfg.followLinks.fields.length) {
            const linksRes = await this.client.page(profile, "POST", "/evaluate", {
              script: buildLinksExpression(cfg.followLinks.selector, cfg.followLinks.maxLinksPerPage)
            }, signal);
            const links = Array.isArray(linksRes?.result) ? linksRes.result : [];
            log(`[${profile}] Tìm thấy ${links.length} link chi tiết`);
            const detailExpr = buildExtractExpression("", cfg.followLinks.fields);
            for (const link of links) {
              if (signal.aborted) throw new Error("Đã dừng crawler");
              await this.client.page(profile, "POST", "/navigate", { url: link, wait_until: "domcontentloaded", timeout: 30_000 }, signal);
              if (cfg.rateLimit.delayMs > 0) await sleep(cfg.rateLimit.delayMs, signal);
              run.pagesCrawled += 1;
              const dRes = await this.client.page(profile, "POST", "/evaluate", { script: detailExpr }, signal);
              const dRows = Array.isArray(dRes?.result) ? dRes.result : [];
              for (const row of dRows) run.items.push(row);
            }
            if (cfg.pagination.mode === "click" && pageNum + 1 < maxPages) {
              await this.client.page(profile, "POST", "/navigate", { url: targetUrl, wait_until: "domcontentloaded", timeout: 30_000 }, signal);
            }
          }

          // Click Next button pagination
          if (cfg.pagination.mode === "click" && pageNum + 1 < maxPages) {
            if (!cfg.pagination.selector) break;
            const exists = await this.client.page(profile, "POST", "/exists", { selector: cfg.pagination.selector, timeout: 3000 }, signal).catch(() => ({ exists: false }));
            if (!exists?.exists) {
              log(`[${profile}] Không còn nút Next (${cfg.pagination.selector}) — dừng phân trang`);
              break;
            }
            await this.client.page(profile, "POST", "/click", { selector: cfg.pagination.selector, timeout: 8000 }, signal);
            await sleep(cfg.pagination.delayMs || 1500, signal);
          }
        }
      }

      if (cfg.storageTable && this.storageStore && run.items.length) {
        this.storageStore.appendValue(cfg.storageTable, "value", run.items);
        log(`Đã lưu ${run.items.length} dòng vào bảng Storage "${cfg.storageTable}"`);
      }

      run.status = "success";
    } catch (err) {
      run.status = signal.aborted ? "cancelled" : "error";
      run.error = err.message;
      log(`Kết thúc (${run.status}): ${err.message}`);
    } finally {
      if (cfg.closeProfileAfter) {
        for (const p of openedProfiles) {
          await this.client.stop(p).catch(() => {});
        }
      }
      run.finishedAt = new Date().toISOString();
      this.store.upsertRun(run);
      if (this.onRunFinished && (run.status === "success" || run.status === "error")) {
        try { this.onRunFinished(run); } catch {}
      }
    }
  }
}

module.exports = { CrawlerStore, CrawlerEngine, normalizeCrawlerConfig, exportCrawlerItems };
