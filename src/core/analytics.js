"use strict";

/**
 * Dashboard analytics aggregated from SQLite runs, workflows, schedules, crawlers and live engine.
 */
function buildAnalyticsSummary({ db, client, store, schedules, crawlerStore }) {
  const now = Date.now();
  const sevenDaysAgo = new Date(now - 6 * 24 * 60 * 60 * 1000);
  sevenDaysAgo.setHours(0, 0, 0, 0);

  const runs = db.prepare("SELECT id, flow_id, flow_name, profile, status, started_at, finished_at, error FROM runs ORDER BY started_at DESC LIMIT 500").all();

  let totalRuns = 0;
  let successRuns = 0;
  let errorRuns = 0;
  let cancelledRuns = 0;
  let durationSum = 0;
  let durationCount = 0;

  // Build 7-day buckets
  const days = [];
  const dayMap = new Map();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    const bucket = { date: key, label: `${d.getDate()}/${d.getMonth() + 1}`, success: 0, error: 0, cancelled: 0, total: 0 };
    days.push(bucket);
    dayMap.set(key, bucket);
  }

  const byFlow = new Map();
  const recentErrors = [];

  for (const r of runs) {
    totalRuns++;
    if (r.status === "success") successRuns++;
    else if (r.status === "error") {
      errorRuns++;
      if (recentErrors.length < 8) {
        recentErrors.push({
          id: r.id,
          flowName: r.flow_name || r.flow_id || "—",
          profile: r.profile || "—",
          error: r.error || "Lỗi không xác định",
          startedAt: r.started_at
        });
      }
    } else if (r.status === "cancelled") cancelledRuns++;

    if (r.started_at && r.finished_at) {
      const ms = Date.parse(r.finished_at) - Date.parse(r.started_at);
      if (Number.isFinite(ms) && ms >= 0 && ms < 86_400_000) {
        durationSum += ms;
        durationCount++;
      }
    }

    const dayKey = String(r.started_at || "").slice(0, 10);
    const bucket = dayMap.get(dayKey);
    if (bucket) {
      bucket.total++;
      if (r.status === "success") bucket.success++;
      else if (r.status === "error") bucket.error++;
      else if (r.status === "cancelled") bucket.cancelled++;
    }

    const fk = r.flow_id || r.flow_name || "unknown";
    if (!byFlow.has(fk)) {
      byFlow.set(fk, { flowId: r.flow_id, flowName: r.flow_name || fk, total: 0, success: 0, error: 0 });
    }
    const f = byFlow.get(fk);
    f.total++;
    if (r.status === "success") f.success++;
    else if (r.status === "error") f.error++;
  }

  const topWorkflows = [...byFlow.values()]
    .sort((a, b) => b.total - a.total)
    .slice(0, 6)
    .map((f) => ({ ...f, successRate: f.total ? Math.round((f.success / f.total) * 100) : 0 }));

  const profilesCount = db.prepare("SELECT COUNT(*) AS c FROM profiles").get().c;
  const runningProfiles = client?.sessions?.size || 0;
  const workflowsCount = store ? store.all().length : 0;
  const allSchedules = schedules ? schedules.all() : [];
  const enabledSchedules = allSchedules.filter((s) => s.enabled).length;
  const crawlersCount = crawlerStore ? crawlerStore.list().length : 0;
  const crashEvents = Array.isArray(client?.crashEvents) ? client.crashEvents.slice(0, 10) : [];

  const finishedRuns = successRuns + errorRuns;
  const successRate = finishedRuns ? Math.round((successRuns / finishedRuns) * 100) : 100;
  const avgDurationMs = durationCount ? Math.round(durationSum / durationCount) : 0;

  return {
    kpis: {
      profilesTotal: profilesCount,
      profilesRunning: runningProfiles,
      workflowsTotal: workflowsCount,
      crawlersTotal: crawlersCount,
      schedulesEnabled: enabledSchedules,
      schedulesTotal: allSchedules.length,
      totalRuns,
      successRuns,
      errorRuns,
      cancelledRuns,
      successRate,
      avgDurationMs,
      crashCount: crashEvents.length
    },
    daily: days,
    topWorkflows,
    recentErrors,
    crashEvents
  };
}

module.exports = { buildAnalyticsSummary };
