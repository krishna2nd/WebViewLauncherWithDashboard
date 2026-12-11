import { HtmlWidget } from './HtmlWidget';
import { WATCHLIST_TEMPLATE } from './sandbox/templates';
import type { WidgetDefinition, WidgetProps } from './types';

function HtmlWidgetRuntime({ instanceId, config, editMode, active }: WidgetProps) {
  return (
    <HtmlWidget
      instanceId={instanceId}
      config={config}
      permissions={['tick']}
      active={active}
      showConsole={editMode}
    />
  );
}

export const htmlWidget: WidgetDefinition = {
  id: 'html',
  type: 'html',
  title: 'HTML / JS widget',
  description:
    'Paste your own HTML, CSS and JavaScript. Runs in a sandbox with no bridge access; only the API you approve is exposed.',
  size: { w: 2, h: 2 },
  minSize: { w: 1, h: 1 },
  permissions: ['tick'],
  settingsSchema: [
    {
      key: 'html',
      label: 'HTML, CSS and JavaScript',
      type: 'code',
      help: 'Use {{ variable }} or data-bind for live data. Edit with the full editor for templates and preview.',
    },
    {
      key: 'permissions',
      label: 'Permissions',
      type: 'text',
      help: 'Comma separated: tick, system:read, storage, network:fetch',
    },
  ],
  defaultConfig: { html: WATCHLIST_TEMPLATE, permissions: 'tick' },
  component: HtmlWidgetRuntime,
};
