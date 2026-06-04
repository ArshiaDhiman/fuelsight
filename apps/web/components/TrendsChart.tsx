'use client';

import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { useMemo, useState } from 'react';
import { Line } from 'react-chartjs-2';
import { useQueries } from '@tanstack/react-query';
import { SERIES, SERIES_KEYS, SeriesKey } from '@fuelsight/shared';
import type { HistoryPoint } from '@fuelsight/shared';
import { apiGet } from '@/lib/api';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
);

const RANGES = [
  { label: '1M', days: 30 },
  { label: '3M', days: 90 },
  { label: '6M', days: 180 },
  { label: '1Y', days: 365 },
  { label: 'All', days: 3650 },
];

// Colours grouped by type: retail fuels in a cool blue/teal family,
// crude benchmarks in a warm amber/red family. The grouping makes the two
// categories readable at a glance, and each chart only shows one family.
const COLORS: Record<SeriesKey, string> = {
  gas_regular_us: '#2563eb', // blue
  gas_premium_us: '#0891b2', // cyan
  diesel_us: '#0d9488', // teal
  wti_spot: '#d97706', // amber
  brent_spot: '#dc2626', // red
};

const RETAIL: SeriesKey[] = ['gas_regular_us', 'gas_premium_us', 'diesel_us'];
const CRUDE: SeriesKey[] = ['wti_spot', 'brent_spot'];

interface ChartBlockProps {
  title: string;
  unit: string;
  keys: SeriesKey[];
  byKey: Map<SeriesKey, HistoryPoint[]>;
  active: Set<SeriesKey>;
  onToggle: (key: SeriesKey) => void;
}

/** Convert a #rrggbb colour to an rgba() string with the given alpha. */
function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function ChartBlock({
  title,
  unit,
  keys,
  byKey,
  active,
  onToggle,
}: ChartBlockProps) {
  const shownKeys = keys.filter((k) => active.has(k));

  const labels = useMemo(() => {
    const set = new Set<string>();
    for (const key of shownKeys) {
      for (const p of byKey.get(key) ?? []) set.add(p.period);
    }
    return Array.from(set).sort();
  }, [shownKeys, byKey]);

  const datasets = shownKeys.map((key) => {
    const map = new Map((byKey.get(key) ?? []).map((p) => [p.period, p.value]));
    return {
      label: SERIES[key].label,
      data: labels.map((l) => map.get(l) ?? null),
      borderColor: COLORS[key],
      backgroundColor: withAlpha(COLORS[key], 0.08),
      fill: true,
      spanGaps: true,
      pointRadius: 0,
      pointHoverRadius: 3,
      borderWidth: 2,
      tension: 0.35,
    };
  });

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-700">
          {title}{' '}
          <span className="font-normal text-slate-400">({unit})</span>
        </h3>
        <div className="flex flex-wrap gap-1">
          {keys.map((key) => (
            <button
              key={key}
              onClick={() => onToggle(key)}
              className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: active.has(key)
                    ? COLORS[key]
                    : '#cbd5e1',
                }}
              />
              <span className={active.has(key) ? '' : 'text-slate-400'}>
                {SERIES[key].label}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="h-56">
        <Line
          data={{ labels, datasets }}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            scales: {
              x: {
                ticks: { maxTicksLimit: 7, autoSkip: true, color: '#94a3b8' },
                grid: { display: false },
                border: { color: '#e2e8f0' },
              },
              y: {
                position: 'left',
                ticks: {
                  color: '#94a3b8',
                  padding: 8,
                  maxTicksLimit: 5,
                  callback: (v) => `$${v}`,
                },
                grid: { color: '#f1f5f9' },
                border: { display: false },
              },
            },
            plugins: {
              legend: { display: false },
              tooltip: {
                backgroundColor: '#0f172a',
                padding: 10,
                cornerRadius: 8,
                titleColor: '#e2e8f0',
                bodyColor: '#f8fafc',
                displayColors: true,
                boxPadding: 4,
                callbacks: {
                  label: (ctx) =>
                    `  ${ctx.dataset.label}: $${Number(ctx.parsed.y).toFixed(
                      unit.includes('gal') ? 3 : 2,
                    )}`,
                },
              },
            },
          }}
        />
      </div>
    </div>
  );
}

export function TrendsChart() {
  const [days, setDays] = useState(90);
  const [active, setActive] = useState<Set<SeriesKey>>(
    () => new Set<SeriesKey>(SERIES_KEYS),
  );

  const queries = useQueries({
    queries: SERIES_KEYS.map((key) => ({
      queryKey: ['prices', 'history', key, days],
      queryFn: () =>
        apiGet<HistoryPoint[]>(
          `/api/prices/history?seriesKey=${key}&days=${days}`,
        ),
      staleTime: 5 * 60_000,
    })),
  });

  const byKey = useMemo(() => {
    const m = new Map<SeriesKey, HistoryPoint[]>();
    SERIES_KEYS.forEach((key, i) => m.set(key, queries[i].data ?? []));
    return m;
  }, [queries]);

  function toggle(key: SeriesKey) {
    setActive((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex justify-end">
        <div className="flex gap-1">
          {RANGES.map((r) => (
            <button
              key={r.label}
              onClick={() => setDays(r.days)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                days === r.days
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-500 hover:bg-slate-100'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
        <ChartBlock
          title="Retail fuels"
          unit="$/gal"
          keys={RETAIL}
          byKey={byKey}
          active={active}
          onToggle={toggle}
        />
        <ChartBlock
          title="Crude benchmarks"
          unit="$/bbl"
          keys={CRUDE}
          byKey={byKey}
          active={active}
          onToggle={toggle}
        />
      </div>
    </div>
  );
}
