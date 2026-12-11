/**
 * Market provider configuration.
 *
 * Set these in one of three ways:
 *  1. Settings > Market data (stored with the launcher layout).
 *  2. Build-time env: VITE_MARKET_ENDPOINT / VITE_MARKET_API_KEY.
 *  3. Edit DEFAULT_MARKET_CONFIG below for a hard-coded default.
 *
 * The endpoint must be HTTPS and return:
 * {
 *   "quotes":   [{ "symbol": "NIFTY 50", "name": "Nifty 50", "value": 24871.4,
 *                  "change": 132.6, "changePercent": 0.54, "currency": "INR" }],
 *   "headlines":[{ "id": "h1", "title": "...", "source": "...",
 *                  "url": "https://...", "region": "IN", "publishedAt": 1710000000000 }]
 * }
 * Optional "candles": [{ "time": 1710000000, "open": 1, "high": 2, "low": 0.5, "close": 1.5 }]
 * for one symbol (add a "symbol" field per candle series response).
 */
export interface MarketRuntimeConfig {
  provider: 'mock' | 'native';
  endpoint: string;
  apiKey: string;
  refreshMs: number;
  requestTimeoutMs: number;
}

const env = import.meta.env as Record<string, string | undefined>;

export const DEFAULT_MARKET_CONFIG: MarketRuntimeConfig = {
  provider: env.VITE_MARKET_PROVIDER === 'native' || env.VITE_MARKET_ENDPOINT ? 'native' : 'mock',
  endpoint: env.VITE_MARKET_ENDPOINT ?? '',
  apiKey: env.VITE_MARKET_API_KEY ?? '',
  refreshMs: 10_000,
  requestTimeoutMs: 8_000,
};

export function resolveMarketConfig(settings: {
  marketProvider: 'mock' | 'native';
  marketEndpoint: string;
  marketApiKey: string;
  refreshIntervalMs: number;
}): MarketRuntimeConfig {
  return {
    provider: settings.marketProvider,
    endpoint: settings.marketEndpoint.trim(),
    apiKey: settings.marketApiKey.trim(),
    refreshMs: Math.max(5_000, settings.refreshIntervalMs),
    requestTimeoutMs: DEFAULT_MARKET_CONFIG.requestTimeoutMs,
  };
}
