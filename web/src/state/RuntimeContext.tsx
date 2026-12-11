import { createContext, useContext, type ReactNode } from 'react';
import { useMarketData } from '../hooks/useMarketData';
import { useSystemStats, type StatsHistory } from '../hooks/useSystemStats';
import { useVisibility } from '../hooks/useVisibility';
import type { SystemStats } from '../bridge/types';
import type { MarketSnapshot } from '../services/marketProvider';

export interface MarketRuntime {
  snapshot: MarketSnapshot | null;
  stale: boolean;
  error: string | null;
  updatedAt: number;
  nextRetryMs: number;
  candles: (symbol: string) => Promise<{ time: number; open: number; high: number; low: number; close: number }[]>;
  refreshNow: () => void;
}

interface RuntimeValue {
  stats: SystemStats | null;
  history: StatsHistory;
  statsError: string | null;
  market: MarketRuntime;
  visible: boolean;
}

const RuntimeContext = createContext<RuntimeValue | null>(null);

/**
 * One polling loop for the whole launcher: stats once per second, market every
 * N seconds, both paused when the WebView is hidden. Widgets consume the
 * context instead of starting their own timers.
 */
export function RuntimeProvider({ children }: { children: ReactNode }) {
  const visible = useVisibility();
  const { stats, history, error } = useSystemStats(true);
  const market = useMarketData();
  return (
    <RuntimeContext.Provider value={{ stats, history, statsError: error, market, visible }}>
      {children}
    </RuntimeContext.Provider>
  );
}

export function useRuntime(): RuntimeValue {
  const value = useContext(RuntimeContext);
  if (!value) throw new Error('useRuntime must be used inside RuntimeProvider');
  return value;
}
