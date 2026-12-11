import type { MarketRuntimeConfig } from './marketConfig';

export interface Quote {
  symbol: string;
  name: string;
  value: number;
  change: number;
  changePercent: number;
  currency: string;
}

export interface Headline {
  id: string;
  title: string;
  source: string;
  url: string;
  region: 'IN' | 'US';
  publishedAt: number;
}

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface MarketSnapshot {
  quotes: Quote[];
  headlines: Headline[];
  updatedAt: number;
}

export interface ProviderHttp {
  request(url: string, options: { method?: 'GET' | 'POST'; headers?: Record<string, string>; timeoutMs?: number }): Promise<{ status: number; body: string }>;
}

export class MarketError extends Error {
  constructor(
    public readonly code: 'CONFIG' | 'HTTP' | 'PARSE' | 'NETWORK',
    message: string,
  ) {
    super(message);
    this.name = 'MarketError';
  }
}

export interface MarketDataProvider {
  readonly id: string;
  readonly label: string;
  fetchSnapshot(): Promise<MarketSnapshot>;
  fetchCandles(symbol: string): Promise<Candle[]>;
}

/** Required order: the three Indian indices always lead the banner. */
export const PINNED_SYMBOLS = ['NIFTY 50', 'SENSEX', 'INDIA VIX'] as const;

const MOCK_HEADLINES: Omit<Headline, 'publishedAt'>[] = [
  { id: 'in-1', title: 'Sensex, Nifty close higher as banks and IT lead gains', source: 'Mock Market Wire', url: 'https://example.com/news/in-1', region: 'IN' },
  { id: 'in-2', title: 'RBI holds repo rate; inflation forecast unchanged', source: 'Mock Market Wire', url: 'https://example.com/news/in-2', region: 'IN' },
  { id: 'in-3', title: 'Rupee steadies near 83.2 against the dollar', source: 'Mock Market Wire', url: 'https://example.com/news/in-3', region: 'IN' },
  { id: 'us-1', title: 'Dow edges up as earnings season begins', source: 'Mock Global Wire', url: 'https://example.com/news/us-1', region: 'US' },
  { id: 'us-2', title: 'S&P 500 and Nasdaq slip after strong jobs data', source: 'Mock Global Wire', url: 'https://example.com/news/us-2', region: 'US' },
  { id: 'us-3', title: 'Treasury yields climb; tech shares mixed', source: 'Mock Global Wire', url: 'https://example.com/news/us-3', region: 'US' },
];

const MOCK_BASE: Record<string, { value: number; currency: string }> = {
  'NIFTY 50': { value: 24871.4, currency: 'INR' },
  SENSEX: { value: 81432.71, currency: 'INR' },
  'INDIA VIX': { value: 12.94, currency: 'INR' },
  'DOW JONES': { value: 39112.16, currency: 'USD' },
  'S&P 500': { value: 5464.62, currency: 'USD' },
  NASDAQ: { value: 17689.36, currency: 'USD' },
};

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic, clearly-labelled mock feed for `npm run dev` and tests. */
export class MockMarketProvider implements MarketDataProvider {
  readonly id = 'mock';
  readonly label = 'Mock feed (demo data)';

  constructor(private readonly random: () => number = mulberry(0x5eed)) {}

  async fetchSnapshot(): Promise<MarketSnapshot> {
    await delay(60);
    const quotes: Quote[] = Object.entries(MOCK_BASE).map(([symbol, base]) => {
      const drift = (this.random() - 0.48) * (symbol === 'INDIA VIX' ? 0.06 : 0.012);
      const value = round(base.value * (1 + drift), symbol === 'INDIA VIX' ? 2 : 2);
      const change = round(value - base.value, 2);
      return {
        symbol,
        name: symbol,
        value,
        change,
        changePercent: round((change / base.value) * 100, 2),
        currency: base.currency,
      };
    });
    return {
      quotes,
      headlines: MOCK_HEADLINES.map((headline) => ({
        ...headline,
        publishedAt: Date.now() - Math.round(this.random() * 3_600_000),
      })),
      updatedAt: Date.now(),
    };
  }

  async fetchCandles(symbol: string): Promise<Candle[]> {
    const base = MOCK_BASE[symbol]?.value ?? 100;
    const rand = mulberry(symbol.length * 7919 + symbol.charCodeAt(0));
    let close = base * 0.985;
    const candles: Candle[] = [];
    for (let i = 48; i >= 0; i -= 1) {
      const open = close;
      const move = (rand() - 0.47) * (base * 0.004);
      close = round(open + move, 2);
      const high = round(Math.max(open, close) + rand() * base * 0.0015, 2);
      const low = round(Math.min(open, close) - rand() * base * 0.0015, 2);
      candles.push({
        time: Math.floor(Date.now() / 1000) - i * 300,
        open: round(open, 2),
        high,
        low,
        close,
      });
    }
    return candles;
  }
}

