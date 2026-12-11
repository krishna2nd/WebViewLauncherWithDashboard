import { useEffect, useMemo, useRef, useState } from 'react';
import { getBridge } from '../bridge/NativeBridge';
import type { MarketServiceResult } from '../services/marketService';
import { MarketService } from '../services/marketService';
import { HttpMarketProvider, MockMarketProvider, type MarketSnapshot } from '../services/marketProvider';
import { resolveMarketConfig } from '../services/marketConfig';
import { useSettings } from '../store/settings';
import { useVisibility } from './useVisibility';

/**
 * Owns one MarketService for the whole app. Refreshes on an interval while the
 * launcher is visible, pauses when hidden, and keeps the last known values on
 * errors (with the caller-visible `stale` flag).
 */
export function useMarketData() {
  const visible = useVisibility();
  const provider = useSettings((s) => s.marketProvider);
  const endpoint = useSettings((s) => s.marketEndpoint);
  const apiKey = useSettings((s) => s.marketApiKey);
  const refreshIntervalMs = useSettings((s) => s.refreshIntervalMs);

  const service = useMemo(() => {
    const config = resolveMarketConfig({ marketProvider: provider, marketEndpoint: endpoint, marketApiKey: apiKey, refreshIntervalMs });
    const http = {
      request: async (url: string, options: { method?: 'GET' | 'POST'; headers?: Record<string, string>; timeoutMs?: number }) => {
        const response = await getBridge().request('httpFetch', { url, options });
        return { status: response.status, body: response.body };
      },
    };
    const dataProvider = config.provider === 'native'
      ? new HttpMarketProvider(config, http)
      : new MockMarketProvider();
    return new MarketService(dataProvider);
  }, [provider, endpoint, apiKey, refreshIntervalMs]);

  const [state, setState] = useState<MarketServiceResult>(() => service.hydrate());
  const inFlight = useRef(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    setState(service.hydrate());
  }, [service]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    const run = async (force = false) => {
      if (inFlight.current || cancelled) return;
      inFlight.current = true;
      const result = await service.refresh(force);
      inFlight.current = false;
      if (!cancelled) setState(result);
    };
    void run(true);
    const timer = setInterval(() => void run(), refreshIntervalMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [service, visible, refreshIntervalMs, tick]);

  const snapshot: MarketSnapshot | null = state.snapshot;

  return {
    snapshot,
    stale: state.stale,
    error: state.error,
    updatedAt: state.updatedAt,
    nextRetryMs: state.nextRetryMs,
    candles: (symbol: string) => service.candles(symbol),
    refreshNow: () => setTick((value) => value + 1),
  };
}
