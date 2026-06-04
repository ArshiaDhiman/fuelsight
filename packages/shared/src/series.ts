/**
 * The single source of truth for what we ingest and how fresh it should be.
 * Read by the ingestion service (which route/facets to fetch) and by the
 * frontend (labels, units). Staleness itself is computed server-side from
 * `expectedRefreshHours` — the frontend trusts the freshness envelope.
 */

export type SeriesKey =
  | 'gas_regular_us'
  | 'gas_premium_us'
  | 'diesel_us'
  | 'wti_spot'
  | 'brent_spot';

export type EiaFrequency = 'weekly' | 'daily';

export interface SeriesDef {
  key: SeriesKey;
  label: string;
  /** EIA v2 route path, e.g. 'petroleum/pri/gnd'. */
  route: string;
  /** Facet params keyed by EIA facet name; values are arrays per EIA's API. */
  facets: Record<string, string[]>;
  frequency: EiaFrequency;
  unit: string;
  /** Nominal cadence of the upstream source; drives the staleness threshold. */
  expectedRefreshHours: number;
  /** How many recent rows to request on each poll. */
  fetchLength: number;
}

export const SERIES: Record<SeriesKey, SeriesDef> = {
  gas_regular_us: {
    key: 'gas_regular_us',
    label: 'Regular Gasoline',
    route: 'petroleum/pri/gnd',
    facets: { duoarea: ['NUS'], product: ['EPMR'] },
    frequency: 'weekly',
    unit: '$/gal',
    expectedRefreshHours: 24 * 7,
    fetchLength: 104,
  },
  gas_premium_us: {
    key: 'gas_premium_us',
    label: 'Premium Gasoline',
    route: 'petroleum/pri/gnd',
    facets: { duoarea: ['NUS'], product: ['EPMP'] },
    frequency: 'weekly',
    unit: '$/gal',
    expectedRefreshHours: 24 * 7,
    fetchLength: 104,
  },
  diesel_us: {
    key: 'diesel_us',
    label: 'No. 2 Diesel',
    route: 'petroleum/pri/gnd',
    facets: { duoarea: ['NUS'], product: ['EPD2D'] },
    frequency: 'weekly',
    unit: '$/gal',
    expectedRefreshHours: 24 * 7,
    fetchLength: 104,
  },
  wti_spot: {
    key: 'wti_spot',
    label: 'WTI Crude (Cushing)',
    route: 'petroleum/pri/spt',
    facets: { series: ['RWTC'] },
    frequency: 'daily',
    unit: '$/bbl',
    expectedRefreshHours: 24,
    fetchLength: 365,
  },
  brent_spot: {
    key: 'brent_spot',
    label: 'Brent Crude (Europe)',
    route: 'petroleum/pri/spt',
    facets: { series: ['RBRTE'] },
    frequency: 'daily',
    unit: '$/bbl',
    expectedRefreshHours: 24,
    fetchLength: 365,
  },
};

export const SERIES_KEYS = Object.keys(SERIES) as SeriesKey[];

/** How many ingestion-run rows to retain per series; older runs are pruned. */
export const RUN_HISTORY_LIMIT = 25;

export function isSeriesKey(value: string): value is SeriesKey {
  return value in SERIES;
}
