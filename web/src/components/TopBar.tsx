import { useEffect, useRef, type ReactNode } from 'react';
import { getBridge } from '../bridge/NativeBridge';
import type { BluetoothDeviceType, LauncherNotification } from '../bridge/types';
import { useHover } from '../hooks/useHover';
import { useNow } from '../hooks/useNow';
import { useBluetoothInfo, useNotifications, useWifiInfo } from '../hooks/useDeviceState';
import { useSettings } from '../store/settings';
import { useApps } from '../store/apps';
import { useUi, type Overlay } from '../store/ui';
import { Popover } from './Popover';
import { SignalIcon } from './SignalIcon';

const BT_ICONS: Record<BluetoothDeviceType, string> = {
  audio: '🎧',
  computer: '💻',
  phone: '📱',
  peripheral: '⌨️',
  wearable: '⌚',
  other: '◈',
};

function StatusItem({
  id,
  label,
  summary,
  badge,
  children,
}: {
  id: Exclude<Overlay, null>;
  label: string;
  summary: ReactNode;
  badge?: number;
  children: ReactNode;
}) {
  const { open, setOpen, show, triggerProps, contentProps } = useHover();
  const overlay = useUi((state) => state.overlay);
  const setOverlay = useUi((state) => state.setOverlay);
  const expanded = open || overlay === id;
  // Closing returns focus to the trigger; do not immediately re-open on that focus.
  const closedAt = useRef(0);

  const close = () => {
    closedAt.current = Date.now();
    setOpen(false);
    if (useUi.getState().overlay === id) setOverlay(null);
  };

  useEffect(() => {
    if (overlay !== null && overlay !== id) setOpen(false);
  }, [overlay, id, setOpen]);

  return (
    <div
      className="status-item"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) close();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && expanded) {
          event.stopPropagation();
          close();
        }
      }}
    >
      <button
        type="button"
        className="status-item__trigger"
        data-popover-trigger
        aria-haspopup="dialog"
        aria-expanded={expanded}
        aria-label={`${label}: ${typeof summary === 'string' ? summary : ''}`}
        {...triggerProps}
        onFocus={() => {
          if (Date.now() - closedAt.current > 400) show();
        }}
        onClick={() => {
          // Hover may already have opened it; a click pins it instead of closing.
          setOpen(true);
          setOverlay(id);
        }}
      >
        {summary}
        {badge !== undefined && badge > 0 ? <span className="status-badge">{badge > 99 ? '99+' : badge}</span> : null}
      </button>
      <Popover open={expanded} onClose={close} label={label} className="popover--status" {...contentProps}>
        {children}
      </Popover>
    </div>
  );
}

function WifiStatus() {
  const wifi = useWifiInfo();
  const info = wifi.data;
  const level = info?.connected?.level ?? 0;
  const ssid = info?.connected?.ssid ?? (info?.enabled ? 'No network' : 'Wi-Fi off');
  if (wifi.error) {
    return (
      <StatusItem id="wifi" label="Wi-Fi" summary={<span className="status-text">Wi-Fi unavailable</span>}>
        <p className="popover__muted">Wi-Fi state could not be read: {wifi.error}</p>
      </StatusItem>
    );
  }
  return (
    <StatusItem
      id="wifi"
      label="Wi-Fi"
      summary={
        <>
          <SignalIcon level={level} label="Wi-Fi signal" />
          <span className="status-text">{ssid}</span>
          <span className="status-sub" title="Clients connected to this phone's hotspot are not visible to apps">
            · clients {info?.hotspotClients === null ? 'n/a' : '—'}
          </span>
        </>
      }
    >
      <header className="popover__head">
        <h2>Wi-Fi</h2>
        <button type="button" className="link-button" onClick={() => void getBridge().request('openSettings', { type: 'wifi' })}>
          Settings
        </button>
      </header>
      {!info ? <p className="popover__muted">Reading Wi-Fi…</p> : null}
      {info ? (
        <>
          <p className="popover__muted">
            {info.connected ? `Connected to ${info.connected.ssid} · ${info.connected.linkSpeedMbps} Mbps` : info.reason ?? 'Not connected'}
          </p>
          <ul className="popover__list" role="list">
            {info.networks.length === 0 ? (
              <li className="popover__muted">
                {info.scanPermission
                  ? 'No scan results. Turn on Wi-Fi or scan again.'
                  : 'Network scan needs location permission. Grant it in Permissions.'}
              </li>
            ) : (
              info.networks.map((network) => (
                <li key={network.bssid + network.ssid} className="network-row">
                  <SignalIcon level={network.level} label={`${network.ssid} signal`} />
                  <span className="network-row__name">{network.ssid}</span>
                  <span className={`chip ${network.secured ? '' : 'chip--warn'}`}>
                    {network.secured ? 'Secured' : 'Open'}
                  </span>
                </li>
              ))
            )}
          </ul>
          <div className="notice">
            <strong>Hotspot clients: unavailable.</strong>
            <p>{info.hotspotClientsReason}</p>
          </div>
        </>
      ) : null}
    </StatusItem>
  );
}

