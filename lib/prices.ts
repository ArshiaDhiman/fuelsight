import type { Freshness, LatestPrice } from "./dto";
import { SERIES, SERIES_KEYS, type SeriesKey } from "./series";
import { findLatestObservation, selectHistory } from "./db";

/**
 * Port of the NestJS PriceService. Same freshness/staleness math; only the
 * data access changed (TypeORM → better-sqlite3) and timestamps arrive as ISO
 * strings rather than Date objects.
 */

export async function latest(): Promise<LatestPrice[]> {
  const out: LatestPrice[] = [];
  for (const seriesKey of SERIES_KEYS) {
    const row = await findLatestObservation(seriesKey);
    if (!row) continue;
    out.push({
      seriesKey,
      label: SERIES[seriesKey].label,
      period: String(row.period).slice(0, 10),
      value: Number(row.value),
      unit: row.unit,
      freshness: freshness(row.ingestedAt, row.lastFetchedAt, seriesKey),
    });
  }
  return out;
}

export async function history(
  seriesKey: SeriesKey,
  days: number,
): Promise<{ period: string; value: number }[]> {
  const since = new Date();
  since.setDate(since.getDate() - days);
  const sinceStr = since.toISOString().slice(0, 10);

  const rows = await selectHistory(seriesKey, sinceStr);

  return rows.map((r) => ({
    period: String(r.period).slice(0, 10),
    value: Number(r.value),
  }));
}

function freshness(
  ingestedAt: string,
  lastFetchedAt: string | null,
  seriesKey: SeriesKey,
): Freshness {
  // Age and staleness are about the VALUE (ingestedAt = when it last changed),
  // not when we last polled. lastFetchedAt is surfaced separately so the UI can
  // also show "we checked N seconds ago".
  const ingested = new Date(ingestedAt);
  const ageHours = (Date.now() - ingested.getTime()) / 3_600_000;
  const expected = SERIES[seriesKey].expectedRefreshHours;
  return {
    ingestedAt: ingested.toISOString(),
    lastFetchedAt: new Date(lastFetchedAt ?? ingestedAt).toISOString(),
    ageHours: Math.round(ageHours * 10) / 10,
    isStale: ageHours > expected * 1.5,
  };
}
