import { useCallback, useEffect, useState } from 'react';
import { getBridge } from '../bridge/NativeBridge';
import type {
  BluetoothInfo,
  LauncherNotification,
  NotificationsInfo,
  PermissionSnapshot,
  WifiInfo,
} from '../bridge/types';
import { useVisibility } from './useVisibility';

interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

function useResource<T>(load: () => Promise<T>, events: string[], enabled = true): AsyncState<T> & { reload: () => void } {
  const visible = useVisibility();
  const [state, setState] = useState<AsyncState<T>>({ data: null, loading: true, error: null });
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (!enabled || !visible) return;
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: prev.data === null }));
    load()
      .then((data) => {
        if (!cancelled) setState({ data, loading: false, error: null });
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setState({
            data: null,
            loading: false,
            error: cause instanceof Error ? cause.message : 'Unavailable',
          });
        }
      });
    return () => {
      cancelled = true;
    };
    // `load` is intentionally a stable per-hook closure (see call sites).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, visible, nonce, ...events]);

  useEffect(() => {
    const bridge = getBridge();
    const unsubscribers = events.map((event) =>
      bridge.onAny((payload) => {
        if (payload.type === event) reload();
      }),
    );
    return () => unsubscribers.forEach((off) => off());
  }, [events, reload]);

  return { ...state, reload };
}

export function useWifiInfo(enabled = true) {
  const load = useCallback(() => getBridge().request('getWifiInfo', {}), []);
  return useResource<WifiInfo>(load, ['wifi:changed'], enabled);
}

export function useBluetoothInfo(enabled = true) {
  const load = useCallback(() => getBridge().request('getBluetoothDevices', {}), []);
  return useResource<BluetoothInfo>(load, ['bluetooth:changed'], enabled);
}

export function useNotifications(enabled = true) {
  const load = useCallback(() => getBridge().request('getNotifications', {}), []);
  const resource = useResource<NotificationsInfo>(load, ['notifications:changed', 'notifications:access'], enabled);
  const clear = useCallback(async () => {
    await getBridge().request('clearNotifications', {});
    resource.reload();
  }, [resource]);
  const dismiss = useCallback(
    async (key: string) => {
      await getBridge().request('dismissNotification', { key });
      resource.reload();
    },
    [resource],
  );
  return { ...resource, clear, dismiss };
}

export function usePermissions() {
  const load = useCallback(() => getBridge().request('getPermissions', {}), []);
  return useResource<PermissionSnapshot>(load, ['permission:result']);
}

export function useRecentApps(enabled: boolean) {
  const load = useCallback(() => getBridge().request('getRecentApps', {}), []);
  const resource = useResource(load, ['packages:changed'], enabled);
  return { ...resource, notifications: useNotifications(false) };
}

export type NotificationItem = LauncherNotification;
