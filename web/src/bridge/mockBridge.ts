import type {
  BluetoothInfo,
  BridgeMethod,
  BridgeParams,
  BridgeResultMap,
  HttpResponse,
  InstalledApp,
  NativeEvent,
  NativeEventData,
  NativeEventType,
  NotificationsInfo,
  RecentAppsResult,
  SystemStats,
  WifiInfo,
} from './types';
import { BridgeError } from './types';
import type { Bridge } from './NativeBridge';
import { mockIcon } from './icons';

const MOCK_APPS: InstalledApp[] = [
  { packageName: 'com.android.chrome', label: 'Chrome', system: false },
  { packageName: 'com.google.android.gm', label: 'Gmail', system: false },
  { packageName: 'com.google.android.apps.maps', label: 'Maps', system: false },
  { packageName: 'com.google.android.youtube', label: 'YouTube', system: false },
  { packageName: 'com.spotify.music', label: 'Spotify', system: false },
  { packageName: 'com.whatsapp', label: 'WhatsApp', system: false },
  { packageName: 'com.instagram.android', label: 'Instagram', system: false },
  { packageName: 'com.android.camera', label: 'Camera', system: true },
  { packageName: 'com.google.android.apps.photos', label: 'Photos', system: false },
  { packageName: 'com.android.settings', label: 'Settings', system: true },
  { packageName: 'com.google.android.dialer', label: 'Phone', system: true },
  { packageName: 'com.google.android.apps.messaging', label: 'Messages', system: true },
  { packageName: 'com.google.android.calendar', label: 'Calendar', system: false },
  { packageName: 'com.google.android.keep', label: 'Keep Notes', system: false },
  { packageName: 'com.google.android.apps.docs', label: 'Drive', system: false },
  { packageName: 'com.google.android.apps.podcasts', label: 'Podcasts', system: false },
  { packageName: 'com.android.deskclock', label: 'Clock', system: true },
  { packageName: 'com.google.android.apps.wallet', label: 'Wallet', system: false },
  { packageName: 'org.mozilla.firefox', label: 'Firefox', system: false },
  { packageName: 'com.microsoft.teams', label: 'Teams', system: false },
];

const MOCK_NOTIFICATIONS: NotificationsInfo = {
  access: true,
  items: [
    {
      key: 'mock:1',
      packageName: 'com.google.android.gm',
      appLabel: 'Gmail',
      title: 'Priya Raman',
      text: 'Design review moved to 4:30 pm. Slides are in Drive.',
      time: Date.now() - 1000 * 60 * 3,
      ongoing: false,
      category: 'email',
    },
    {
      key: 'mock:2',
      packageName: 'com.whatsapp',
      appLabel: 'WhatsApp',
      title: 'Team Nimbus',
      text: 'Arjun: The build is green on Pixel 6a.',
      time: Date.now() - 1000 * 60 * 11,
      ongoing: false,
      category: 'msg',
    },
    {
      key: 'mock:3',
      packageName: 'com.spotify.music',
      appLabel: 'Spotify',
      title: 'Now playing',
      text: 'Night Drive — Kavinsky',
      time: Date.now() - 1000 * 60 * 22,
      ongoing: true,
      category: 'transport',
    },
    {
      key: 'mock:4',
      packageName: 'com.android.settings',
      appLabel: 'Settings',
      title: 'Battery saver is on',
      text: 'Background activity is restricted below 15%.',
      time: Date.now() - 1000 * 60 * 40,
      ongoing: true,
      category: 'sys',
    },
  ],
};

const MOCK_WIFI: WifiInfo = {
  supported: true,
  enabled: true,
  connected: { ssid: 'Nimbus-5G', rssi: -54, level: 3, linkSpeedMbps: 433, frequency: 5180 },
  networks: [
    { ssid: 'Nimbus-5G', bssid: 'aa:bb:cc:00:01', rssi: -54, level: 3, secured: true },
    { ssid: 'Nimbus-2.4G', bssid: 'aa:bb:cc:00:02', rssi: -63, level: 2, secured: true },
    { ssid: 'Cafe_Aurora', bssid: 'aa:bb:cc:00:03', rssi: -71, level: 2, secured: false },
    { ssid: 'Neighbour_5G', bssid: 'aa:bb:cc:00:04', rssi: -82, level: 1, secured: true },
  ],
  scanPermission: true,
  hotspotClients: null,
  hotspotClientsReason: 'Android does not expose tethered clients to normal apps since Android 9.',
  androidVersion: 34,
};

const MOCK_BLUETOOTH: BluetoothInfo = {
  supported: true,
  enabled: true,
  connectedCount: 2,
  devices: [
    { name: 'Pixel Buds Pro', address: 'AA:BB:CC:11:22', type: 'audio', connected: true, battery: null },
    { name: 'MX Keys Mini', address: 'AA:BB:CC:33:44', type: 'peripheral', connected: true, battery: null },
    { name: 'Car audio', address: 'AA:BB:CC:55:66', type: 'audio', connected: false, battery: null },
  ],
  batteryReason: 'Bluetooth device battery is not exposed publicly on Android',
};

