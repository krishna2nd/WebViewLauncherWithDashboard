import { useRuntime } from '../state/RuntimeContext';
import { useUi } from '../store/ui';
import { Sparkline } from './Sparkline';

function formatRate(bytesPerSecond: number): string {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond < 0) return '0 B/s';
  if (bytesPerSecond >= 1024 * 1024) return `${(bytesPerSecond / 1024 / 1024).toFixed(1)} MB/s`;
  if (bytesPerSecond >= 1024) return `${(bytesPerSecond / 1024).toFixed(0)} KB/s`;
  return `${Math.round(bytesPerSecond)} B/s`;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  return `${Math.round(bytes / 1024 ** 2)} MB`;
}

export function BottomBar() {
  const { stats, history, statsError } = useRuntime();
  const setTaskView = useUi((state) => state.setTaskView);
  const taskView = useUi((state) => state.taskView);
  const editMode = useUi((state) => state.editMode);
  const setEditMode = useUi((state) => state.setEditMode);
  const setSettingsOpen = useUi((state) => state.setSettingsOpen);

  const memPercent = stats && stats.memTotalBytes > 0 ? (stats.memUsedBytes / stats.memTotalBytes) * 100 : 0;

  return (
    <footer className="bottombar glass" aria-label="System status">
      <div className="bottombar__stats" role="status" aria-live="off">
        {stats ? (
          <>
            <span className="stat stat--net" title="Total traffic rate from TrafficStats, sampled every second">
              <span className="stat__arrow stat__arrow--down" aria-hidden="true">↓</span>
              {formatRate(stats.rxBytesPerSec)}
              <span className="stat__arrow stat__arrow--up" aria-hidden="true">↑</span>
              {formatRate(stats.txBytesPerSec)}
            </span>
            <span
              className="stat"
              title={
                stats.cpuSource === 'proc-stat'
                  ? 'Whole-device CPU load from /proc/stat'
                  : 'Android 8+ blocks /proc/stat for apps. This is the launcher process CPU load.'
              }
            >
              CPU {stats.cpuPercent.toFixed(0)}%
              <Sparkline values={history.cpu} max={100} label="CPU history" />
            </span>
            <span className="stat" title="Device memory from ActivityManager.MemoryInfo">
              MEM {formatBytes(stats.memUsedBytes)}/{formatBytes(stats.memTotalBytes)} · {memPercent.toFixed(0)}%
              <Sparkline values={history.memory} max={100} color="var(--ok)" label="Memory history" />
            </span>
            {stats.battery.level >= 0 ? (
              <span className="stat stat--battery" title="Battery">
                {stats.battery.charging ? '⚡' : ''}
                {stats.battery.level}%
              </span>
            ) : null}
          </>
        ) : (
          <span className="stat">{statsError ? `Stats unavailable: ${statsError}` : 'Reading stats…'}</span>
        )}
      </div>
      <div className="bottombar__actions">
        <button
          type="button"
          className="bar-button"
          onClick={() => useUi.getState().setAllAppsOpen(true)}
          title="All apps"
        >
          ◫ <span className="bar-button__label">Apps</span>
        </button>
        <button
          type="button"
          className={`bar-button ${taskView ? 'is-active' : ''}`}
          aria-pressed={taskView}
          onClick={() => setTaskView(!taskView)}
          title="Task manager (Alt+Tab)"
        >
          ▤ <span className="bar-button__label">Recents</span>
        </button>
        <button
          type="button"
          className={`bar-button ${editMode ? 'is-active' : ''}`}
          aria-pressed={editMode}
          onClick={() => setEditMode(!editMode)}
          title="Edit layout (E)"
        >
          ✎ <span className="bar-button__label">Edit</span>
        </button>
        <button type="button" className="bar-button" onClick={() => setSettingsOpen(true)} title="Settings">
          ⚙ <span className="bar-button__label">Settings</span>
        </button>
      </div>
    </footer>
  );
}
