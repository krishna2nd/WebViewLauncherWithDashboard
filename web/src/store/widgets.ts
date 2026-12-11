import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { WidgetConfigValue, WidgetInstance, WidgetPermission } from '../widgets/types';
import { chartWidget } from '../widgets/ChartWidget';
import { htmlWidget } from '../widgets/HtmlWidgetDefinition';
import { WATCHLIST_TEMPLATE } from '../widgets/sandbox/templates';

export const SEED_WIDGET_IDS = ['wi-chart', 'wi-watchlist', 'wi-stats', 'wi-clock', 'wi-notes'] as const;

function seedInstances(): WidgetInstance[] {
  const now = Date.now();
  return [
    {
      id: 'wi-chart',
      definitionId: chartWidget.id,
      title: 'NIFTY 50',
      config: { ...chartWidget.defaultConfig },
      permissions: [],
      createdAt: now,
    },
    {
      id: 'wi-watchlist',
      definitionId: htmlWidget.id,
      title: 'Watchlist',
      config: { html: WATCHLIST_TEMPLATE, permissions: 'tick' },
      permissions: ['tick'],
      createdAt: now,
    },
    {
      id: 'wi-stats',
      definitionId: 'system-stats',
      title: 'System',
      config: {},
      permissions: [],
      createdAt: now,
    },
    {
      id: 'wi-clock',
      definitionId: 'clock',
      title: 'Clock',
      config: { label: '', showSeconds: 'false' },
      permissions: [],
      createdAt: now,
    },
    {
      id: 'wi-notes',
      definitionId: 'notes',
      title: 'Quick note',
      config: { title: 'Quick note', text: '' },
      permissions: [],
      createdAt: now + 1,
    },
  ];
}

interface WidgetStore {
  instances: WidgetInstance[];
  add: (definitionId: string, title: string, config: Record<string, WidgetConfigValue>, permissions: WidgetPermission[]) => string;
  update: (id: string, patch: Partial<Pick<WidgetInstance, 'title' | 'config' | 'permissions'>>) => void;
  remove: (id: string) => void;
  grant: (id: string, permission: WidgetPermission) => void;
  revoke: (id: string, permission: WidgetPermission) => void;
  importInstance: (instance: WidgetInstance) => void;
}

export const useWidgets = create<WidgetStore>()(
  persist(
    (set) => ({
      instances: seedInstances(),
      add: (definitionId, title, config, permissions) => {
        const id = `wi-${Math.random().toString(36).slice(2, 9)}`;
        set((state) => ({
          instances: [
            ...state.instances,
            {
              id,
              definitionId,
              title,
              config,
              permissions,
              createdAt: Date.now(),
            },
          ],
        }));
        return id;
      },
      update: (id, patch) =>
        set((state) => ({
          instances: state.instances.map((instance) =>
            instance.id === id ? { ...instance, ...patch } : instance,
          ),
        })),
      remove: (id) =>
        set((state) => ({ instances: state.instances.filter((instance) => instance.id !== id) })),
      grant: (id, permission) =>
        set((state) => ({
          instances: state.instances.map((instance) =>
            instance.id === id && !instance.permissions.includes(permission)
              ? { ...instance, permissions: [...instance.permissions, permission] }
              : instance,
          ),
        })),
      revoke: (id, permission) =>
        set((state) => ({
          instances: state.instances.map((instance) =>
            instance.id === id
              ? { ...instance, permissions: instance.permissions.filter((p) => p !== permission) }
              : instance,
          ),
        })),
      importInstance: (instance) =>
        set((state) => ({ instances: [...state.instances.filter((item) => item.id !== instance.id), instance] })),
    }),
    { name: 'aurora.widgets', version: 1 },
  ),
);

export function findInstance(id: string): WidgetInstance | undefined {
  return useWidgets.getState().instances.find((instance) => instance.id === id);
}
