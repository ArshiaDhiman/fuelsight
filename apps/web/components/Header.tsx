'use client';

import { useLatestPrices, useTriggerIngestion } from '@/lib/queries';
import { formatAge } from '@/lib/format';
import { useLiveAge } from '@/lib/useLiveAge';

export function Header() {
  const { data } = useLatestPrices();
  const refresh = useTriggerIngestion();

  // Global "checked" signal = the most recent lastFetchedAt across series.
  const lastChecked =
    data && data.length
      ? data
          .map((p) => p.freshness.lastFetchedAt)
          .sort()
          .at(-1)
      : undefined;
  const anyStale = data?.some((p) => p.freshness.isStale) ?? false;
  const ageSeconds = useLiveAge(lastChecked);

  return (
    <header className="mb-8 flex items-center justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">FuelSight</h1>
        <p className="mt-1 text-slate-600">Fuel &amp; energy pricing dashboard</p>
      </div>
      <div className="flex items-center gap-3">
        {lastChecked && (
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm shadow-sm">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                anyStale ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
            />
            <span className="text-slate-700">
              Checked {formatAge(ageSeconds)}
            </span>
          </div>
        )}
        <button
          onClick={() => refresh.mutate(undefined)}
          disabled={refresh.isPending}
          className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          title="Re-fetch the latest data from EIA"
        >
          {refresh.isPending ? 'Refreshing…' : 'Refresh data'}
        </button>
      </div>
    </header>
  );
}
