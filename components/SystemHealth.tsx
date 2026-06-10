'use client';

import { useState } from 'react';
import { SERIES } from '@/lib/series';
import { useIngestionHealth, useTriggerIngestion } from '@/lib/queries';

const STATUS_TONE: Record<string, string> = {
  success: 'text-emerald-600',
  partial: 'text-amber-600',
  failure: 'text-red-600',
};

function fmt(ts: string | null | undefined): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SystemHealth() {
  const [open, setOpen] = useState(false);
  const { data } = useIngestionHealth();
  const trigger = useTriggerIngestion();

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-5 py-3 text-left"
      >
        <span className="font-semibold text-slate-800">System health</span>
        <span className={`text-slate-400 transition-transform ${open ? 'rotate-90' : ''}`}>
          ▸
        </span>
      </button>

      {open && (
        <div className="border-t border-slate-100 px-5 py-4">
          <div className="mb-3 flex items-center justify-end gap-3">
            {trigger.isError && (
              <span className="text-sm text-red-600">
                Trigger failed — check the cron secret.
              </span>
            )}
            {trigger.isSuccess && !trigger.isPending && (
              <span className="text-sm text-emerald-600">Ingestion complete.</span>
            )}
            <button
              onClick={() => trigger.mutate(undefined)}
              disabled={trigger.isPending}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {trigger.isPending ? 'Triggering…' : 'Trigger ingestion now'}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="py-2 pr-4 font-medium">Series</th>
                  <th className="py-2 pr-4 font-medium">Last poll</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium">Next</th>
                  <th className="py-2 pr-4 font-medium">Stored Rows</th>
                </tr>
              </thead>
              <tbody>
                {(data?.perSeries ?? []).map((s) => (
                  <tr key={s.seriesKey} className="border-t border-slate-50">
                    <td className="py-2 pr-4 text-slate-700">
                      {SERIES[s.seriesKey].label}
                    </td>
                    <td className="py-2 pr-4 text-slate-500">
                      {fmt(s.lastRun?.startedAt)}
                    </td>
                    <td className="py-2 pr-4">
                      <span
                        className={
                          STATUS_TONE[s.lastRun?.status ?? ''] ?? 'text-slate-400'
                        }
                      >
                        {s.lastRun?.status ?? 'never'}
                      </span>
                      {s.lastRun?.errorMessage && (
                        <span className="ml-1 text-xs text-red-400">
                          ({s.lastRun.errorMessage.slice(0, 40)})
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-4 text-slate-500">
                      {fmt(s.nextRun)}
                    </td>
                    <td className="py-2 pr-4 text-slate-500">{s.rowsLast24h}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
