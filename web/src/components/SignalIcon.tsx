export function SignalIcon({ level, label }: { level: number; label: string }) {
  const bars = [0, 1, 2, 3].map((index) => index < Math.max(0, Math.min(4, level)));
  return (
    <span className="signal" role="img" aria-label={`${label}: ${Math.max(0, Math.min(4, level))} of 4 bars`}>
      {bars.map((active, index) => (
        <i key={index} className={active ? 'is-on' : ''} style={{ height: `${5 + index * 3}px` }} />
      ))}
    </span>
  );
}
