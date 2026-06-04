'use client';

import type { SeriesKey } from '@fuelsight/shared';
import { useLatestPrices } from '@/lib/queries';
import { PriceCard } from './PriceCard';

// The four headline cards, per spec layout.
const HEADLINE: SeriesKey[] = [
  'gas_regular_us',
  'diesel_us',
  'wti_spot',
  'brent_spot',
];

export function PriceCardsRow() {
  const { data, isLoading, isError } = useLatestPrices();

  if (isLoading) {
    return <p className="text-slate-500">Loading prices…</p>;
  }
  if (isError) {
    return (
      <p className="text-red-600">
        Couldn&apos;t reach the API. Is it running on :3001?
      </p>
    );
  }

  const byKey = new Map((data ?? []).map((p) => [p.seriesKey, p]));

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {HEADLINE.map((key) => {
        const price = byKey.get(key);
        return price ? (
          <PriceCard key={key} price={price} />
        ) : (
          <div
            key={key}
            className="rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-500"
          >
            No data for {key} yet.
          </div>
        );
      })}
    </div>
  );
}