function BluetoothStatus() {
  const bt = useBluetoothInfo();
  const info = bt.data;
  return (
    <StatusItem
      id="bluetooth"
      label="Bluetooth"
      summary={
        <>
          <span className={`glyph ${info?.enabled ? 'glyph--on' : ''}`} aria-hidden="true">
            ᛒ
          </span>
          <span className="status-text">{info ? `${info.connectedCount} device${info.connectedCount === 1 ? '' : 's'}` : 'Bluetooth'}</span>
        </>
      }
    >
      <header className="popover__head">
        <h2>Bluetooth</h2>
        <button type="button" className="link-button" onClick={() => void getBridge().request('openSettings', { type: 'bluetooth' })}>
          Settings
        </button>
      </header>
      {!info ? <p className="popover__muted">Reading Bluetooth…</p> : (
        <>
          {info.reason ? <p className="popover__muted">{info.reason}</p> : null}
          <ul className="popover__list" role="list">
            {info.devices.length === 0 ? (
              <li className="popover__muted">{info.enabled ? 'No paired devices.' : 'Bluetooth is off.'}</li>
            ) : (
              info.devices.map((device) => (
                <li key={device.address} className="bt-row">
                  <span aria-hidden="true">{BT_ICONS[device.type]}</span>
                  <span className="bt-row__name">{device.name}</span>
                  <span className={`chip ${device.connected ? 'chip--ok' : ''}`}>
                    {device.connected ? 'Connected' : 'Paired'}
                  </span>
                  <span className="bt-row__battery" title={info.batteryReason}>
                    {device.battery === null ? '—' : `${device.battery}%`}
                  </span>
                </li>
              ))
            )}
          </ul>
          <p className="popover__fineprint">{info.batteryReason}</p>
        </>
      )}
    </StatusItem>
  );
}

function NotificationIcon({ packageName }: { packageName: string }) {
  const icon = useApps((state) => state.icons[packageName]);
  const loadIcon = useApps((state) => state.loadIcon);
  useEffect(() => {
    if (icon === undefined) void loadIcon(packageName);
  }, [icon, loadIcon, packageName]);
  return icon ? <img src={icon} alt="" className="app-avatar" width={24} height={24} /> : <span className="app-avatar app-avatar--fallback" aria-hidden="true" />;
}

function timeAgo(timestamp: number): string {
  const minutes = Math.max(0, Math.round((Date.now() - timestamp) / 60_000));
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

function AlertsStatus() {
  const notifications = useNotifications();
  const items: LauncherNotification[] = notifications.data?.items ?? [];
  const access = notifications.data?.access ?? false;
  return (
    <StatusItem id="alerts" label="Notifications" badge={items.length} summary={<span className="glyph" aria-hidden="true">◔</span>}>
      <header className="popover__head">
        <h2>Alerts</h2>
        <div className="popover__actions">
          <button type="button" className="link-button" onClick={() => void notifications.clear()} disabled={items.length === 0}>
            Clear all
          </button>
          <button
            type="button"
            className="link-button"
            onClick={() => void getBridge().request('openSettings', { type: 'notifications' })}
          >
            Access
          </button>
        </div>
      </header>
      {!access ? (
        <div className="notice">
          <strong>Notification access is off.</strong>
          <p>Enable Aurora in notification access to show alerts here.</p>
          <button
            type="button"
            className="button button--small"
            onClick={() => void getBridge().request('openSettings', { type: 'notifications' })}
          >
            Open access settings
          </button>
        </div>
      ) : items.length === 0 ? (
        <p className="popover__muted">No notifications.</p>
      ) : (
        <ul className="popover__list" role="list">
          {items.map((item) => (
            <li key={item.key} className="alert-row">
              <NotificationIcon packageName={item.packageName} />
              <div className="alert-row__body">
                <div className="alert-row__top">
                  <span className="alert-row__app">{item.appLabel}</span>
                  <time dateTime={new Date(item.time).toISOString()}>{timeAgo(item.time)}</time>
                </div>
                <strong>{item.title || item.appLabel}</strong>
                <p>{item.text}</p>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label={`Dismiss ${item.appLabel} notification`}
                onClick={() => void notifications.dismiss(item.key)}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </StatusItem>
  );
}

function ClockStatus() {
  const now = useNow(1000);
  const settings = useSettings();
  const time = now.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    ...(settings.showSeconds ? { second: '2-digit' } : {}),
    hour12: !settings.use24Hour,
  });
  const date = now.toLocaleDateString(undefined, { weekday: 'short', day: '2-digit', month: 'short' });
  return (
    <div className="clock" aria-label={`${date}, ${time}`}>
      <span className="clock__time">{time}</span>
      <span className="clock__date">{date}</span>
    </div>
  );
}

export function TopBar() {
  return (
    <header className="topbar glass" aria-label="Device status">
      <div className="topbar__left">
        <WifiStatus />
        <BluetoothStatus />
        <AlertsStatus />
      </div>
      <div className="topbar__right">
        <ClockStatus />
      </div>
    </header>
  );
}

export type { LauncherNotification };
