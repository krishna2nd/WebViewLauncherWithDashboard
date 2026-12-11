import { describe, expect, it } from 'vitest';
import {
  MarketError,
  MockMarketProvider,
  orderQuotes,
  parseSnapshot,
  type Quote,
} from '../src/services/marketProvider';
import { Backoff, MarketCache } from '../src/services/cache';
import { MarketService } from '../src/services/marketService';

const validBody = JSON.stringify({
  quotes: [
    { symbol: 'DOW JONES', value: 39112.16, change: -44.2, changePercent: -0.11, currency: 'USD' },
    { symbol: 'SENSEX', value: 81432.71, change: -212.3, changePercent: -0.26 },
    { symbol: 'NIFTY 50', value: 24871.4, change: 132.6, changePercent: 0.54 },
  ],
  headlines: [
    { id: 'h1', title: 'Nifty ends higher', source: 'Wire', url: 'https://example.com/a', region: 'IN' },
    { id: 'h2', title: 'Bad link', source: 'Wire', url: 'http://insecure.example.com', region: 'US' },
  ],
});

describe('parseSnapshot', () => {
  it('parses quotes, keeps only https headlines and pins Indian indices first', () => {
    const snapshot = parseSnapshot(validBody);
    expect(snapshot.quotes.map((q) => q.symbol)).toEqual(['NIFTY 50', 'SENSEX', 'DOW JONES']);
    expect(snapshot.headlines).toHaveLength(1);
    expect(snapshot.headlines[0]?.url.startsWith('https://')).toBe(true);
  });

  it('computes a missing change percent from value and change', () => {
    const snapshot = parseSnapshot(JSON.stringify({ quotes: [{ symbol: 'X', value: 110, change: 10 }] }));
    expect(snapshot.quotes[0]?.changePercent).toBe(10);
  });

  it('rejects broken payloads with a typed error', () => {
    expect(() => parseSnapshot('not json')).toThrow(MarketError);
    expect(() => parseSnapshot('{}')).toThrow(/quotes/);
    expect(() => parseSnapshot(JSON.stringify({ quotes: [] }))).toThrow(/no usable quotes/);
  });

  it('skips non-numeric quotes', () => {
    const snapshot = parseSnapshot(JSON.stringify({ quotes: [{ symbol: 'A', value: 'x' }, { symbol: 'B', value: 2 }] }));
    expect(snapshot.quotes).toHaveLength(1);
  });
});

describe('orderQuotes', () => {
  it('keeps the pinned order even when the feed shuffles', () => {
    const quotes: Quote[] = [
      { symbol: 'NASDAQ', name: 'Nasdaq', value: 1, change: 0, changePercent: 0, currency: 'USD' },
      { symbol: 'INDIA VIX', name: 'VIX', value: 12, change: 0, changePercent: 0, currency: 'INR' },
      { symbol: 'NIFTY 50', name: 'Nifty', value: 2, change: 0, changePercent: 0, currency: 'INR' },
      { symbol: 'SENSEX', name: 'Sensex', value: 3, change: 0, changePercent: 0, currency: 'INR' },
    ];
    expect(orderQuotes(quotes).map((q) => q.symbol)).toEqual(['NIFTY 50', 'SENSEX', 'INDIA VIX', 'NASDAQ']);
  });
});

describe('MockMarketProvider', () => {
  it('is deterministic for a fixed random source and produces finite numbers', async () => {
    const provider = new MockMarketProvider(() => 0.42);
    const first = await provider.fetchSnapshot();
    const second = await provider.fetchSnapshot();
    expect(first.quotes.map((q) => q.symbol).slice(0, 3)).toEqual(['NIFTY 50', 'SENSEX', 'INDIA VIX']);
    expect(first.quotes[0]?.value).toBe(second.quotes[0]?.value);
    expect(first.quotes.every((q) => Number.isFinite(q.value) && Number.isFinite(q.changePercent))).toBe(true);
    expect(first.headlines.length).toBeGreaterThan(3);
  });

  it('produces candles with high >= open/close and low <= open/close', async () => {
    const candles = await new MockMarketProvider(() => 0.5).fetchCandles('NIFTY 50');
    expect(candles).toHaveLength(49);
    for (const candle of candles) {
      expect(candle.high).toBeGreaterThanOrEqual(Math.max(candle.open, candle.close));
      expect(candle.low).toBeLessThanOrEqual(Math.min(candle.open, candle.close));
    }
  });
});

describe('Backoff', () => {
  it('grows exponentially with a cap and resets after success', () => {
    const backoff = new Backoff(1000, 8000, () => 0);
    expect(backoff.canAttempt(0)).toBe(true);
    expect(backoff.failure(0)).toBe(1000);
    expect(backoff.canAttempt(500)).toBe(false);
    expect(backoff.failure(0)).toBe(2000);
    expect(backoff.failure(0)).toBe(4000);
    expect(backoff.failure(0)).toBe(8000);
    expect(backoff.failure(0)).toBe(8000);
    backoff.success();
    expect(backoff.canAttempt()).toBe(true);
    expect(backoff.attemptCount).toBe(0);
  });
});

describe('MarketService', () => {
  const snapshot = parseSnapshot(validBody);

  it('serves the cached snapshot as stale when a refresh fails', async () => {
    const cache = new MarketCache('test.market');
    let calls = 0;
    const provider = {
      id: 'flaky',
      label: 'Flaky',
      fetchSnapshot: async () => {
        calls += 1;
        if (calls === 1) return snapshot;
        throw new Error('network down');
      },
      fetchCandles: async () => [],
    };
    const service = new MarketService(provider, cache, new Backoff(60_000, 120_000, () => 0));
    const first = await service.refresh(true);
    expect(first.stale).toBe(false);
    expect(first.snapshot?.quotes).toHaveLength(3);

    const second = await service.refresh(true);
    expect(second.stale).toBe(true);
    expect(second.error).toContain('network down');
    expect(second.snapshot?.quotes).toHaveLength(3);
    expect(second.nextRetryMs).toBeGreaterThan(0);

    const blocked = await service.refresh(false);
    expect(blocked.stale).toBe(true);
    expect(blocked.error).toContain('Retrying');
  });

  it('hydrates a session cache without a network call', () => {
    const cache = new MarketCache('test.hydrate');
    cache.set('snapshot', { ...snapshot, updatedAt: Date.now() });
    const service = new MarketService(
      { id: 'never', label: 'Never', fetchSnapshot: async () => Promise.reject(new Error('no')), fetchCandles: async () => [] },
      cache,
    );
    const hydrated = service.hydrate();
    expect(hydrated.snapshot?.quotes).toHaveLength(3);
    expect(hydrated.stale).toBe(false);
  });
});
