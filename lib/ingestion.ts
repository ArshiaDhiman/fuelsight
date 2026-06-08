import { RUN_HISTORY_LIMIT, SERIES, SERIES_KEYS, type SeriesKey } from "./series";
import { fetchSeries } from "./eia";
import {
  bumpLastFetched,
  deleteRunsNotIn,
  finishRun,
  insertRun,
  selectExistingValues,
  selectSurvivorRunIds,
  upsertObservations,
  type ObservationUpsert,
} from "./db";

/**
 * Port of the NestJS IngestionService. Same single ingestion path: fetch a
 * series, classify each period as new / changed / unchanged, upsert by
 * (seriesKey, period) so re-polling updates rather than duplicates, bump
 * lastFetchedAt for unchanged rows, record the run, and prune old runs.
 * Logic is unchanged — only the persistence layer (TypeORM → better-sqlite3)
 * and DI (class → module functions) differ.
 */

/**
 * How often the scheduler polls every series. Shared so the boot-time
 * setInterval and the System Health "next run" estimate can never drift apart.
 */
export const INGEST_INTERVAL_MS = 15 * 60_000;

export interface IngestResult {
  seriesKey: SeriesKey;
  status: "success" | "failure";
  rowsInserted: number;
  rowsUpdated: number;
  errorMessage?: string;
}

/**
 * Ingest all series concurrently. Each ingestSeries handles its own errors
 * and returns a result (never throws), so one failure doesn't sink the rest.
 */
export async function ingestAll(): Promise<IngestResult[]> {
  return Promise.all(SERIES_KEYS.map((key) => ingestSeries(key)));
}

export async function ingestSeries(seriesKey: SeriesKey): Promise<IngestResult> {
  const def = SERIES[seriesKey];
  const runId = await insertRun(seriesKey, new Date().toISOString());

  try {
    const rows = await fetchSeries(def);
    const now = new Date();
    const nowIso = now.toISOString();

    // Load existing (period, value) so we can tell new vs changed vs unchanged.
    const periods = rows.map((r) => r.period);
    const existing = periods.length
      ? await selectExistingValues(seriesKey, periods)
      : [];
    const existingValue = new Map(
      existing.map((e) => [String(e.period).slice(0, 10), e.value]),
    );

    // Categorise: insert new periods, update only those whose value moved,
    // and for unchanged periods bump lastFetchedAt only (no value rewrite).
    const toUpsert: ObservationUpsert[] = [];
    const unchangedPeriods: string[] = [];
    let inserted = 0;
    let changed = 0;

    for (const r of rows) {
      const value = r.value.toFixed(4);
      const prev = existingValue.get(r.period);
      if (prev === undefined) {
        inserted++;
        toUpsert.push({
          id: crypto.randomUUID(),
          seriesKey,
          period: r.period,
          value,
          unit: def.unit,
          sourceFetchId: runId,
          ingestedAt: nowIso,
          lastFetchedAt: nowIso,
        });
      } else if (Number(prev) !== r.value) {
        // Value actually moved — refresh value + when it changed.
        changed++;
        toUpsert.push({
          id: crypto.randomUUID(),
          seriesKey,
          period: r.period,
          value,
          unit: def.unit,
          sourceFetchId: runId,
          ingestedAt: nowIso,
          lastFetchedAt: nowIso,
        });
      } else {
        unchangedPeriods.push(r.period);
      }
    }

    if (toUpsert.length) {
      await upsertObservations(toUpsert);
    }

    // Record that we checked unchanged rows, but don't rewrite price/change-time.
    if (unchangedPeriods.length) {
      await bumpLastFetched(seriesKey, unchangedPeriods, nowIso);
    }

    await finishRun(runId, {
      finishedAt: new Date().toISOString(),
      status: "success",
      rowsInserted: inserted,
      rowsUpdated: changed,
      rowsUnchanged: unchangedPeriods.length,
      errorMessage: null,
    });

    await pruneRuns(seriesKey);

    console.log(
      `Ingested ${seriesKey}: ${inserted} new, ${changed} changed, ` +
        `${unchangedPeriods.length} unchanged`,
    );

    return {
      seriesKey,
      status: "success",
      rowsInserted: inserted,
      rowsUpdated: changed,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await finishRun(runId, {
      finishedAt: new Date().toISOString(),
      status: "failure",
      rowsInserted: 0,
      rowsUpdated: 0,
      rowsUnchanged: 0,
      errorMessage: message,
    });
    await pruneRuns(seriesKey);
    console.error(`Ingestion failed for ${seriesKey}: ${message}`);
    return {
      seriesKey,
      status: "failure",
      rowsInserted: 0,
      rowsUpdated: 0,
      errorMessage: message,
    };
  }
}

/**
 * Keep only the newest RUN_HISTORY_LIMIT runs for a series, deleting older
 * ones. Called after every run so the table self-prunes and never grows
 * unbounded.
 */
async function pruneRuns(seriesKey: SeriesKey): Promise<void> {
  const survivors = await selectSurvivorRunIds(seriesKey, RUN_HISTORY_LIMIT);
  if (survivors.length < RUN_HISTORY_LIMIT) return;
  await deleteRunsNotIn(
    seriesKey,
    survivors.map((s) => s.id),
  );
}
