import { Backoff, MarketCache } from './cache';
import type { MarketSnapshot } from './marketProvider';
import type { MarketDataProvider } from './marketProvider';

export interface MarketServiceResult {
  snapshot: MarketSnapshot | null;
  stale: boolean;
  error: string | null;
  /** When the shown snapshot was fetched (0 if none). */
  updatedAt: number;
  nextRetryMs: number;
}

const SNAPSHOT_KEY = 'snapshot';

/**
 * Cache + backoff around any provider. A failed refresh never clears the
 * banner: it keeps the last known snapshot and flags it stale.
 */
export class MarketService {
  constructor(
    private provider: MarketDataProvider,
    private readonly cache: MarketCache = new MarketCache(),
    private readonly backoff: Backoff = new Backoff(2_000, 120_000),
  ) {}

  setProvider(provider: MarketDataProvider): void {
    this.provider = provider;
  }

  get currentProvider(): MarketDataProvider {
    return this.provider;
  }

  hydrate(): MarketServiceResult {
    const fresh = this.cache.get<MarketSnapshot>(SNAPSHOT_KEY, 60_000);
    if (fresh) {
      return { snapshot: fresh, stale: false, error: null, updatedAt: fresh.updatedAt, nextRetryMs: 0 };
    }
    const stale = this.cache.getStale<MarketSnapshot>(SNAPSHOT_KEY);
    if (stale) {
      return {
        snapshot: stale.value,
        stale: true,
        error: null,
        updatedAt: stale.value.updatedAt,
        nextRetryMs: 0,
      };
    }
    return { snapshot: null, stale: false, error: null, updatedAt: 0, nextRetryMs: 0 };
  }

  async refresh(force = false): Promise<MarketServiceResult> {
    if (!force && !this.backoff.canAttempt()) {
      return this.staleResult(`Retrying in ${Math.ceil(this.backoff.remainingMs() / 1000)} s`);
    }
    try {
      const snapshot = await this.provider.fetchSnapshot();
      this.cache.set(SNAPSHOT_KEY, snapshot);
      this.backoff.success();
      return { snapshot, stale: false, error: null, updatedAt: snapshot.updatedAt, nextRetryMs: 0 };
    } catch (error) {
      const delay = this.backoff.failure();
      const message = error instanceof Error ? error.message : 'Market refresh failed';
      return this.staleResult(message, delay);
    }
  }

  async candles(symbol: string) {
    try {
      return await this.provider.fetchCandles(symbol);
    } catch {
      return [];
    }
  }

  private staleResult(error: string, nextRetryMs = 0): MarketServiceResult {
    const cached = this.cache.getStale<MarketSnapshot>(SNAPSHOT_KEY);
    return {
      snapshot: cached?.value ?? null,
      stale: Boolean(cached),
      error,
      updatedAt: cached?.value.updatedAt ?? 0,
      nextRetryMs,
    };
  }
}
