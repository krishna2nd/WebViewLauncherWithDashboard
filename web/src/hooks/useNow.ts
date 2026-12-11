import { useEffect, useState } from 'react';
import { useVisibility } from './useVisibility';

/** Re-renders on a fixed cadence but stops while the launcher is hidden. */
export function useNow(intervalMs = 1000): Date {
  const visible = useVisibility();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!visible) return;
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs, visible]);

  return now;
}
