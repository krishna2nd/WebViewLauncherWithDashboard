import { useEffect, useRef } from 'react';
import { getBridge } from '../bridge/NativeBridge';
import { useRecentApps } from '../hooks/useDeviceState';
import { useApps } from '../store/apps';
import { useUi } from '../store/ui';

function relativeTime(timestamp: number): string {
  const minutes = Math.round((Date.now() - timestamp) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

/**
 * Task view: recent apps from UsageStatsManager, layered behind the dashboard.
 * Android does not allow a normal app to kill another app, so "close" only
 * removes the card from this list. Switching uses a normal launch intent.
 */
export function TaskManager() {
  const open = useUi((state) => state.taskView);
  const setTaskView = useUi((state) => state.setTaskView);
  const toast = useUi((state) => state.toast);
  const recent = useRecentApps(open);
  const icons = useApps((state) => state.icons);
  const loadIcon = useApps((state) => state.loadIcon);
  const cardsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const focusTimer = setTimeout(() => {
      cardsRef.current?.querySelector<HTMLButtonElement>('.task-card')?.focus({ preventScroll: true });
    }, 120);
    return () => clearTimeout(focusTimer);
  }, [open]);

  useEffect(() => {
    for (const app of recent.data?.apps.slice(0, 10) ?? []) {
      if (icons[app.packageName] === undefined) void loadIcon(app.packageName);
    }
  }, [recent.data, icons, loadIcon]);

  if (!open) return null;
  const apps = recent.data?.apps ?? [];

  return (
    <section className="taskview" aria-label="Recent apps" role="dialog" aria-modal="false">
      <header className="taskview__head">
        <div>
          <h2>Recent apps</h2>
          <p>
            {recent.data?.permission === false
              ? 'Usage access is off. Enable it to see recent apps.'
              : 'Android only lets a launcher read usage, not kill other apps.'}
          </p>
        </div>
        <div className="taskview__actions">
          {recent.data?.permission === false ? (
            <button
              type="button"
              className="button button--small"
              onClick={() => void getBridge().request('openSettings', { type: 'usage' })}
            >
              Grant usage access
            </button>
          ) : null}
          <button type="button" className="button button--small" onClick={() => setTaskView(false)}>
            Close
          </button>
        </div>
      </header>

      {recent.loading && apps.length === 0 ? <p className="taskview__empty">Reading recent apps…</p> : null}
      {!recent.loading && apps.length === 0 ? (
        <p className="taskview__empty">{recent.data?.reason ?? 'No recent apps yet.'}</p>
      ) : null}

      <div
        ref={cardsRef}
        className="taskview__cards"
        role="list"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            setTaskView(false);
            return;
          }
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          const cards = Array.from(cardsRef.current?.querySelectorAll<HTMLButtonElement>('.task-card') ?? []);
          const index = cards.indexOf(document.activeElement as HTMLButtonElement);
          if (index < 0) return;
          event.preventDefault();
          const next = event.key === 'ArrowRight' ? index + 1 : index - 1;
          cards[Math.min(Math.max(next, 0), cards.length - 1)]?.focus();
        }}
      >
        {apps.map((app, index) => (
          <article key={app.packageName} className="task-card" role="listitem" style={{ ['--i' as string]: index }}>
            <button
              type="button"
              className="task-card__main"
              onClick={() => {
                void getBridge()
                  .request('launchApp', { packageName: app.packageName })
                  .catch((error: unknown) => toast(error instanceof Error ? error.message : 'Could not open app'));
                setTaskView(false);
              }}
              aria-label={`Switch to ${app.label}`}
            >
              <span className="task-card__icon">
                {icons[app.packageName] ? <img src={icons[app.packageName] ?? ''} alt="" width={44} height={44} /> : null}
              </span>
              <span className="task-card__name">{app.label}</span>
              <span className="task-card__time">{relativeTime(app.lastUsed)}</span>
            </button>
            <button
              type="button"
              className="task-card__close"
              aria-label={`Remove ${app.label} from recents`}
              onClick={() => {
                // Local-only: Android forbids a launcher from stopping other apps.
                recent.reload();
                toast(`${app.label}: Android does not let launchers remove apps from system recents.`);
              }}
            >
              ✕
            </button>
          </article>
        ))}
      </div>

      {recent.data?.memoryReason ? (
        <p className="taskview__note">Memory per app: {recent.data.memoryReason}.</p>
      ) : null}
    </section>
  );
}