export class HttpMarketProvider implements MarketDataProvider {
  readonly id = 'native-http';
  readonly label = 'HTTP endpoint (native fetch)';

  constructor(
    private readonly config: MarketRuntimeConfig,
    private readonly http: ProviderHttp,
  ) {}

  async fetchSnapshot(): Promise<MarketSnapshot> {
    if (!this.config.endpoint) {
      throw new MarketError('CONFIG', 'No market endpoint configured. Open Settings > Market data.');
    }
    let url: URL;
    try {
      url = new URL(this.config.endpoint);
    } catch {
      throw new MarketError('CONFIG', 'Market endpoint is not a valid URL.');
    }
    if (url.protocol !== 'https:') throw new MarketError('CONFIG', 'Market endpoint must use https.');

    let response: { status: number; body: string };
    try {
      response = await this.http.request(url.toString(), {
        method: 'GET',
        timeoutMs: this.config.requestTimeoutMs,
        headers: {
          Accept: 'application/json',
          ...(this.config.apiKey ? { Authorization: `Bearer ${this.config.apiKey}` } : {}),
        },
      });
    } catch (error) {
      throw new MarketError('NETWORK', error instanceof Error ? error.message : 'Network request failed');
    }
    if (response.status < 200 || response.status >= 300) {
      throw new MarketError('HTTP', `Market endpoint returned ${response.status}`);
    }
    return parseSnapshot(response.body);
  }

  async fetchCandles(symbol: string): Promise<Candle[]> {
    const url = new URL(this.config.endpoint);
    url.searchParams.set('candles', symbol);
    const response = await this.http.request(url.toString(), {
      headers: {
        Accept: 'application/json',
        ...(this.config.apiKey ? { Authorization: `Bearer ${this.config.apiKey}` } : {}),
      },
      timeoutMs: this.config.requestTimeoutMs,
    });
    if (response.status < 200 || response.status >= 300) return [];
    try {
      const parsed = JSON.parse(response.body) as { candles?: unknown };
      return parseCandles(parsed.candles);
    } catch {
      return [];
    }
  }
}

export function parseSnapshot(raw: string): MarketSnapshot {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new MarketError('PARSE', 'Market response is not JSON.');
  }
  if (!data || typeof data !== 'object') throw new MarketError('PARSE', 'Market response is empty.');
  const source = data as { quotes?: unknown; headlines?: unknown };
  if (!Array.isArray(source.quotes)) throw new MarketError('PARSE', 'Market response is missing quotes[]');
  const quotes: Quote[] = source.quotes.flatMap((item): Quote[] => {
    if (!item || typeof item !== 'object') return [];
    const q = item as Record<string, unknown>;
    const value = Number(q.value);
    if (typeof q.symbol !== 'string' || !Number.isFinite(value)) return [];
    const change = Number.isFinite(Number(q.change)) ? Number(q.change) : 0;
    return [{
      symbol: q.symbol,
      name: typeof q.name === 'string' ? q.name : q.symbol,
      value,
      change,
      changePercent: Number.isFinite(Number(q.changePercent))
        ? Number(q.changePercent)
        : value !== 0 ? round((change / (value - change)) * 100, 2) : 0,
      currency: typeof q.currency === 'string' ? q.currency : 'INR',
    }];
  });
  const headlines: Headline[] = Array.isArray(source.headlines)
    ? source.headlines.flatMap((item, index): Headline[] => {
        if (!item || typeof item !== 'object') return [];
        const h = item as Record<string, unknown>;
        if (typeof h.title !== 'string' || typeof h.url !== 'string') return [];
        if (!h.url.startsWith('https://')) return [];
        return [{
          id: typeof h.id === 'string' ? h.id : `h-${index}`,
          title: h.title,
          source: typeof h.source === 'string' ? h.source : 'Market wire',
          url: h.url,
          region: h.region === 'US' ? 'US' : 'IN',
          publishedAt: Number.isFinite(Number(h.publishedAt)) ? Number(h.publishedAt) : Date.now(),
        }];
      })
    : [];
  if (quotes.length === 0) throw new MarketError('PARSE', 'Market response has no usable quotes.');
  return { quotes: orderQuotes(quotes), headlines, updatedAt: Date.now() };
}

export function orderQuotes(quotes: Quote[]): Quote[] {
  const pinned = PINNED_SYMBOLS.flatMap((symbol) =>
    quotes.filter((q) => q.symbol.toUpperCase() === symbol).slice(0, 1),
  );
  return [...pinned, ...quotes.filter((q) => !pinned.includes(q))];
}

function parseCandles(raw: unknown): Candle[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): Candle[] => {
    if (!item || typeof item !== 'object') return [];
    const c = item as Record<string, unknown>;
    const open = Number(c.open);
    const high = Number(c.high);
    const low = Number(c.low);
    const close = Number(c.close);
    const time = Number(c.time);
    if (![open, high, low, close, time].every(Number.isFinite)) return [];
    return [{ open, high, low, close, time }];
  });
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
