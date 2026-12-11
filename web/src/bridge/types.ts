/**
 * Types for the Kotlin <-> TypeScript bridge. The Kotlin side lives in
 * app/src/main/java/com/aurora/launcher/bridge/LauncherBridge.kt.
 * Keep this file in sync with that dispatcher.
 */

export interface InstalledApp {
  packageName: string;
  label: string;
  activity?: string;
  system?: boolean;
}

export interface WifiConnected {
  ssid: string;
  rssi: number;
  level: number;
  linkSpeedMbps: number;
  frequency: number;
}

export interface WifiNetwork {
  ssid: string;
  bssid: string;
  rssi: number;
  level: number;
  secured: boolean;
}

export interface WifiInfo {
  supported: boolean;
  enabled: boolean;
  connected: WifiConnected | null;
  networks: WifiNetwork[];
  scanPermission: boolean;
  /** Android does not expose hotspot clients to normal apps. Always null here. */
  hotspotClients: null;
  hotspotClientsReason: string;
  reason?: string;
  androidVersion?: number;
}

export type BluetoothDeviceType = 'audio' | 'computer' | 'phone' | 'peripheral' | 'wearable' | 'other';

export interface BluetoothDeviceInfo {
  name: string;
  address: string;
  type: BluetoothDeviceType;
  connected: boolean;
  battery: number | null;
}

export interface BluetoothInfo {
  supported: boolean;
  enabled: boolean;
  devices: BluetoothDeviceInfo[];
  connectedCount: number;
  reason?: string;
  batteryReason?: string;
}

export interface LauncherNotification {
  key: string;
  packageName: string;
  appLabel: string;
  title: string;
  text: string;
  time: number;
  ongoing: boolean;
  category: string | null;
}

export interface NotificationsInfo {
  access: boolean;
  items: LauncherNotification[];
}

export interface BatteryInfo {
  level: number;
  charging: boolean;
}

export interface SystemStats {
  timestamp: number;
  uptimeMs: number;
  memUsedBytes: number;
  memTotalBytes: number;
  memAvailableBytes: number;
  lowMemory: boolean;
  javaHeapUsedBytes: number;
  pssBytes: number;
  cpuPercent: number;
  cpuCores: number;
  /** 'proc-stat' = whole device (usually blocked), 'process' = this process. */
  cpuSource: 'proc-stat' | 'process';
  rxBytesPerSec: number;
  txBytesPerSec: number;
  battery: BatteryInfo;
}

export interface RecentApp {
  packageName: string;
  label: string;
  lastUsed: number;
  totalTimeInForeground: number;
  memoryBytes: number | null;
}

export interface RecentAppsResult {
  permission: boolean;
  apps: RecentApp[];
  reason?: string;
  foreground: string | null;
  memoryReason?: string;
}

export interface HttpRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}

export interface HttpResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export interface PermissionSnapshot {
  notifications: boolean;
  usage: boolean;
  fineLocation: boolean;
  bluetoothConnect: boolean;
  nearbyWifi: boolean;
  sdk: number;
}

export type SettingsTarget =
  | 'wifi'
  | 'bluetooth'
  | 'notifications'
  | 'usage'
  | 'display'
  | 'sound'
  | 'location'
  | 'permissions'
  | 'app';

export interface BridgeResultMap {
  ping: { pong: number };
  getInstalledApps: InstalledApp[];
  getAppIcon: { icon: string | null };
  getRecentApps: RecentAppsResult;
  getSystemStats: SystemStats;
  getWifiInfo: WifiInfo;
  getBluetoothDevices: BluetoothInfo;
  getNotifications: NotificationsInfo;
  clearNotifications: { cleared: boolean };
  dismissNotification: { dismissed: boolean };
  launchApp: { launched: boolean };
  uninstallApp: { requested: boolean };
  openAppInfo: { opened: boolean };
  openSettings: { opened: boolean };
  openUrl: { opened: boolean };
  httpFetch: HttpResponse;
  storageGet: { value: string | null };
  storageSet: { saved: boolean };
  storageRemove: { removed: boolean };
  requestPermissions: { requested: number };
  getPermissions: PermissionSnapshot;
  exitLauncher: { closed: boolean };
  toast: { shown: boolean };
}

export type BridgeMethod = keyof BridgeResultMap;

export type BridgeParams = {
  ping: Record<string, never>;
  getInstalledApps: Record<string, never>;
  getAppIcon: { packageName: string };
  getRecentApps: Record<string, never>;
  getSystemStats: Record<string, never>;
  getWifiInfo: Record<string, never>;
  getBluetoothDevices: Record<string, never>;
  getNotifications: Record<string, never>;
  clearNotifications: Record<string, never>;
  dismissNotification: { key: string };
  launchApp: { packageName: string };
  uninstallApp: { packageName: string };
  openAppInfo: { packageName: string };
  openSettings: { type: SettingsTarget };
  openUrl: { url: string };
  httpFetch: { url: string; options: HttpRequestOptions };
  storageGet: { key: string };
  storageSet: { key: string; value: string };
  storageRemove: { key: string };
  requestPermissions: { permissions: string[] };
  getPermissions: Record<string, never>;
  exitLauncher: Record<string, never>;
  toast: { message: string };
};

export type NativeEventType =
  | 'packages:changed'
  | 'wifi:changed'
  | 'bluetooth:changed'
  | 'notifications:changed'
  | 'notifications:access'
  | 'battery:changed'
  | 'permission:result'
  | 'insets:changed'
  | 'memory:trim';

export interface NativeEventData {
  'packages:changed': { action?: string; packageName?: string | null };
  'wifi:changed': Record<string, never>;
  'bluetooth:changed': Record<string, never>;
  'notifications:changed': Record<string, never>;
  'notifications:access': { connected: boolean };
  'battery:changed': BatteryInfo;
  'permission:result': { name: string; granted: boolean };
  'insets:changed': { top: number; bottom: number; left: number; right: number };
  'memory:trim': { level: number };
}

export interface NativeEvent<T extends NativeEventType = NativeEventType> {
  type: T;
  data: NativeEventData[T];
}

export class BridgeError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'BridgeError';
  }
}
