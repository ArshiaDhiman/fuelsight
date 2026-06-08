import type { IngestionHealth, IngestionStatus } from "./dto";
import { SERIES_KEYS } from "./series";
import { INGEST_INTERVAL_MS } from "./ingestion";
import { countObservations, findLastRun } from "./db";

/**
 * Per-series last-run summary, 24h row counts, and the estimated next run.
 * Timestamps are already ISO strings in SQLite, so they're emitted directly.
 */

export async function status(): Promise<IngestionHealth> {
  const perSeries = await Promise.all(
    SERIES_KEYS.map(async (seriesKey) => {
      const lastRun = await findLastRun(seriesKey);
      const storedRows = await countObservations(seriesKey);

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
        rowsLast24h: storedRows,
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