/** Mock stats use real browser memory/timing where available, simulated otherwise. */
class MockStats {
  private start = performance.now();
  private lastCpuUsage = 0;
  private lastRx = 48_000_000;
  private lastTx = 12_000_000;
  private lastAt = this.start;

  read(): SystemStats {
    const now = performance.now();
    const nav = performance as Performance & { memory?: { usedJSHeapSize: number; totalJSHeapSize: number } };
    const heap = nav.memory?.usedJSHeapSize ?? 62 * 1024 * 1024;
    const total = 4 * 1024 * 1024 * 1024;
    const used = 2.1 * 1024 * 1024 * 1024 + heap * 0.4;
    const targetCpu = 8 + Math.abs(Math.sin(now / 9000)) * 22;
    this.lastCpuUsage = this.lastCpuUsage * 0.7 + targetCpu * 0.3;

    const dt = Math.max(0.25, (now - this.lastAt) / 1000);
    const rx = this.lastRx + dt * (180_000 + Math.abs(Math.sin(now / 4000)) * 640_000);
    const tx = this.lastTx + dt * (24_000 + Math.abs(Math.cos(now / 6000)) * 96_000);
    const rxRate = (rx - this.lastRx) / dt;
    const txRate = (tx - this.lastTx) / dt;
    this.lastRx = rx;
    this.lastTx = tx;
    this.lastAt = now;

    return {
      timestamp: Date.now(),
      uptimeMs: now - this.start,
      memUsedBytes: used,
      memTotalBytes: total,
      memAvailableBytes: total - used,
      lowMemory: false,
      javaHeapUsedBytes: heap,
      pssBytes: heap * 0.9,
      cpuPercent: Math.round(this.lastCpuUsage * 10) / 10,
      cpuCores: navigator.hardwareConcurrency || 8,
      cpuSource: 'process',
      rxBytesPerSec: Math.round(rxRate),
      txBytesPerSec: Math.round(txRate),
      battery: { level: 76, charging: false },
    };
  }
}

