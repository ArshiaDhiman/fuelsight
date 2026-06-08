import type { SeriesKey } from './series';

/** Added to every price-bearing response. The frontend trusts this verbatim. */
export interface Freshness {
  ingestedAt: string; // ISO timestamp of when the value last changed
  lastFetchedAt: string; // ISO timestamp of when we last confirmed it from EIA
  ageHours: number; // age of the value (from ingestedAt)
  isStale: boolean; // ageHours > expectedRefreshHours * 1.5
}

export interface LatestPrice {
  seriesKey: SeriesKey;
  label: string;
  period: string; // YYYY-MM-DD observation date
  value: number;
  unit: string;
  freshness: Freshness;
}

export interface HistoryPoint {
  period: string;
  value: number;
}

export type IngestionStatus = 'success' | 'failure' | 'partial';

export interface SeriesHealth {
  seriesKey: SeriesKey;
  lastRun: {
    startedAt: string;
    finishedAt: string | null;
    status: IngestionStatus;
    rowsInserted: number;
    rowsUpdated: number;
    rowsUnchanged: number;
    errorMessage: string | null;
  } | null;
  nextRun: string | null;
  rowsLast24h: number;
}

export interface IngestionHealth {
  perSeries: SeriesHealth[];
}
