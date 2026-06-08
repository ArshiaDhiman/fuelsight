import type { IngestionHealth, IngestionStatus } from "./dto";
import { SERIES_KEYS } from "./series";
import { INGEST_INTERVAL_MS } from "./ingestion";
import { findLastRun, selectRunsSince } from "./db";

/**
 * Per-series last-run summary, 24h row counts, and the estimated next run.
 * Timestamps are already ISO strings in SQLite, so they're emitted directly.
 */

export async function status(): Promise<IngestionHealth> {
  const since = new Date(Date.now() - 24 * 3_600_000);

  const perSeries = await Promise.all(
    SERIES_KEYS.map(async (seriesKey) => {
      const lastRun = await findLastRun(seriesKey);

      const last24 = await selectRunsSince(seriesKey, since.toISOString());
      const rowsLast24h = last24.reduce(
        (acc, r) => acc + r.rowsInserted + r.rowsUpdated + r.rowsUnchanged,
        0,
      );

      return {
        seriesKey,
        lastRun: lastRun
          ? {
              startedAt: lastRun.startedAt,
              finishedAt: lastRun.finishedAt,
              status: lastRun.status as IngestionStatus,
              rowsInserted: lastRun.rowsInserted,
              rowsUpdated: lastRun.rowsUpdated,
              rowsUnchanged: lastRun.rowsUnchanged,
              errorMessage: lastRun.errorMessage,
            }
          : null,
        nextRun: nextScheduledRun(),
        rowsLast24h,
      };
    }),
  );

  return { perSeries };
}

/**
 * Both ingestion drivers fire on wall-clock boundaries: the local in-process
 * scheduler aligns its interval to :00/:05/:10…, and in production the GitHub
 * Actions cron runs `*​/5 * * * *` (UTC). So the next run is the next multiple
 * of the interval past now — not last-run + interval.
 */
function nextScheduledRun(): string {
  const now = Date.now();
  const next = now + (INGEST_INTERVAL_MS - (now % INGEST_INTERVAL_MS));
  return new Date(next).toISOString();
}
