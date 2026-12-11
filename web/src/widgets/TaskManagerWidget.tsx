import { useEffect } from 'react';
import { getBridge } from '../bridge/NativeBridge';
import { useRecentApps } from '../hooks/useDeviceState';
import { useApps } from '../store/apps';
import { useUi } from '../store/ui';
import type { WidgetDefinition, WidgetProps } from './types';

function relativeTime(timestamp: number): string {
  const minutes = Math.round((Date.now() - timestamp) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

function TaskManagerWidget({ active }: WidgetProps) {
  const recent = useRecentApps(active);
  const icons = useApps((state) => state.icons);
  const loadIcon = useApps((state) => state.loadIcon);
  const toast = useUi((state) => state.toast);
  const list = recent.data?.apps ?? [];

  useEffect(() => {
    for (const app of list.slice(0, 8)) {
      if (icons[app.packageName] === undefined) void loadIcon(app.packageName);
    }
  }, [list, icons, loadIcon]);

  const launch = (packageName: string) => {
    void getBridge()
      .request('launchApp', { packageName })
      .catch((error: unknown) => toast(error instanceof Error ? error.message : 'Could not launch app'));
  };

  return (
    <div className="widget-taskmanager">
      <div className="widget-taskmanager__head">
        <strong>Recent apps</strong>
        {recent.data?.permission === false ? (
          <button
            type="button"
            className="button button--small"
            onClick={() => void getBridge().request('openSettings', { type: 'usage' })}
          >
            Grant usage
          </button>
        ) : null}
      </div>
      {recent.loading && list.length === 0 ? <p className="widget-empty">Reading recent apps…</p> : null}
      {!recent.loading && list.length === 0 ? (
        <p className="widget-empty">{recent.data?.reason ?? 'No recent apps yet.'}</p>
      ) : null}
      <ul className="widget-taskmanager__list">
        {list.slice(0, 8).map((app) => (
          <li key={app.packageName}>
            <button type="button" className="widget-taskmanager__item" onClick={() => launch(app.packageName)}>
              <span className="widget-taskmanager__icon">
                {icons[app.packageName] ? (
                  <img src={icons[app.packageName] ?? ''} alt="" width={24} height={24} />
                ) : (
                  <span>{app.label.slice(0, 1)}</span>
                )}
              </span>
              <span className="widget-taskmanager__name">{app.label}</span>
              <span className="widget-taskmanager__time">{relativeTime(app.lastUsed)}</span>
            </button>
          </li>
        ))}
      </ul>
      {recent.data?.memoryReason ? <p className="widget-taskmanager__note">{recent.data.memoryReason}</p> : null}
    </div>
  );
}

export const taskManagerWidget: WidgetDefinition = {
  id: 'taskManager',
  type: 'system',
  title: 'Task manager',
  description: 'Shows recently used apps and lets you switch to them.',
  size: { w: 2, h: 2 },
  minSize: { w: 2, h: 1 },
  permissions: [],
  settingsSchema: [],
  defaultConfig: {},
  component: TaskManagerWidget,
};