export function createMockBridge(): Bridge {
  const listeners = new Set<(event: NativeEvent) => void>();
  const stats = new MockStats();
  const storage = new Map<string, string>();
  const notifications: NotificationsInfo = {
    access: true,
    items: MOCK_NOTIFICATIONS.items.map((item) => ({ ...item })),
  };
  const recent: RecentAppsResult = {
    permission: true,
    foreground: 'com.android.chrome',
    apps: [
      { packageName: 'com.android.chrome', label: 'Chrome', lastUsed: Date.now() - 60_000, totalTimeInForeground: 1_320_000, memoryBytes: null },
      { packageName: 'com.whatsapp', label: 'WhatsApp', lastUsed: Date.now() - 240_000, totalTimeInForeground: 860_000, memoryBytes: null },
      { packageName: 'com.google.android.gm', label: 'Gmail', lastUsed: Date.now() - 900_000, totalTimeInForeground: 410_000, memoryBytes: null },
      { packageName: 'com.spotify.music', label: 'Spotify', lastUsed: Date.now() - 1_500_000, totalTimeInForeground: 2_700_000, memoryBytes: null },
      { packageName: 'com.google.android.apps.maps', label: 'Maps', lastUsed: Date.now() - 3_600_000, totalTimeInForeground: 540_000, memoryBytes: null },
      { packageName: 'com.android.camera', label: 'Camera', lastUsed: Date.now() - 7_200_000, totalTimeInForeground: 150_000, memoryBytes: null },
    ],
    memoryReason: 'Per-app memory is hidden from normal apps on modern Android',
  };

  const respond = <M extends BridgeMethod>(method: M, params: BridgeParams[M]): BridgeResultMap[M] => {
    switch (method) {
      case 'ping':
        return { pong: Date.now() } as BridgeResultMap[M];
      case 'getInstalledApps':
        return MOCK_APPS.map((app) => ({ ...app })) as BridgeResultMap[M];
      case 'getAppIcon': {
        const pkg = (params as BridgeParams['getAppIcon']).packageName;
        const app = MOCK_APPS.find((candidate) => candidate.packageName === pkg);
        return { icon: app ? mockIcon(app.label) : null } as BridgeResultMap[M];
      }
      case 'getRecentApps':
        return structuredClone(recent) as BridgeResultMap[M];
      case 'getSystemStats':
        return stats.read() as BridgeResultMap[M];
      case 'getWifiInfo':
        return structuredClone(MOCK_WIFI) as BridgeResultMap[M];
      case 'getBluetoothDevices':
        return structuredClone(MOCK_BLUETOOTH) as BridgeResultMap[M];
      case 'getNotifications':
        return structuredClone(notifications) as BridgeResultMap[M];
      case 'clearNotifications':
        notifications.items = [];
        emit('notifications:changed', {} as NativeEventData['notifications:changed']);
        return { cleared: true } as BridgeResultMap[M];
      case 'dismissNotification': {
        const key = (params as BridgeParams['dismissNotification']).key;
        notifications.items = notifications.items.filter((item) => item.key !== key);
        emit('notifications:changed', {} as NativeEventData['notifications:changed']);
        return { dismissed: true } as BridgeResultMap[M];
      }
      case 'launchApp': {
        const pkg = (params as BridgeParams['launchApp']).packageName;
        const app = MOCK_APPS.find((candidate) => candidate.packageName === pkg);
        if (!app) throw new BridgeError('NOT_FOUND', `No launch intent for ${pkg}`);
        recent.apps = [
          { packageName: app.packageName, label: app.label, lastUsed: Date.now(), totalTimeInForeground: 60_000, memoryBytes: null },
          ...recent.apps.filter((item) => item.packageName !== app.packageName),
        ].slice(0, 12);
        recent.foreground = app.packageName;
        return { launched: true } as BridgeResultMap[M];
      }
      case 'uninstallApp':
        return { requested: true } as BridgeResultMap[M];
      case 'openAppInfo':
      case 'openSettings':
      case 'openUrl':
        return { opened: true } as BridgeResultMap[M];
      case 'httpFetch': {
        const request = params as BridgeParams['httpFetch'];
        return httpFetch(request) as unknown as BridgeResultMap[M];
      }
      case 'storageGet':
        return { value: storage.get((params as BridgeParams['storageGet']).key) ?? null } as BridgeResultMap[M];
      case 'storageSet': {
        const p = params as BridgeParams['storageSet'];
        storage.set(p.key, p.value);
        return { saved: true } as BridgeResultMap[M];
      }
      case 'storageRemove':
        storage.delete((params as BridgeParams['storageRemove']).key);
        return { removed: true } as BridgeResultMap[M];
      case 'requestPermissions':
        return { requested: (params as BridgeParams['requestPermissions']).permissions.length } as BridgeResultMap[M];
      case 'getPermissions':
        return {
          notifications: true,
          usage: true,
          fineLocation: true,
          bluetoothConnect: true,
          nearbyWifi: true,
          sdk: 34,
        } as BridgeResultMap[M];
      case 'exitLauncher':
        return { closed: true } as BridgeResultMap[M];
      case 'toast':
        return { shown: true } as BridgeResultMap[M];
      default:
        throw new BridgeError('UNKNOWN_METHOD', `Mock has no method ${String(method)}`);
    }
  };

  const emit = <T extends NativeEventType>(type: T, data: NativeEventData[T]): void => {
    for (const listener of listeners) listener({ type, data } as NativeEvent);
  };

  return {
    isMock: true,
    request: async (method, params) => {
      // Small latency so loading states are exercised in desktop development.
      await new Promise((resolve) => setTimeout(resolve, 40));
      return respond(method, params);
    },
    on: (type, handler) => {
      const listener = (event: NativeEvent) => {
        if (event.type === type) handler(event.data as NativeEventData[typeof type]);
      };
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    onAny: (handler) => {
      listeners.add(handler);
      return () => listeners.delete(handler);
    },
    dispose: () => {
      listeners.clear();
    },
  };
}

/** Simulated network fetch for mock mode. Only https is accepted, like native. */
async function httpFetch(request: { url: string; options?: { headers?: Record<string, string>; method?: string } }): Promise<HttpResponse> {
  let url: URL;
  try {
    url = new URL(request.url);
  } catch {
    throw new BridgeError('BAD_URL', 'Invalid URL');
  }
  if (url.protocol !== 'https:') throw new BridgeError('BAD_URL', 'Only https URLs are allowed');
  const delay = 80 + Math.random() * 120;
  await new Promise((resolve) => setTimeout(resolve, delay));
  // Deterministic demo payload for the mock market provider endpoint.
  const body = JSON.stringify({
    quotes: [
      { symbol: 'NIFTY 50', value: 24871.4, change: 132.6, changePercent: 0.54 },
      { symbol: 'SENSEX', value: 81432.71, change: -212.3, changePercent: -0.26 },
      { symbol: 'INDIA VIX', value: 12.94, change: 0.31, changePercent: 2.45 },
    ],
    headlines: [
      { id: 'h1', title: 'RBI holds repo rate, signals inflation comfort', source: 'Mock Wire', url: 'https://example.com/rbi', region: 'IN' },
    ],
  });
  return { status: 200, headers: { 'content-type': 'application/json' }, body };
}
