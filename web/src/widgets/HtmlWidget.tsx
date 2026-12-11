import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getBridge } from '../bridge/NativeBridge';
import { useRuntime } from '../state/RuntimeContext';
import { useSettings } from '../store/settings';
import type { WidgetPermission } from './types';
import {
  buildSandboxDocument,
  createToken,
  isAllowed,
  validateGuestMessage,
  type ApiResultMessage,
  type LauncherApiMethod,
  type SandboxInitData,
} from './sandbox/protocol';

interface LogLine {
  level: 'log' | 'warn' | 'error';
  message: string;
  at: number;
}

function parsePermissions(raw: Record<string, string | number | boolean>, fallback: WidgetPermission[]): WidgetPermission[] {
  if (typeof raw.permissions === 'string' && raw.permissions.trim()) {
    return raw.permissions
      .split(',')
      .map((value) => value.trim())
      .filter((value): value is WidgetPermission =>
        ['system:read', 'network:fetch', 'storage', 'tick'].includes(value),
      );
  }
  return fallback;
}

/**
 * Sandboxed HTML widget. All guest API calls pass through [validateGuestMessage]
 * (token + source checks) and [isAllowed] (per-widget permissions).
 */
export function HtmlWidget({
  instanceId,
  config,
  permissions: granted,
  active,
  showConsole,
}: {
  instanceId: string;
  config: Record<string, string | number | boolean>;
  permissions: WidgetPermission[];
  active: boolean;
  showConsole: boolean;
}) {
  const runtime = useRuntime();
  const theme = useSettings((s) => resolveThemeName(s.theme));
  const html = String(config.html ?? '<p style="padding:12px">Paste HTML in the widget editor.</p>');
  const permissions = useMemo(() => parsePermissions(config, granted), [config, granted]);
  const [token] = useState(createToken);
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const tickCount = useRef(0);

  const srcdoc = useMemo(() => buildSandboxDocument(html, token, permissions), [html, token, permissions]);

  const pushLog = useCallback((level: LogLine['level'], message: string) => {
    setLogs((prev) => [...prev.slice(-49), { level, message, at: Date.now() }]);
  }, []);

  const buildData = useCallback((): SandboxInitData => {
    const stats = runtime.stats;
    const quotes = runtime.market.snapshot?.quotes ?? [];
    return {
      stats: stats
        ? {
            cpuPercent: stats.cpuPercent,
            memUsedBytes: stats.memUsedBytes,
            memTotalBytes: stats.memTotalBytes,
            rxBytesPerSec: stats.rxBytesPerSec,
            txBytesPerSec: stats.txBytesPerSec,
          }
        : null,
      market: runtime.market.snapshot
        ? {
            quotes: quotes.map((q) => ({ symbol: q.symbol, value: q.value, change: q.change, changePercent: q.changePercent })),
            stale: runtime.market.stale,
            updatedAt: runtime.market.updatedAt,
          }
        : null,
      theme,
    };
  }, [runtime.stats, runtime.market.snapshot, runtime.market.stale, runtime.market.updatedAt, theme]);

  const post = useCallback((message: ApiResultMessage | { type: string; [key: string]: unknown }) => {
    frameRef.current?.contentWindow?.postMessage({ ...message, token }, '*');
  }, [token]);

  const handleApi = useCallback(
    async (method: LauncherApiMethod, args: unknown[], id: number) => {
      if (!isAllowed(method, permissions)) {
        post({ type: 'api-result', id, ok: false, error: `Permission not granted for ${method}` });
        return;
      }
      try {
        let result: unknown = null;
        const bridge = getBridge();
        if (method === 'system.getStats') result = await bridge.request('getSystemStats', {});
        else if (method === 'system.getWifi') result = await bridge.request('getWifiInfo', {});
        else if (method === 'system.getBluetooth') result = await bridge.request('getBluetoothDevices', {});
        else if (method === 'storage.get') {
          const key = `widget.html.${instanceId}.${String(args[0] ?? '').slice(0, 80)}`;
          result = (await bridge.request('storageGet', { key })).value;
        } else if (method === 'storage.set') {
          const key = `widget.html.${instanceId}.${String(args[0] ?? '').slice(0, 80)}`;
          const value = String(args[1] ?? '').slice(0, 32_000);
          await bridge.request('storageSet', { key, value });
          result = true;
        } else if (method === 'network.fetch') {
          const url = String(args[0] ?? '');
          if (!url.startsWith('https://')) throw new Error('Only https URLs are allowed');
          const options = (args[1] ?? {}) as { method?: 'GET' | 'POST'; headers?: Record<string, string>; body?: string };
          const response = await bridge.request('httpFetch', {
            url,
            options: {
              method: options.method === 'POST' ? 'POST' : 'GET',
              headers: options.headers,
              body: options.body,
              timeoutMs: 10_000,
            },
          });
          result = { status: response.status, body: response.body.slice(0, 100_000) };
        } else if (method === 'time.now') {
          result = Date.now();
        }
        post({ type: 'api-result', id, ok: true, result });
      } catch (cause) {
        post({
          type: 'api-result',
          id,
          ok: false,
          error: cause instanceof Error ? cause.message : 'API call failed',
        });
      }
    },
    [instanceId, permissions, post],
  );

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const frame = frameRef.current;
      if (!frame || event.source !== frame.contentWindow) return;
      const result = validateGuestMessage(event.data, token);
      if (!result.ok) {
        if (result.reason !== 'not JSON') pushLog('warn', `Blocked sandbox message: ${result.reason}`);
        return;
      }
      const message = result.message;
      if (message.type === 'ready') {
        post({ type: 'init', permissions, data: buildData() });
      } else if (message.type === 'api') {
        void handleApi(message.method, message.args, message.id);
      } else if (message.type === 'log') {
        pushLog(message.level, message.message);
      } else if (message.type === 'error') {
        setError(message.message);
        pushLog('error', message.message);
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [token, permissions, buildData, handleApi, post, pushLog]);

  useEffect(() => {
    if (!active || !runtime.visible) return;
    const timer = setInterval(() => {
      tickCount.current += 1;
      post({ type: 'tick', now: Date.now() });
      if (tickCount.current % 5 === 0) post({ type: 'data', data: buildData() });
    }, 1000);
    return () => clearInterval(timer);
  }, [active, runtime.visible, post, buildData]);

  useEffect(() => {
    post({ type: 'theme', theme });
  }, [theme, post]);

  return (
    <div className="html-widget">
      <iframe
        ref={frameRef}
        title="HTML widget"
        className="html-widget__frame"
        sandbox="allow-scripts"
        srcDoc={srcdoc}
        referrerPolicy="no-referrer"
      />
      {error ? <div className="html-widget__error" role="alert">Widget error: {error}</div> : null}
      {showConsole ? (
        <div className="html-widget__console" aria-live="polite">
          <div className="html-widget__console-head">
            <span>Console</span>
            <button type="button" onClick={() => { setLogs([]); setError(null); }}>Clear</button>
          </div>
          {logs.length === 0 ? (
            <p className="html-widget__console-empty">No messages yet. Use console.log() in the widget.</p>
          ) : (
            logs.map((line, index) => (
              <p key={`${line.at}-${index}`} className={`html-widget__log html-widget__log--${line.level}`}>
                {line.message}
              </p>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}

function resolveThemeName(mode: 'dark' | 'light' | 'auto'): 'dark' | 'light' {
  if (mode !== 'auto') return mode;
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}
