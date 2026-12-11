import { useEffect, useMemo, useRef, useState } from 'react';
import { getBridge } from '../bridge/NativeBridge';
import { useApps } from '../store/apps';
import { useLayout } from '../store/layout';
import { useUi } from '../store/ui';

export function AllAppsDrawer() {
  const open = useUi((state) => state.allAppsOpen);
  const setOpen = useUi((state) => state.setAllAppsOpen);
  const apps = useApps((state) => state.apps);
  const icons = useApps((state) => state.icons);
  const loadIcon = useApps((state) => state.loadIcon);
  const hidden = useLayout((state) => state.hidden);
  const toast = useUi((state) => state.toast);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 40);
    return () => clearTimeout(timer);
  }, [open]);

  const results = useMemo(() => {
    const visible = apps.filter((app) => !hidden.includes(app.packageName));
    const normalized = query.trim().toLowerCase();
    if (!normalized) return visible;
    return visible.filter((app) =>
      app.label.toLowerCase().includes(normalized) || app.packageName.toLowerCase().includes(normalized),
    );
  }, [apps, hidden, query]);

  useEffect(() => {
    if (!open) return;
    for (const entry of results.slice(0, 12)) {
      if (icons[entry.packageName] === undefined) void loadIcon(entry.packageName);
    }
  }, [results, icons, loadIcon, open]);

  if (!open) return null;

  const launch = (packageName: string) => {
    void getBridge()
      .request('launchApp', { packageName })
      .catch((error: unknown) => toast(error instanceof Error ? error.message : 'Could not launch app'));
    setOpen(false);
  };

  return (
    <div className="sheet-backdrop" onPointerDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <aside className="all-apps glass" role="dialog" aria-modal="true" aria-label="All apps">
        <header className="all-apps__head">
          <h2>All apps</h2>
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter apps"
            aria-label="Filter apps"
          />
          <button type="button" className="icon-button" aria-label="Close all apps" onClick={() => setOpen(false)}>✕</button>
        </header>
        <div className="all-apps__grid">
          {results.map((app) => (
            <button
              key={app.packageName}
              type="button"
              className="all-apps__item"
              onClick={() => launch(app.packageName)}
              onContextMenu={(event) => {
                event.preventDefault();
                useUi.getState().setContextMenu({ packageName: app.packageName, x: event.clientX, y: event.clientY });
              }}
            >
              <span className="all-apps__icon">
                {icons[app.packageName] ? <img src={icons[app.packageName] ?? ''} alt="" width={40} height={40} /> : <span className="all-apps__fallback">{app.label.slice(0, 1).toUpperCase()}</span>}
              </span>
              <span className="all-apps__label">{app.label}</span>
            </button>
          ))}
          {results.length === 0 ? <p className="settings__note">No apps found.</p> : null}
        </div>
      </aside>
    </div>
  );
}