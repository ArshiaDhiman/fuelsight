'use client';

import type { Freshness } from '@fuelsight/shared';
import { formatAge } from '@/lib/format';
import { useLiveAge } from '@/lib/useLiveAge';

/**
 * Visualizes the server's freshness envelope. We trust isStale verbatim — the
 * backend owns the staleness threshold (based on the value's age) — but tick
 * the displayed "checked" age locally from lastFetchedAt, so it climbs every
 * second between polls and resets when the next poll confirms the data.
 */
export function FreshnessBadge({ freshness }: { freshness: Freshness }) {
  const { lastFetchedAt, isStale } = freshness;
  const ageSeconds = useLiveAge(lastFetchedAt);

  const dot = isStale ? 'bg-amber-500' : 'bg-emerald-500';
  const text = isStale
    ? `Stale — checked ${formatAge(ageSeconds)}`
    : `Checked ${formatAge(ageSeconds)}`;

  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      {text}
    </span>
  );
}
