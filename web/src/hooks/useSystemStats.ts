import { useEffect, useRef, useState } from 'react';
import { getBridge } from '../bridge/NativeBridge';
import type { SystemStats } from '../bridge/types';
import { useVisibility } from './useVisibility';

export interface StatsHistory {
  cpu: number[];
  memory: number[];
  rx: number[];
  tx: number[];
}

const HISTORY = 40;

/**
 * Samples device stats once per second, and only while the launcher is visible
 * (MainActivity pauses the WebView). One bridge message per sample.
 */
export function useSystemStats(enabled = true): { stats: SystemStats | null; history: StatsHistory; error: string | null } {
  const visible = useVisibility();
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<StatsHistory>({ cpu: [], memory: [], rx: [], tx: [] });
  const inFlight = useRef(false);

  useEffect(() => {
    if (!enabled || !visible) return;
    let cancelled = false;

    const sample = async () => {
      if (inFlight.current || cancelled) return;
      inFlight.current = true;
      try {
        const next = await getBridge().request('getSystemStats', {});
        if (cancelled) return;
        setStats(next);
        setError(null);
        const memPercent = next.memTotalBytes > 0 ? (next.memUsedBytes / next.memTotalBytes) * 100 : 0;
        setHistory((prev) => ({
          cpu: [...prev.cpu, next.cpuPercent].slice(-HISTORY),
          memory: [...prev.memory, memPercent].slice(-HISTORY),
          rx: [...prev.rx, next.rxBytesPerSec].slice(-HISTORY),
          tx: [...prev.tx, next.txBytesPerSec].slice(-HISTORY),
        }));
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Stats unavailable');
      } finally {
        inFlight.current = false;
      }
    };

    void sample();
    const timer = setInterval(() => void sample(), 1000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [enabled, visible]);

  return { stats, history, error };
}
