'use client';

import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type {
  HistoryPoint,
  IngestionHealth,
  LatestPrice,
} from '@/lib/dto';
import type { SeriesKey } from '@/lib/series';
import { apiGet, apiPost } from './api';

// We poll our own API every 5s so the dashboard reflects new data quickly
// without a manual refresh. This hits our backend, not EIA — the backend
// re-fetches EIA on its own 5-minute cron, so there's no rate-limit concern.
const POLL_MS = 5_000;

export function useLatestPrices() {
  return useQuery({
    queryKey: ['prices', 'latest'],
    queryFn: () => apiGet<LatestPrice[]>('/api/prices/latest'),
    staleTime: POLL_MS,
    refetchInterval: POLL_MS,
  });
}

export function useHistory(seriesKey: SeriesKey, days: number) {
  return useQuery({
    queryKey: ['prices', 'history', seriesKey, days],
    queryFn: () =>
      apiGet<HistoryPoint[]>(
        `/api/prices/history?seriesKey=${seriesKey}&days=${days}`,
      ),
    staleTime: POLL_MS,
    refetchInterval: POLL_MS,
  });
}

export function useIngestionHealth() {
  return useQuery({
    queryKey: ['health', 'ingestion'],
    queryFn: () => apiGet<IngestionHealth>('/api/health/ingestion'),
    staleTime: POLL_MS,
    refetchInterval: POLL_MS,
  });
}

export function useTriggerIngestion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (seriesKey?: string) =>
      apiPost<{ scope: string; results: unknown[] }>(
        '/api/health/ingestion/trigger',
        seriesKey ? { seriesKey } : {},
      ),
    // The endpoint awaits ingestion, so by the time this resolves the data is
    // already written — refresh immediately, no artificial delay.
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['health'] });
      qc.invalidateQueries({ queryKey: ['prices'] });
    },
  });
}
