interface StoredEntry {
  storedAt: number;
  value: unknown;
}

function safeStorage(): Storage | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const probe = '__aurora_probe__';
    sessionStorage.setItem(probe, '1');
    sessionStorage.removeItem(probe);
    return sessionStorage;
  } catch {
    return null;
  }
}

/** Session-scoped cache so a killed launcher still shows the last known values. */
export class MarketCache {
  private readonly memory = new Map<string, StoredEntry>();

  constructor(private readonly prefix = 'aurora.market') {}

  set<T>(key: string, value: T): void {
    const entry: StoredEntry = { storedAt: Date.now(), value };
    this.memory.set(key, entry);
    try {
      safeStorage()?.setItem(`${this.prefix}.${key}`, JSON.stringify(entry));
    } catch {
      // Quota exceeded: memory cache is still valid.
    }
  }

  get<T>(key: string, maxAgeMs: number): T | null {
    const entry = this.read(key);
    if (!entry) return null;
    if (Date.now() - entry.storedAt > maxAgeMs) return null;
    return entry.value as T;
  }

  /** Last known value regardless of age, for the "stale" indicator. */
  getStale<T>(key: string): { value: T; ageMs: number } | null {
    const entry = this.read(key);
    if (!entry) return null;
    return { value: entry.value as T, ageMs: Date.now() - entry.storedAt };
  }

  private read(key: string): StoredEntry | null {
    const inMemory = this.memory.get(key);
    if (inMemory) return inMemory;
    try {
      const raw = safeStorage()?.getItem(`${this.prefix}.${key}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as StoredEntry;
      if (typeof parsed?.storedAt !== 'number') return null;
      this.memory.set(key, parsed);
      return parsed;
    } catch {
      return null;
    }
  }
}

/** Exponential backoff with jitter, capped. Reset on a successful request. */
export class Backoff {
  private failures = 0;
  private nextAllowedAt = 0;

  constructor(
    private readonly baseMs = 2_000,
    private readonly maxMs = 5 * 60_000,
    private readonly random: () => number = Math.random,
  ) {}

  canAttempt(now = Date.now()): boolean {
    return now >= this.nextAllowedAt;
  }

  remainingMs(now = Date.now()): number {
    return Math.max(0, this.nextAllowedAt - now);
  }

  success(): void {
    this.failures = 0;
    this.nextAllowedAt = 0;
  }

  failure(now = Date.now()): number {
    this.failures += 1;
    const exponential = Math.min(this.maxMs, this.baseMs * 2 ** (this.failures - 1));
    const jitter = exponential * 0.2 * this.random();
    const delay = Math.min(this.maxMs, Math.round(exponential + jitter));
    this.nextAllowedAt = now + delay;
    return delay;
  }

  get attemptCount(): number {
    return this.failures;
  }
}
