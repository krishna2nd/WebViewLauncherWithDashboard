import { useRuntime } from '../state/RuntimeContext';
import type { WidgetDefinition } from './types';

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(1, ...values);
  const points = values
    .map((value, index) => {
      const x = (index / Math.max(1, values.length - 1)) * 100;
      const y = 26 - (value / max) * 22;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true" className="sparkline">
      <polyline points={points} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  return `${Math.round(bytes / 1024 ** 2)} MB`;
}

function SystemStatsWidget() {
  const { stats, history, statsError } = useRuntime();
  if (!stats) {
    return <div className="widget-empty">{statsError ?? 'Reading device stats…'}</div>;
  }
  const memPercent = stats.memTotalBytes ? (stats.memUsedBytes / stats.memTotalBytes) * 100 : 0;
  return (
    <div className="widget-stats">
      <div className="widget-stats__row">
        <div>
          <span className="widget-stats__label">CPU</span>
          <strong>{stats.cpuPercent.toFixed(0)}%</strong>
          <em>{stats.cpuSource === 'proc-stat' ? 'device' : 'process'}</em>
        </div>
        <Sparkline values={history.cpu} color="var(--accent)" />
      </div>
      <div className="widget-stats__row">
        <div>
          <span className="widget-stats__label">Memory</span>
          <strong>{memPercent.toFixed(0)}%</strong>
          <em>
            {formatBytes(stats.memUsedBytes)} / {formatBytes(stats.memTotalBytes)}
          </em>
        </div>
        <Sparkline values={history.memory} color="var(--ok)" />
      </div>
      <div className="widget-stats__meta">
        <span>↓ {formatRate(stats.rxBytesPerSec)}</span>
        <span>↑ {formatRate(stats.txBytesPerSec)}</span>
        <span>{stats.cpuCores} cores</span>
      </div>
      {stats.cpuSource !== 'proc-stat' ? (
        <p className="widget-stats__note">
          Android 8+ blocks whole-device CPU for normal apps. This is Aurora's own process load.
        </p>
      ) : null}
    </div>
  );
}

function formatRate(bytesPerSec: number): string {
  if (bytesPerSec >= 1024 * 1024) return `${(bytesPerSec / 1024 / 1024).toFixed(1)} MB/s`;
  if (bytesPerSec >= 1024) return `${(bytesPerSec / 1024).toFixed(0)} KB/s`;
  return `${Math.round(bytesPerSec)} B/s`;
}

export const systemStatsWidget: WidgetDefinition = {
  id: 'system-stats',
  type: 'system',
  title: 'System stats',
  description: 'Live CPU, memory and network rates from the native bridge.',
  size: { w: 2, h: 2 },
  permissions: [],
  settingsSchema: [],
  defaultConfig: {},
  component: SystemStatsWidget,
};
