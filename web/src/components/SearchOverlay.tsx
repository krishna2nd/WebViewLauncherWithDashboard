import { useEffect, useMemo, useRef, useState } from 'react';
import { getBridge } from '../bridge/NativeBridge';
import { useFocusTrap } from '../hooks/useFocusManager';
import { useApps } from '../store/apps';
import { useLayout } from '../store/layout';
import { useUi } from '../store/ui';

/** Command palette: filters launchable apps, keyboard-first. */
export function SearchOverlay() {
  const open = useUi((state) => state.searchOpen);
  const setSearch = useUi((state) => state.setSearch);
  const toast = useUi((state) => state.toast);
  const apps = useApps((state) => state.apps);
  const loadIcon = useApps((state) => state.loadIcon);
  const icons = useApps((state) => state.icons);
  const hidden = useLayout((state) => state.hidden);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const trapRef = useFocusTrap(open, () => setSearch(false));

  const results = useMemo(() => {
    const visible = apps.filter((app) => !hidden.includes(app.packageName));
    const normalized = query.trim().toLowerCase();
    if (!normalized) return visible.slice(0, 12);
    return visible
      .map((app) => {
        const label = app.label.toLowerCase();
        const score = label.startsWith(normalized) ? 3 : label.includes(normalized) ? 2 : app.packageName.includes(normalized) ? 1 : 0;
        return { app, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || a.app.label.localeCompare(b.app.label))
      .slice(0, 12)
      .map((entry) => entry.app);
  }, [apps, hidden, query]);

  useEffect(() => {
    if (!open) return;
    // A printable key pressed on the dashboard is forwarded as the seed query.
    setQuery(useUi.getState().searchQuery);
    setSelected(0);
    const timer = setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 40);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    setSelected(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    for (const entry of results.slice(0, 8)) {
      if (icons[entry.packageName] === undefined) void loadIcon(entry.packageName);
    }
  }, [results, icons, loadIcon, open]);

  if (!open) return null;

  const launch = (packageName: string) => {
    setSearch(false);
    void getBridge()
      .request('launchApp', { packageName })
      .catch((error: unknown) => toast(error instanceof Error ? error.message : 'Could not launch app'));
  };

  return (
    <div className="search-backdrop" role="presentation" onPointerDown={(event) => {
      if (event.target === event.currentTarget) setSearch(false);
    }}>
      <div ref={trapRef} className="search-panel glass" role="dialog" aria-modal="true" aria-label="Search apps">
        <div className="search-panel__field">
          <span aria-hidden="true">⌕</span>
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search apps"
            aria-label="Search apps"
            role="combobox"
            aria-expanded="true"
            aria-controls="search-results"
            aria-activedescendant={results[selected] ? `search-result-${results[selected].packageName}` : undefined}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setSelected((value) => Math.min(value + 1, results.length - 1));
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setSelected((value) => Math.max(value - 1, 0));
              } else if (event.key === 'Enter' && results[selected]) {
                event.preventDefault();
                launch(results[selected].packageName);
              }
            }}
          />
          <kbd>Esc</kbd>
        </div>
        <ul id="search-results" className="search-results" role="listbox" aria-label="Apps">
          {results.length === 0 ? (
            <li className="search-results__empty">
              {apps.length === 0 ? 'No apps loaded yet.' : `No app matches “${query}”.`}
            </li>
          ) : (
            results.map((app, index) => (
              <li key={app.packageName} role="option" id={`search-result-${app.packageName}`} aria-selected={index === selected}>
                <button
                  type="button"
                  className={`search-result ${index === selected ? 'is-selected' : ''}`}
                  onPointerEnter={() => setSelected(index)}
                  onClick={() => launch(app.packageName)}
                >
                  <span className="search-result__icon">
                    {icons[app.packageName] ? <img src={icons[app.packageName] ?? ''} alt="" width={28} height={28} /> : null}
                  </span>
                  <span>{app.label}</span>
                  <span className="search-result__pkg">{app.packageName}</span>
                </button>
              </li>
            ))
          )}
        </ul>
        {query.trim() ? (
          <div className="search-panel__web">
            <button
              type="button"
              className="search-result"
              onClick={() => {
                setSearch(false);
                void getBridge().request('openUrl', { url: `https://www.google.com/search?q=${encodeURIComponent(query.trim())}` });
              }}
            >
              <span className="search-result__icon" aria-hidden="true">🌐</span>
              <span>Search the web for “{query.trim()}”</span>
            </button>
            {/^https?:\/\//i.test(query.trim()) ? (
              <button
                type="button"
                className="search-result"
                onClick={() => {
                  setSearch(false);
                  void getBridge().request('openUrl', { url: query.trim() });
                }}
              >
                <span className="search-result__icon" aria-hidden="true">↗</span>
                <span>Open {query.trim()}</span>
              </button>
            ) : null}
          </div>
        ) : null}
        <footer className="search-panel__footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> move</span>
          <span><kbd>Enter</kbd> open</span>
          <span><kbd>Esc</kbd> close</span>
        </footer>
      </div>
    </div>
  );
}
