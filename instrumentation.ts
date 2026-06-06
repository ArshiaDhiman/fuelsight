/**
 * In-process scheduler for LOCAL/long-running servers only: ingest on boot and
 * every 5 minutes. On Vercel there's no persistent process — setInterval won't
 * fire reliably and would also double-run alongside the external cron — so this
 * is skipped there and ingestion is driven by the cron hitting
 * POST /api/health/ingestion/trigger instead.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Vercel sets process.env.VERCEL=1; skip the in-process timer there.
  if (process.env.VERCEL) return;

  const g = globalThis as unknown as { __fuelsightScheduler?: boolean };
  if (g.__fuelsightScheduler) return; // guard dev double-invoke / HMR
  g.__fuelsightScheduler = true;

  const { ingestAll, INGEST_INTERVAL_MS } = await import("./lib/ingestion");

  const run = () =>
    ingestAll().catch((err) => console.error("Scheduled ingest failed:", err));

  // Fetch fresh data once on startup so the dashboard has current data
  // immediately instead of waiting for the first aligned tick.
  run();

  // Align subsequent runs to wall-clock boundaries (:00, :05, :10, …) rather
  // than offsetting by the server's start second, so "Next 10:15" means
  // 10:15:00 on the dot. Wait until the next boundary, then tick every
  // interval from there.
  const msToNextBoundary =
    INGEST_INTERVAL_MS - (Date.now() % INGEST_INTERVAL_MS);
  setTimeout(() => {
    run();
    setInterval(run, INGEST_INTERVAL_MS);
  }, msToNextBoundary);
}
