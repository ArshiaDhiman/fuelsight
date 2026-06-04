export function formatPrice(value: number, unit: string): string {
  const digits = unit.includes('gal') ? 3 : 2;
  return `$${value.toFixed(digits)}`;
}

export function formatPercent(pct: number): string {
  const sign = pct > 0 ? '+' : '';
  return `${sign}${(pct * 100).toFixed(1)}%`;
}

/** "just now", "3m ago", "5h ago", "2d ago" from an age in seconds. */
export function formatAge(ageSeconds: number): string {
  if (ageSeconds < 10) return 'just now';
  if (ageSeconds < 60) return `${Math.floor(ageSeconds)}s ago`;
  const minutes = Math.floor(ageSeconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(ageSeconds / 3600);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(ageSeconds / 86400);
  return `${days}d ago`;
}
