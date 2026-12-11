import { useEffect, useRef, useState } from 'react';
import { getBridge } from '../bridge/NativeBridge';
import { usePermissions } from '../hooks/useDeviceState';
import { sanitizeLayout, useLayout } from '../store/layout';
import {
  DEFAULT_SETTINGS,
  resolveTheme,
  THEME_PRESETS,
  themeAccent,
  useSettings,
  type Settings,
} from '../store/settings';
import { useUi } from '../store/ui';
import { useWidgets } from '../store/widgets';
import { WALLPAPER_FOR_THEME, WALLPAPER_PRESETS } from './Wallpaper';

const ANIMATION_LABELS: Record<string, string> = { '0': 'Off', '0.5': 'Fast', '1': 'Normal', '1.5': 'Slow' };

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="settings-row">
      <span className="settings-row__text">
        <span>{label}</span>
        {hint ? <em>{hint}</em> : null}
      </span>
      {children}
    </label>
  );
}

export function SettingsPanel() {
  const open = useUi((state) => state.settingsOpen);
  const setOpen = useUi((state) => state.setSettingsOpen);
  const toast = useUi((state) => state.toast);
  const settings = useSettings();
  const patch = useSettings((state) => state.patch);
  const resetSettings = useSettings((state) => state.reset);
  const layout = useLayout();
  const widgets = useWidgets((state) => state.instances);
  const permissions = usePermissions();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [shortcutLabel, setShortcutLabel] = useState('');
  const [shortcutUrl, setShortcutUrl] = useState('');
  const [shortcutSettings, setShortcutSettings] = useState('app');
  const [tab, setTab] = useState<'appearance' | 'market' | 'permissions' | 'layout' | 'shortcuts'>('appearance');
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', handler);
    panelRef.current?.querySelector<HTMLElement>('button, input, select')?.focus({ preventScroll: true });
    return () => document.removeEventListener('keydown', handler);
  }, [open, setOpen]);

  if (!open) return null;

  const requestPermissions = async (list: string[]) => {
    try {
      await getBridge().request('requestPermissions', { permissions: list });
      toast('Permission request sent');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not request permission');
    }
  };

  const exportAll = () => {
    const payload = {
      format: 'aurora-launcher-export',
      version: 2,
      exportedAt: new Date().toISOString(),
      settings,
      layout: { version: layout.version, pages: layout.pages, dock: layout.dock, hidden: layout.hidden, seeded: layout.seeded },
      widgets,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'aurora-layout.json';
    anchor.click();
    URL.revokeObjectURL(url);
    toast('Layout exported as JSON');
  };

  const importAll = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { layout?: unknown; widgets?: unknown };
      if (parsed.layout) layout.replace(sanitizeLayout(parsed.layout));
      if (Array.isArray(parsed.widgets)) {
        for (const instance of parsed.widgets) {
          if (instance && typeof instance === 'object' && typeof (instance as { id?: unknown }).id === 'string') {
            useWidgets.getState().importInstance(instance as Parameters<ReturnType<typeof useWidgets.getState>['importInstance']>[0]);
          }
        }
      }
      toast('Layout imported');
    } catch {
      toast('Import failed: not a valid Aurora layout file');
    }
  };

  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => patch({ [key]: value } as Partial<Settings>);

  return (
    <div className="sheet-backdrop" onPointerDown={(event) => {
      if (event.target === event.currentTarget) setOpen(false);
    }}>
      <aside ref={panelRef} className="settings glass" role="dialog" aria-modal="true" aria-label="Launcher settings">
        <header className="settings__head">
          <h2>Settings</h2>
          <button type="button" className="icon-button" aria-label="Close settings" onClick={() => setOpen(false)}>✕</button>
        </header>
        <div className="settings__tabs" role="tablist" aria-label="Settings sections">
          {(['appearance', 'market', 'permissions', 'layout', 'shortcuts'] as const).map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={tab === name}
              className={tab === name ? 'is-active' : ''}
              onClick={() => setTab(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="settings__body">
          {tab === 'appearance' ? (
            <>
              <div className="settings-row settings-row--stack">
                <span className="settings-row__text">
                  <span>Theme</span>
                  <em>Picking a theme also sets its accent colour</em>
                </span>
                <div className="theme-grid" role="radiogroup" aria-label="Theme">
                  {THEME_PRESETS.map((preset) => {
                    const active = settings.theme === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        aria-label={`${preset.label}: ${preset.hint}`}
                        className={`theme-card ${active ? 'is-active' : ''}`}
                        onClick={() =>
                          patch({
                            theme: preset.id,
                            accent: themeAccent(preset.id),
                            // Keep a custom image; otherwise follow the theme's gradient.
                            ...(settings.wallpaperKind === 'gradient'
                              ? { wallpaperValue: WALLPAPER_FOR_THEME[resolveTheme(preset.id)] }
                              : {}),
                          })
                        }
                      >
                        <span className={`theme-swatch theme-swatch--${preset.id}`} aria-hidden="true" />
                        <span className="theme-card__label">{preset.label}</span>
                        <span className="theme-card__hint">{preset.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <Row label="Accent colour">
                <input type="color" value={settings.accent} onChange={(event) => set('accent', event.target.value)} />
              </Row>
              <Row label="Wallpaper" hint="Gradient preset">
                <select value={settings.wallpaperValue} disabled={settings.wallpaperKind === 'image'} onChange={(event) => set('wallpaperValue', event.target.value)}>
                  {WALLPAPER_PRESETS.map((preset) => <option key={preset} value={preset}>{preset}</option>)}
                </select>
              </Row>
              <Row label="Wallpaper image URL" hint="HTTPS only; leave blank for gradient">
                <input
                  type="url"
                  inputMode="url"
                  placeholder="https://…"
                  value={settings.wallpaperKind === 'image' ? settings.wallpaperValue : ''}
                  onChange={(event) => {
                    const url = event.target.value;
                    patch({ wallpaperKind: url ? 'image' : 'gradient', wallpaperValue: url || 'aurora' });
                  }}
                />
              </Row>
              <Row label="Glass blur" hint={`${settings.blur}px`}>
                <input type="range" min={0} max={32} value={settings.blur} onChange={(event) => set('blur', Number(event.target.value))} />
              </Row>
              <Row label="Icon size" hint={`${settings.iconSize}px`}>
                <input type="range" min={40} max={76} value={settings.iconSize} onChange={(event) => set('iconSize', Number(event.target.value))} />
              </Row>
              <Row label="Grid width" hint={`${settings.gridWidth}%`}>
                <input type="range" min={40} max={100} value={settings.gridWidth} onChange={(event) => set('gridWidth', Number(event.target.value))} />
              </Row>
              <Row label="Grid columns">
                <input type="number" min={3} max={8} value={settings.gridCols} onChange={(event) => set('gridCols', Number(event.target.value) || 5)} />
              </Row>
              <Row label="Grid rows">
                <input type="number" min={2} max={7} value={settings.gridRows} onChange={(event) => set('gridRows', Number(event.target.value) || 4)} />
              </Row>
              <Row label="Grid width (px)" hint={settings.gridWidthPx ? `${settings.gridWidthPx}px` : 'Auto'}>
                <input type="number" min={0} max={4000} value={settings.gridWidthPx} onChange={(event) => set('gridWidthPx', Number(event.target.value) || 0)} />
              </Row>
              <Row label="Grid height (px)" hint={settings.gridHeightPx ? `${settings.gridHeightPx}px` : 'Auto'}>
                <input type="number" min={0} max={4000} value={settings.gridHeightPx} onChange={(event) => set('gridHeightPx', Number(event.target.value) || 0)} />
              </Row>
              <Row label="Animation speed" hint={ANIMATION_LABELS[String(settings.animationSpeed)] ?? 'Custom'}>
                <select value={String(settings.animationSpeed)} onChange={(event) => set('animationSpeed', Number(event.target.value))}>
                  {Object.entries(ANIMATION_LABELS).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                </select>
              </Row>
              <Row label="Banner position">
                <select value={settings.bannerPosition} onChange={(event) => set('bannerPosition', event.target.value as Settings['bannerPosition'])}>
                  <option value="top">Below status bar</option>
                  <option value="bottom">Above bottom bar</option>
                  <option value="hidden">Hidden</option>
                </select>
              </Row>
              <Row label="24-hour clock">
                <input type="checkbox" checked={settings.use24Hour} onChange={(event) => set('use24Hour', event.target.checked)} />
              </Row>
              <Row label="Show seconds">
                <input type="checkbox" checked={settings.showSeconds} onChange={(event) => set('showSeconds', event.target.checked)} />
              </Row>
              <Row label="Reduce motion" hint="Also follows the system setting">
                <input type="checkbox" checked={settings.reduceMotion} onChange={(event) => set('reduceMotion', event.target.checked)} />
              </Row>
              <Row label="Haptic feedback" hint="Vibrate on launches and actions">
                <input type="checkbox" checked={settings.haptics} onChange={(event) => set('haptics', event.target.checked)} />
              </Row>
              <Row label="Sound effects" hint="Short beeps for actions">
                <input type="checkbox" checked={settings.sounds} onChange={(event) => set('sounds', event.target.checked)} />
              </Row>
            </>
          ) : null}

          {tab === 'market' ? (
            <>
              <Row label="Provider" hint="Mock is demo data. Native uses the Kotlin bridge (CORS-free).">
                <select value={settings.marketProvider} onChange={(event) => set('marketProvider', event.target.value as Settings['marketProvider'])}>
                  <option value="mock">Mock (demo)</option>
                  <option value="native">HTTPS endpoint</option>
                </select>
              </Row>
              <Row label="Endpoint" hint="Must return { quotes[], headlines[] } (see README)">
                <input
                  type="url"
                  placeholder="https://api.example.com/market"
                  value={settings.marketEndpoint}
                  onChange={(event) => set('marketEndpoint', event.target.value)}
                />
              </Row>
              <Row label="API key" hint="Sent as Authorization: Bearer">
                <input
                  type="password"
                  value={settings.marketApiKey}
                  onChange={(event) => set('marketApiKey', event.target.value)}
                  autoComplete="off"
                />
              </Row>
              <Row label="Refresh interval" hint={`${Math.round(settings.refreshIntervalMs / 1000)} s`}>
                <input
                  type="range"
                  min={5}
                  max={60}
                  step={5}
                  value={Math.round(settings.refreshIntervalMs / 1000)}
                  onChange={(event) => set('refreshIntervalMs', Number(event.target.value) * 1000)}
                />
              </Row>
              <Row label="Update endpoint" hint="JSON { version, url }">
                <input
                  type="url"
                  placeholder="https://example.com/aurora/version.json"
                  value={settings.updateEndpoint}
                  onChange={(event) => set('updateEndpoint', event.target.value)}
                />
              </Row>
              <p className="settings__note">
                Requests pause while the launcher is not visible. On failure Aurora keeps the last values and backs off up to 5 minutes.
                Keys are stored on this device only.
              </p>
            </>
          ) : null}

          {tab === 'permissions' ? (
            <>
              <ul className="permission-list">
                {[
                  { key: 'notifications', label: 'Notification access', action: 'notifications' },
                  { key: 'usage', label: 'Usage access (recent apps)', action: 'usage' },
                  { key: 'fineLocation', label: 'Location (Wi-Fi scan)', action: 'location' },
                  { key: 'bluetoothConnect', label: 'Bluetooth devices', action: 'bluetooth' },
                ].map((item) => {
                  const granted = permissions.data ? Boolean(permissions.data[item.key as keyof typeof permissions.data]) : false;
                  return (
                    <li key={item.key}>
                      <span>{item.label}</span>
                      <span className={`chip ${granted ? 'chip--ok' : 'chip--warn'}`}>{granted ? 'Granted' : 'Not granted'}</span>
                      <button
                        type="button"
                        className="button button--small"
                        onClick={() => void getBridge().request('openSettings', { type: item.action as 'notifications' })}
                      >
                        Open
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="settings__buttons">
                <button type="button" className="button button--small" onClick={() => void requestPermissions(['android.permission.ACCESS_FINE_LOCATION', 'android.permission.BLUETOOTH_CONNECT'])}>
                  Request runtime permissions
                </button>
                <button type="button" className="button button--small" onClick={() => void getBridge().request('openSettings', { type: 'permissions' })}>
                  Permission guide
                </button>
              </div>
              <p className="settings__note">
                Denied permissions never break the launcher. Affected popovers show a clear “unavailable” message instead of fake data.
              </p>
            </>
          ) : null}

          {tab === 'layout' ? (
            <>
              <div className="settings__buttons">
                <button type="button" className="button" onClick={exportAll}>Export layout JSON</button>
                <button type="button" className="button" onClick={() => fileRef.current?.click()}>Import layout JSON</button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json"
                  hidden
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void importAll(file);
                    event.target.value = '';
                  }}
                />
              </div>
              <h3>Hidden apps ({layout.hidden.length})</h3>
              {layout.hidden.length === 0 ? (
                <p className="settings__note">No hidden apps.</p>
              ) : (
                <ul className="permission-list">
                  {layout.hidden.map((pkg) => (
                    <li key={pkg}>
                      <span>{pkg}</span>
                      <button
                        type="button"
                        className="button button--small"
                        onClick={() => {
                          layout.dispatch({ type: 'hide', packageName: pkg, hidden: false });
                          toast('App restored to the app list');
                        }}
                      >
                        Unhide
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="settings__buttons">
                <button
                  type="button"
                  className="button"
                  onClick={() => {
                    resetSettings();
                    localeReset();
                    toast('Settings reset');
                  }}
                >
                  Reset settings
                </button>
                <button
                  type="button"
                  className="button button--danger"
                  onClick={() => {
                    layout.replace(sanitizeLayout({ version: 2, pages: [{ id: 'page-1', items: [] }], dock: [], hidden: [], seeded: false }));
                    toast('Layout cleared. Apps will re-seed on reload.');
                  }}
                >
                  Clear layout
                </button>
              </div>
              <p className="settings__note">
                Export includes settings, pages, dock, hidden apps and widget definitions. Import validates every item.
                Defaults: theme {DEFAULT_SETTINGS.theme}, grid {DEFAULT_SETTINGS.gridCols}×{DEFAULT_SETTINGS.gridRows}.
              </p>
            </>
          ) : null}
          {tab === 'shortcuts' ? (
            <>
              <h3>Add shortcut to home screen</h3>
              <Row label="Label">
                <input value={shortcutLabel} onChange={(event) => setShortcutLabel(event.target.value)} placeholder="My shortcut" />
              </Row>
              <div className="settings__buttons">
                <button
                  type="button"
                  className="button"
                  onClick={() => {
                    const label = shortcutLabel.trim() || 'Phone settings';
                    layout.dispatch({ type: 'addShortcut', page: 0, shortcut: { target: 'settings', label, value: shortcutSettings } });
                    setShortcutLabel('');
                    toast('Settings shortcut added');
                  }}
                >
                  Add phone settings shortcut
                </button>
                <select value={shortcutSettings} onChange={(event) => setShortcutSettings(event.target.value)}>
                  <option value="app">App info</option>
                  <option value="wifi">Wi-Fi</option>
                  <option value="bluetooth">Bluetooth</option>
                  <option value="display">Display</option>
                  <option value="sound">Sound</option>
                  <option value="notifications">Notifications</option>
                  <option value="location">Location</option>
                  <option value="permissions">Permissions</option>
                </select>
              </div>
              <Row label="Web URL">
                <input type="url" value={shortcutUrl} onChange={(event) => setShortcutUrl(event.target.value)} placeholder="https://example.com" />
              </Row>
              <div className="settings__buttons">
                <button
                  type="button"
                  className="button"
                  onClick={() => {
                    const url = shortcutUrl.trim();
                    if (!url) { toast('Enter a URL'); return; }
                    let host = url;
                    try { host = new URL(url).hostname || url; } catch { host = url; }
                    const label = shortcutLabel.trim() || host;
                    layout.dispatch({ type: 'addShortcut', page: 0, shortcut: { target: 'web', label, value: url } });
                    setShortcutUrl('');
                    setShortcutLabel('');
                    toast('Web shortcut added');
                  }}
                >
                  Add web shortcut
                </button>
                <button
                  type="button"
                  className="button button--small"
                  onClick={() => {
                    layout.dispatch({ type: 'addShortcut', page: 0, shortcut: { target: 'allApps', label: shortcutLabel.trim() || 'All apps' } });
                    setShortcutLabel('');
                    toast('All apps shortcut added');
                  }}
                >
                  Add All apps shortcut
                </button>
              </div>
              <p className="settings__note">
                Shortcuts appear on the home screen. Drag them like apps. Web shortcuts open in your browser.
              </p>
            </>
          ) : null}
        </div>
      </aside>
    </div>
  );
}

function localeReset() {
  // Reserved for future locale-specific defaults.
}
