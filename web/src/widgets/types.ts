import type { ComponentType } from 'react';
import type { GridSpan } from '../store/layout';

export type WidgetConfigValue = string | number | boolean;

export type WidgetPermission = 'system:read' | 'network:fetch' | 'storage' | 'tick';

export interface SettingsField {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'boolean' | 'textarea' | 'code';
  options?: { value: string; label: string }[];
  placeholder?: string;
  help?: string;
  min?: number;
  max?: number;
}

export interface WidgetProps<C = Record<string, WidgetConfigValue>> {
  instanceId: string;
  title: string;
  config: C;
  editMode: boolean;
  width: number;
  height: number;
  active: boolean;
}

export interface WidgetDefinition<C extends Record<string, WidgetConfigValue> = Record<string, WidgetConfigValue>> {
  id: string;
  type: 'chart' | 'system' | 'clock' | 'notes' | 'toggle' | 'html' | 'weather' | 'calendar';
  title: string;
  description: string;
  size: GridSpan;
  minSize?: GridSpan;
  settingsSchema: SettingsField[];
  defaultConfig: C;
  permissions: WidgetPermission[];
  component: ComponentType<WidgetProps<C>>;
}

export interface WidgetInstance {
  id: string;
  definitionId: string;
  title: string;
  config: Record<string, WidgetConfigValue>;
  permissions: WidgetPermission[];
  createdAt: number;
}
