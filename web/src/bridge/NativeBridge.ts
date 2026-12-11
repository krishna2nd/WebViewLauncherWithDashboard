import type {
  BridgeMethod,
  BridgeParams,
  BridgeResultMap,
  NativeEvent,
  NativeEventData,
  NativeEventType,
} from './types';
import { BridgeError } from './types';

/** Shape Android injects via addJavascriptInterface(..., "LauncherNative"). */
interface NativeHost {
  call(method: string, payloadJson: string, callbackId: string): void;
}

declare global {
  interface Window {
    LauncherNative?: NativeHost;
    __auroraBridge?: {
      resolve: (id: string, json: string) => void;
      reject: (id: string, json: string) => void;
      receive: (json: string) => void;
    };
    __auroraVisibility?: boolean;
    __auroraHandleBack?: () => boolean;
    __auroraHomePressed?: () => void;
  }
}

type Resolver = (value: string) => void;
type Rejecter = (reason: BridgeError) => void;

export interface Bridge {
  readonly isMock: boolean;
  request<M extends BridgeMethod>(method: M, params: BridgeParams[M]): Promise<BridgeResultMap[M]>;
  on<T extends NativeEventType>(type: T, handler: (data: NativeEventData[T]) => void): () => void;
  onAny(handler: (event: NativeEvent) => void): () => void;
  dispose(): void;
}

const CALLBACK_TIMEOUT_MS = 15_000;

/** Android WebView bridge with promise correlation and typed events. */
class AndroidBridge implements Bridge {
  readonly isMock = false;
  private seq = 0;
  private readonly pending = new Map<
    string,
    { resolve: Resolver; reject: Rejecter; timer: ReturnType<typeof setTimeout> }
  >();
  private readonly listeners = new Set<(event: NativeEvent) => void>();

  constructor(private readonly host: NativeHost) {
    window.__auroraBridge = {
      resolve: (id, json) => this.settle(id, json, false),
      reject: (id, json) => this.settle(id, json, true),
      receive: (json) => this.receive(json),
    };
  }

  request<M extends BridgeMethod>(method: M, params: BridgeParams[M]): Promise<BridgeResultMap[M]> {
    const id = `r${++this.seq}`;
    return new Promise<BridgeResultMap[M]>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new BridgeError('TIMEOUT', `${method} timed out after ${CALLBACK_TIMEOUT_MS} ms`));
      }, CALLBACK_TIMEOUT_MS);
      this.pending.set(id, {
        resolve: (json) => {
          try {
            const envelope = JSON.parse(json) as { ok: boolean; data: BridgeResultMap[M] };
            resolve(envelope.data);
          } catch {
            reject(new BridgeError('BAD_RESPONSE', `${method} returned invalid JSON`));
          }
        },
        reject,
        timer,
      });
      try {
        this.host.call(method, JSON.stringify(params), id);
      } catch (error) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(new BridgeError('CALL_FAILED', error instanceof Error ? error.message : 'bridge call failed'));
      }
    });
  }

  on<T extends NativeEventType>(type: T, handler: (data: NativeEventData[T]) => void): () => void {
    return this.onAny((event) => {
      if (event.type === type) handler(event.data as NativeEventData[T]);
    });
  }

  onAny(handler: (event: NativeEvent) => void): () => void {
    this.listeners.add(handler);
    return () => this.listeners.delete(handler);
  }

  dispose(): void {
    for (const [, entry] of this.pending) {
      clearTimeout(entry.timer);
      entry.reject(new BridgeError('DISPOSED', 'bridge disposed'));
    }
    this.pending.clear();
    this.listeners.clear();
  }

  private settle(id: string, json: string, isError: boolean): void {
    const entry = this.pending.get(id);
    if (!entry) return;
    this.pending.delete(id);
    clearTimeout(entry.timer);
    if (isError) {
      try {
        const err = JSON.parse(json) as { code?: string; message?: string };
        entry.reject(new BridgeError(err.code ?? 'NATIVE_ERROR', err.message ?? 'native call failed'));
      } catch {
        entry.reject(new BridgeError('NATIVE_ERROR', 'native call failed'));
      }
      return;
    }
    entry.resolve(json);
  }

  private receive(json: string): void {
    let event: NativeEvent;
    try {
      event = JSON.parse(json) as NativeEvent;
    } catch {
      return;
    }
    if (!event || typeof event.type !== 'string') return;
    for (const listener of this.listeners) listener(event);
  }
}

let current: Bridge | null = null;

export function isNativeAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.LauncherNative?.call === 'function';
}

/**
 * Prefer the Android bridge. `?mock=1` (or `npm run dev` on desktop) selects
 * the mock. The mock module is imported lazily so production never pays for it.
 */
export async function initBridge(forceMock = false): Promise<Bridge> {
  if (current) return current;
  const useMock = forceMock || !isNativeAvailable();
  if (useMock) {
    const { createMockBridge } = await import('./mockBridge');
    current = createMockBridge();
  } else {
    current = new AndroidBridge(window.LauncherNative as NativeHost);
  }
  return current;
}

export function getBridge(): Bridge {
  if (!current) throw new Error('Bridge is not initialised. Call initBridge() first.');
  return current;
}
