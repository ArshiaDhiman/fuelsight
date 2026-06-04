'use client';

import type { LatestPrice } from '@fuelsight/shared';
import { formatPercent, formatPrice } from '@/lib/format';
import { useHistory } from '@/lib/queries';
import { FreshnessBadge } from './FreshnessBadge';
import { Sparkline } from './Sparkline';

export function PriceCard({ price }: { price: LatestPrice }) {
  const { data: history } = useHistory(price.seriesKey, 90);

  // Change vs the previous observation (last two points of recent history).
  let changePct: number | null = null;
  if (history && history.length >= 2) {
    const prev = history[history.length - 2].value;
    const curr = history[history.length - 1].value;
    if (prev !== 0) changePct = (curr - prev) / prev;
  }

  const up = changePct !== null && changePct >= 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="text-sm font-medium text-slate-500">{price.label}</div>

      <div className="mt-1 flex items-baseline justify-between">
        <div className="text-3xl font-semibold tracking-tight">
          {formatPrice(price.value, price.unit)}
        </div>
        {changePct !== null && (
          <div
            className={`text-sm font-medium ${
              up ? 'text-emerald-600' : 'text-red-600'
            }`}
          >
            {up ? '▲' : '▼'} {formatPercent(changePct)}
          </div>
        )}
      </div>

      <div className="mt-3">
        <Sparkline points={history ?? []} />
      </div>

      <div className="mt-2 flex items-center justify-between">
        <span className="text-xs text-slate-400">{price.unit}</span>
        <FreshnessBadge freshness={price.freshness} />
      </div>
    </div>
  );
}
