"use strict";

/**
 * Notification dispatcher for Telegram Bot, Discord Webhook, and Generic Webhook.
 */
class Notifier {
  constructor(settingsStore) {
    this.settingsStore = settingsStore;
  }

  _config() {
    const raw = this.settingsStore ? this.settingsStore.raw() : {};
    return {
      telegramBotToken: String(raw.telegramBotToken || "").trim(),
      telegramChatId: String(raw.telegramChatId || "").trim(),
      discordWebhookUrl: String(raw.discordWebhookUrl || "").trim(),
      webhookUrl: String(raw.webhookUrl || "").trim(),
      notifyOnSuccess: Boolean(raw.notifyOnSuccess),
      notifyOnError: raw.notifyOnError !== false,
      notifyOnCrash: raw.notifyOnCrash !== false
    };
  }

  hasAnyChannel(cfg = this._config()) {
    return Boolean((cfg.telegramBotToken && cfg.telegramChatId) || cfg.discordWebhookUrl || cfg.webhookUrl);
  }

  async sendAll({ title, text, event = "info", payload = {} }) {
    const cfg = this._config();
    const results = [];

    if (cfg.telegramBotToken && cfg.telegramChatId) {
      try {
        const res = await fetch(`https://api.telegram.org/bot${cfg.telegramBotToken}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: cfg.telegramChatId,
            text: `${title}\n${text}`
          }),
          signal: AbortSignal.timeout(8000)
        });
        results.push({ channel: "telegram", ok: res.ok, status: res.status });
      } catch (err) {
        results.push({ channel: "telegram", ok: false, error: err.message });
      }
    }

    if (cfg.discordWebhookUrl) {
      try {
        const res = await fetch(cfg.discordWebhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: `**${title}**\n${text}`
          }),
          signal: AbortSignal.timeout(8000)
        });
        results.push({ channel: "discord", ok: res.ok, status: res.status });
      } catch (err) {
        results.push({ channel: "discord", ok: false, error: err.message });
      }
    }

    if (cfg.webhookUrl) {
      try {
        const res = await fetch(cfg.webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source: "AutoFlow",
            event,
            title,
            text,
            timestamp: new Date().toISOString(),
            ...payload
          }),
          signal: AbortSignal.timeout(8000)
        });
        results.push({ channel: "webhook", ok: res.ok, status: res.status });
      } catch (err) {
        results.push({ channel: "webhook", ok: false, error: err.message });
      }
    }

    return results;
  }

  notifyRunFinished(run) {
    const cfg = this._config();
    if (!this.hasAnyChannel(cfg)) return;
    if (run.status === "success" && !cfg.notifyOnSuccess) return;
    if (run.status === "error" && !cfg.notifyOnError) return;
    const ok = run.status === "success";
    const title = ok ? `✅ AutoFlow thành công: ${run.flowName || run.flowId}` : `❌ AutoFlow lỗi: ${run.flowName || run.flowId}`;
    const text = `Profile: ${run.profile}\nTrạng thái: ${run.status}${run.error ? `\nLỗi: ${run.error}` : ""}`;
    this.sendAll({ title, text, event: `run.${run.status}`, payload: { runId: run.id, flowId: run.flowId, profile: run.profile, status: run.status, error: run.error || null } }).catch(() => {});
  }

  notifyCrawlerFinished(run) {
    const cfg = this._config();
    if (!this.hasAnyChannel(cfg)) return;
    const hasNewAlert = run.status === "success" && run.notifyOnNewItems && (run.newItemsCount || 0) > 0;
    if (run.status === "success" && !cfg.notifyOnSuccess && !hasNewAlert) return;
    if (run.status === "error" && !cfg.notifyOnError) return;
    const ok = run.status === "success";
    const title = hasNewAlert
      ? `🆕 Crawler phát hiện ${run.newItemsCount} mục mới: ${run.crawlerName}`
      : (ok ? `✅ Crawler hoàn tất: ${run.crawlerName}` : `❌ Crawler lỗi: ${run.crawlerName}`);
    const dupText = run.duplicateCount ? ` · Bỏ qua trùng: ${run.duplicateCount}` : "";
    const text = `Trang đã quét: ${run.pagesCrawled} · Dòng dữ liệu: ${run.items?.length || 0}${dupText}${run.error ? `\nLỗi: ${run.error}` : ""}`;
    this.sendAll({
      title,
      text,
      event: hasNewAlert ? "crawler.new_items" : `crawler.${run.status}`,
      payload: {
        runId: run.id,
        crawlerId: run.crawlerId,
        status: run.status,
        itemsCount: run.items?.length || 0,
        newItemsCount: run.newItemsCount || 0,
        duplicateCount: run.duplicateCount || 0
      }
    }).catch(() => {});
  }

  notifyCrash(event) {
    const cfg = this._config();
    if (!this.hasAnyChannel(cfg) || !cfg.notifyOnCrash) return;
    const title = `⚠️ Chrome crash: profile "${event.profile}"`;
    const text = event.recovered
      ? "AutoFlow đang tự động mở lại profile."
      : "Profile đã đóng đột ngột (không tự phục hồi).";
    this.sendAll({ title, text, event: "browser.crash", payload: event }).catch(() => {});
  }

  async sendTest() {
    const cfg = this._config();
    if (!this.hasAnyChannel(cfg)) {
      throw new Error("Chưa cấu hình kênh thông báo nào (Telegram / Discord / Webhook)");
    }
    const results = await this.sendAll({
      title: "🔔 AutoFlow Test Notification",
      text: "Kết nối thông báo từ AutoFlow Studio hoạt động bình thường.",
      event: "test"
    });
    return { ok: results.some((r) => r.ok), results };
  }
}

module.exports = { Notifier };
