import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

/**
 * Thin Neon Postgres query layer.
 * storage semantics match the original Postgres model the project started from:
 *   - `value`     numeric(12,4)   (pg returns it as a string; we keep it a
 *                 string end-to-end so change-detection stays exact)
 *   - `period`    date            (cast ::text → clean 'YYYY-MM-DD')
 *   - timestamps  timestamptz     (formatted to strict ISO 'YYYY-MM-DDTHH:MM:SS.mmmZ'
 *                 via to_char; a plain ::text cast yields a non-standard
 *                 "2026-06-05 09:54+00" that browsers parse inconsistently)
 *   - `id`        uuid
 *
 * Every function is async (the network DB is async, unlike better-sqlite3).
 */

export interface ObservationRow {
  id: string;
  seriesKey: string;
  period: string;
  value: string;
  unit: string;
  ingestedAt: string;
  lastFetchedAt: string | null;
  sourceFetchId: string | null;
}

export interface RunRow {
  id: string;
  seriesKey: string;
  startedAt: string;
  finishedAt: string | null;
  status: string;
  rowsInserted: number;
  rowsUpdated: number;
  rowsUnchanged: number;
  errorMessage: string | null;
}

export interface ObservationUpsert {
  id: string;
  seriesKey: string;
  period: string;
  value: string;
  unit: string;
  ingestedAt: string;
  lastFetchedAt: string;
  sourceFetchId: string | null;
}

// One sql() client per server instance, created lazily so importing this module
// never throws when DATABASE_URL is briefly unset (e.g. during build).
const globalForDb = globalThis as unknown as {
  __fuelsightSql?: NeonQueryFunction<false, false>;
  __fuelsightInit?: Promise<void>;
};

function sql(): NeonQueryFunction<false, false> {
  if (!globalForDb.__fuelsightSql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    globalForDb.__fuelsightSql = neon(url);
  }
  return globalForDb.__fuelsightSql;
}

/**
 * Create the schema once per server instance. Idempotent — safe to call before
 * every operation; the work only runs on the first call.
 */
function ensureSchema(): Promise<void> {
  if (!globalForDb.__fuelsightInit) {
    const db = sql();
    globalForDb.__fuelsightInit = (async () => {
      await db`
        CREATE TABLE IF NOT EXISTS price_observation (
          id            uuid PRIMARY KEY,
          "seriesKey"   varchar NOT NULL,
          period        date NOT NULL,
          value         numeric(12,4) NOT NULL,
          unit          varchar NOT NULL,
          "ingestedAt"  timestamptz NOT NULL,
          "lastFetchedAt" timestamptz,
          "sourceFetchId" uuid
        )`;
      await db`
        CREATE UNIQUE INDEX IF NOT EXISTS "UQ_price_observation_series_period"
          ON price_observation ("seriesKey", period)`;
      await db`
        CREATE TABLE IF NOT EXISTS ingestion_run (
          id               uuid PRIMARY KEY,
          "seriesKey"      varchar NOT NULL,
          "startedAt"      timestamptz NOT NULL,
          "finishedAt"     timestamptz,
          status           varchar NOT NULL DEFAULT 'success',
          "rowsInserted"   integer NOT NULL DEFAULT 0,
          "rowsUpdated"    integer NOT NULL DEFAULT 0,
          "rowsUnchanged"  integer NOT NULL DEFAULT 0,
          "errorMessage"   text
        )`;
      await db`
        ALTER TABLE ingestion_run ADD COLUMN IF NOT EXISTS "rowsUnchanged" integer NOT NULL DEFAULT 0`;
      await db`
        CREATE INDEX IF NOT EXISTS "IDX_ingestion_run_series_started"
          ON ingestion_run ("seriesKey", "startedAt")`;
    })();
  }
  return globalForDb.__fuelsightInit;
}

/** Get the ready sql() client, ensuring the schema exists first. */
async function db(): Promise<NeonQueryFunction<false, false>> {
  await ensureSchema();
  return sql();
}

// --- observations -----------------------------------------------------------

/** Existing (period, value) for the given periods — to classify new/changed/unchanged. */
export async function selectExistingValues(
  seriesKey: string,
  periods: string[],
): Promise<Array<{ period: string; value: string }>> {
  if (!periods.length) return [];
  const q = await db();
  // period::text so it comes back as 'YYYY-MM-DD' matching the fetched rows.
  return (await q`
    SELECT period::text AS period, value
    FROM price_observation
    WHERE "seriesKey" = ${seriesKey} AND period = ANY(${periods})
  `) as Array<{ period: string; value: string }>;
}

// 8 params per row; Postgres caps a statement at 65535 params, so cap the
// chunk well under that. (Our largest fetch is 365 rows, so this is just a
// safety net for future, larger series.)
const UPSERT_COLUMNS = 8;
const UPSERT_CHUNK = Math.floor(65535 / UPSERT_COLUMNS);

