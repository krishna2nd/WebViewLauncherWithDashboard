import { chartWidget } from './ChartWidget';
import { clockWidget } from './ClockWidget';
import { notesWidget } from './NotesWidget';
import { quickToggleWidget } from './QuickToggleWidget';
import { systemStatsWidget } from './SystemStatsWidget';
import { taskManagerWidget } from './TaskManagerWidget';
import { htmlWidget } from './HtmlWidgetDefinition';
import type { WidgetDefinition } from './types';

const definitions: WidgetDefinition[] = [
  chartWidget,
  systemStatsWidget,
  taskManagerWidget,
  clockWidget,
  notesWidget,
  quickToggleWidget,
  htmlWidget,
];

const byId = new Map(definitions.map((definition) => [definition.id, definition]));

export const WIDGET_CATALOG: readonly WidgetDefinition[] = definitions;

export function getWidgetDefinition(id: string): WidgetDefinition | undefined {
  return byId.get(id);
}

export function defineWidget<C extends Record<string, string | number | boolean>>(
  definition: WidgetDefinition<C>,
): WidgetDefinition<C> {
  if (byId.has(definition.id)) throw new Error(`Duplicate widget id: ${definition.id}`);
  return definition;
}
