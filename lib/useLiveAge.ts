'use client';

import { useEffect, useState } from 'react';

/**
 * Live-ticking age in seconds from an ISO timestamp. Recomputes every second
 * so "Updated just now → 1m ago → 2m ago …" climbs visibly between the 5s
 * data polls, then resets when a poll brings a newer ingestedAt. Keeps the
 * page feeling active without hammering the API.
 */
export function useLiveAge(isoTimestamp: string | undefined): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (!isoTimestamp) return 0;
  return Math.max(0, (now - new Date(isoTimestamp).getTime()) / 1000);
}