export async function upsertObservations(
  rows: ObservationUpsert[],
): Promise<void> {
  if (!rows.length) return;
  const q = await db();

  // One multi-row INSERT per chunk instead of one round-trip per row — a first
  // ingest of a 365-row series goes from 365 network calls to a single call.
  // Neon's http driver has no interactive transaction, but the unique index
  // keeps each statement idempotent, so a partial run is still safe to re-run.
  for (let i = 0; i < rows.length; i += UPSERT_CHUNK) {
    const chunk = rows.slice(i, i + UPSERT_CHUNK);

    const params: unknown[] = [];
    const tuples = chunk.map((r) => {
      const base = params.length;
      params.push(
        r.id,
        r.seriesKey,
        r.period,
        r.value,
        r.unit,
        r.ingestedAt,
        r.lastFetchedAt,
        r.sourceFetchId,
      );
      // $1..$8, $9..$16, … one tuple per row.
      const ph = Array.from(
        { length: UPSERT_COLUMNS },
        (_, c) => `$${base + c + 1}`,
      );
      return `(${ph.join(", ")})`;
    });

    const text = `
      INSERT INTO price_observation
        (id, "seriesKey", period, value, unit, "ingestedAt", "lastFetchedAt", "sourceFetchId")
      VALUES ${tuples.join(", ")}
      ON CONFLICT ("seriesKey", period) DO UPDATE SET
        value = EXCLUDED.value,
        unit = EXCLUDED.unit,
        "ingestedAt" = EXCLUDED."ingestedAt",
        "lastFetchedAt" = EXCLUDED."lastFetchedAt",
        "sourceFetchId" = EXCLUDED."sourceFetchId"`;

    // Plain-function form (not tagged template): a query string with $1..$N
    // placeholders plus a params array.
    await q(text, params);
  }
}

/** "We checked, value unchanged" — bump lastFetchedAt only. */
export async function bumpLastFetched(
  seriesKey: string,
  periods: string[],
  iso: string,
): Promise<void> {
  if (!periods.length) return;
  const q = await db();
  await q`
    UPDATE price_observation SET "lastFetchedAt" = ${iso}
    WHERE "seriesKey" = ${seriesKey} AND period = ANY(${periods})
  `;
}

export async function countObservations(seriesKey: string): Promise<number> {
  const q = await db();
  const rows = await q`
    SELECT COUNT(*)::integer AS count FROM price_observation WHERE "seriesKey" = ${seriesKey}
  `;
  return (rows[0] as { count: number }).count;
}

export async function findLatestObservation(
  seriesKey: string,
): Promise<ObservationRow | undefined> {
  const q = await db();
  const rows = (await q`
    SELECT id, "seriesKey", period::text AS period, value, unit,
           to_char("ingestedAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "ingestedAt",
           to_char("lastFetchedAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "lastFetchedAt",
           "sourceFetchId"
    FROM price_observation
    WHERE "seriesKey" = ${seriesKey}
    ORDER BY period DESC LIMIT 1
  `) as ObservationRow[];
  return rows[0];
}

export async function selectHistory(
  seriesKey: string,
  sinceStr: string,
): Promise<Array<{ period: string; value: string }>> {
  const q = await db();
  return (await q`
    SELECT period::text AS period, value
    FROM price_observation
    WHERE "seriesKey" = ${seriesKey} AND period >= ${sinceStr}
    ORDER BY period ASC
  `) as Array<{ period: string; value: string }>;
}

// --- runs -------------------------------------------------------------------

export async function insertRun(
  seriesKey: string,
  startedAt: string,
): Promise<string> {
  const id = crypto.randomUUID();
  const q = await db();
  await q`
    INSERT INTO ingestion_run (id, "seriesKey", "startedAt", status)
    VALUES (${id}, ${seriesKey}, ${startedAt}, 'success')
  `;
  return id;
}

export async function finishRun(
  id: string,
  fields: {
    finishedAt: string;
    status: string;
    rowsInserted: number;
    rowsUpdated: number;
    rowsUnchanged: number;
    errorMessage: string | null;
  },
): Promise<void> {
  const q = await db();
  await q`
    UPDATE ingestion_run SET
      "finishedAt" = ${fields.finishedAt},
      status = ${fields.status},
      "rowsInserted" = ${fields.rowsInserted},
      "rowsUpdated" = ${fields.rowsUpdated},
      "rowsUnchanged" = ${fields.rowsUnchanged},
      "errorMessage" = ${fields.errorMessage}
    WHERE id = ${id}
  `;
}

export async function selectSurvivorRunIds(
  seriesKey: string,
  limit: number,
): Promise<Array<{ id: string }>> {
  const q = await db();
  return (await q`
    SELECT id FROM ingestion_run
    WHERE "seriesKey" = ${seriesKey}
    ORDER BY "startedAt" DESC LIMIT ${limit}
  `) as Array<{ id: string }>;
}

export async function deleteRunsNotIn(
  seriesKey: string,
  ids: string[],
): Promise<void> {
  if (!ids.length) return;
  const q = await db();
  await q`
    DELETE FROM ingestion_run
    WHERE "seriesKey" = ${seriesKey} AND NOT (id = ANY(${ids}))
  `;
}

export async function findLastRun(
  seriesKey: string,
): Promise<RunRow | undefined> {
  const q = await db();
  const rows = (await q`
    SELECT id, "seriesKey",
           to_char("startedAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "startedAt",
           to_char("finishedAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "finishedAt",
           status, "rowsInserted", "rowsUpdated", "rowsUnchanged", "errorMessage"
    FROM ingestion_run
    WHERE "seriesKey" = ${seriesKey}
    ORDER BY "startedAt" DESC LIMIT 1
  `) as RunRow[];
  return rows[0];
}

export async function selectRunsSince(
  seriesKey: string,
  sinceIso: string,
): Promise<RunRow[]> {
  const q = await db();
  return (await q`
    SELECT id, "seriesKey",
           to_char("startedAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "startedAt",
           to_char("finishedAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "finishedAt",
           status, "rowsInserted", "rowsUpdated", "rowsUnchanged", "errorMessage"
    FROM ingestion_run
    WHERE "seriesKey" = ${seriesKey} AND "startedAt" > ${sinceIso}
  `) as RunRow[];
}
