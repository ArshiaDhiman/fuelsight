import type { HistoryPoint } from '@fuelsight/shared';

/** Minimal dependency-free sparkline. Green if last >= first, else red. */
export function Sparkline({
  points,
  width = 220,
  height = 40,
}: {
  points: HistoryPoint[];
  width?: number;
  height?: number;
}) {
  if (points.length < 2) {
    return <div className="h-10 text-xs text-slate-300">—</div>;
  }

  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const pad = 2;

  const coords = values.map((v, i) => {
    const x = (i / (values.length - 1)) * (width - pad * 2) + pad;
    const y = height - pad - ((v - min) / range) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const rising = values[values.length - 1] >= values[0];
  const stroke = rising ? '#10b981' : '#ef4444';

  return (
    <svg
      width="100%"
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label="price sparkline"
    >
      <polyline
        points={coords.join(' ')}
        fill="none"
        stroke={stroke}
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}
