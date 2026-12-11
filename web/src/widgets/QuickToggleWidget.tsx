import { getBridge } from '../bridge/NativeBridge';
import { useBluetoothInfo, useWifiInfo } from '../hooks/useDeviceState';
import type { WidgetDefinition } from './types';

function Toggle({
  label,
  state,
  detail,
  onOpen,
}: {
  label: string;
  state: 'on' | 'off' | 'unknown';
  detail?: string;
  onOpen: () => void;
}) {
  return (
    <button type="button" className="widget-toggle" onClick={onOpen} aria-label={`${label}: ${state}. Open settings`}>
      <span className={`widget-toggle__dot widget-toggle__dot--${state}`} aria-hidden="true" />
      <span className="widget-toggle__text">
        <strong>{label}</strong>
        <em>{detail ?? state}</em>
      </span>
    </button>
  );
}

function QuickToggleWidget() {
  const wifi = useWifiInfo();
  const bluetooth = useBluetoothInfo();
  const open = (type: 'wifi' | 'bluetooth') => {
    void getBridge().request('openSettings', { type }).catch(() => undefined);
  };

  return (
    <div className="widget-toggles">
      <Toggle
        label="Wi-Fi"
        state={wifi.data ? (wifi.data.enabled ? 'on' : 'off') : 'unknown'}
        detail={wifi.data?.connected?.ssid ?? (wifi.data?.enabled ? 'Not connected' : undefined)}
        onOpen={() => open('wifi')}
      />
      <Toggle
        label="Bluetooth"
        state={bluetooth.data ? (bluetooth.data.enabled ? 'on' : 'off') : 'unknown'}
        detail={bluetooth.data ? `${bluetooth.data.connectedCount} connected` : undefined}
        onOpen={() => open('bluetooth')}
      />
      <Toggle label="More settings" state="unknown" detail="System settings" onOpen={() => open('wifi')} />
    </div>
  );
}

export const quickToggleWidget: WidgetDefinition = {
  id: 'quick-toggle',
  type: 'toggle',
  title: 'Quick toggles',
  description: 'Wi-Fi and Bluetooth status. Android does not let a launcher flip radios directly, so taps open the system panel.',
  size: { w: 2, h: 1 },
  permissions: [],
  settingsSchema: [],
  defaultConfig: {},
  component: QuickToggleWidget,
};
