import { useNow } from '../hooks/useNow';
import { useSettings } from '../store/settings';
import type { WidgetDefinition, WidgetProps } from './types';

function ClockWidget({ config }: WidgetProps) {
  const now = useNow(config.showSeconds === 'true' ? 1000 : 5000);
  const use24Hour = useSettings((s) => s.use24Hour);
  const time = now.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    ...(config.showSeconds === 'true' ? { second: '2-digit' } : {}),
    hour12: !use24Hour,
  });
  const date = now.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <div className="widget-clock">
      <span className="widget-clock__time">{time}</span>
      <span className="widget-clock__date">{date}</span>
      {config.label ? <span className="widget-clock__label">{config.label}</span> : null}
    </div>
  );
}

export const clockWidget: WidgetDefinition<Record<string, string | boolean | number>> = {
  id: 'clock',
  type: 'clock',
  title: 'Clock',
  description: 'Large local time with date. Follows your 12/24-hour setting.',
  size: { w: 1, h: 1 },
  minSize: { w: 1, h: 1 },
  permissions: [],
  settingsSchema: [
    { key: 'label', label: 'Caption', type: 'text', placeholder: 'Home' },
    { key: 'showSeconds', label: 'Show seconds', type: 'boolean' },
  ],
  defaultConfig: { label: '', showSeconds: 'false' },
  component: ClockWidget,
};
