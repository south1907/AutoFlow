"use strict";

/**
 * AutoFlow v2 — Standalone Web Server & Anti-Detect Chrome Automation Studio.
 * Start: npm start (default port 3750, override via PORT or AUTOFLOW_PORT)
 */
const { runServer } = require("./apiServer/server");

let activeServer = null;
let activeCtx = null;
let shuttingDown = false;

async function gracefulShutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[AutoFlow] Nhận ${signal}, đang dừng hệ thống...`);
  try {
    if (activeCtx?.scheduler) activeCtx.scheduler.stop();
    if (activeCtx?.client && typeof activeCtx.client.stopAll === "function") {
      await activeCtx.client.stopAll();
      console.log("[AutoFlow] Đã đóng toàn bộ Chrome profile.");
    }
    if (activeServer) {
      await new Promise((resolve) => activeServer.close(() => resolve()));
    }
    if (activeCtx?.db && typeof activeCtx.db.close === "function") {
      activeCtx.db.close();
    }
    await new Promise((r) => setTimeout(r, 400));
    process.exit(0);
  } catch (err) {
    console.error("[AutoFlow] Lỗi khi tắt:", err.message);
    process.exit(1);
  }
}

process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));

runServer()
  .then(({ port, host, server, ctx }) => {
    activeServer = server;
    activeCtx = ctx;
    const displayHost = host === "0.0.0.0" ? "127.0.0.1" : host;
    console.log(`[AutoFlow] Studio UI:  http://${displayHost}:${port}/profiles`);
    console.log(`[AutoFlow] API Docs:   http://${displayHost}:${port}/api-docs`);
    console.log(`[AutoFlow] Data dir:   ${ctx.dataDir}`);
    console.log("[AutoFlow] Nhấn Ctrl+C để dừng (toàn bộ profile sẽ đóng đúng cách).");
  })
  .catch((err) => {
    console.error("[AutoFlow] Không khởi động được server:", err.message);
    process.exit(1);
  });
