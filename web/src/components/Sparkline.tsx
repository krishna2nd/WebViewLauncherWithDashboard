export function Sparkline({
  values,
  color = 'var(--accent)',
  max,
  label,
}: {
  values: number[];
  color?: string;
  max?: number;
  label: string;
}) {
  const safe = values.length > 1 ? values : [0, 0];
  const peak = Math.max(max ?? 1, ...safe);
  const points = safe
    .map((value, index) => {
      const x = (index / (safe.length - 1)) * 100;
      const y = 22 - Math.min(1, value / peak) * 18;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg className="sparkline" viewBox="0 0 100 24" preserveAspectRatio="none" role="img" aria-label={label}>
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
