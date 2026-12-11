import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface GridSpan {
  w: number;
  h: number;
}

export interface AppItem {
  id: string;
  kind: 'app';
  packageName: string;
}

export interface FolderItem {
  id: string;
  kind: 'folder';
  name: string;
  apps: string[];
}

export interface WidgetItem {
  id: string;
  kind: 'widget';
  widgetId: string;
  span: GridSpan;
}

export interface ShortcutItem {
  id: string;
  kind: 'shortcut';
  target: 'settings' | 'web' | 'allApps';
  label: string;
  value?: string;
}

export type LayoutItem = AppItem | FolderItem | WidgetItem | ShortcutItem;

export interface LayoutPage {
  id: string;
  items: LayoutItem[];
}

export interface LayoutState {
  version: 2;
  pages: LayoutPage[];
  dock: string[];
  hidden: string[];
  seeded: boolean;
}

export interface GridPos {
  page: number;
  index: number;
}

export type LayoutAction =
  | { type: 'seed'; apps: string[]; widgetIds: string[] }
  | { type: 'move'; from: GridPos; to: GridPos }
  | { type: 'addApp'; page: number; packageName: string; index?: number }
  | { type: 'addWidget'; page: number; widgetId: string; span: GridSpan; index?: number }
  | { type: 'remove'; page: number; id: string }
  | { type: 'resizeWidget'; page: number; id: string; span: GridSpan }
  | { type: 'removePackage'; packageName: string }
  | { type: 'hide'; packageName: string; hidden: boolean }
  | { type: 'combine'; page: number; targetId: string; sourceId: string }
  | { type: 'renameFolder'; page: number; id: string; name: string }
  | { type: 'addToDock'; packageName: string }
  | { type: 'removeFromDock'; packageName: string }
  | { type: 'addShortcut'; page: number; shortcut: Omit<ShortcutItem, 'id' | 'kind'>; index?: number }
  | { type: 'swapPages'; from: number; to: number }
  | { type: 'import'; layout: LayoutState };

const MAX_PAGES = 8;

export function createId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export function createEmptyPage(index: number): LayoutPage {
  return { id: `page-${index + 1}`, items: [] };
}

export function defaultLayout(): LayoutState {
  return {
    version: 2,
    pages: [createEmptyPage(0)],
    dock: [],
    hidden: [],
    seeded: false,
  };
}

/** Fill the first page with apps the user has not hidden, plus the sample widgets. */
export function seedLayout(layout: LayoutState, apps: string[], widgetIds: string[]): LayoutState {
  if (layout.seeded) return layout;
  const visible = apps.filter((pkg) => !layout.hidden.includes(pkg));
  const page0: LayoutPage = {
    id: layout.pages[0]?.id ?? 'page-1',
    items: [
      ...widgetIds.slice(0, 1).map<WidgetItem>((widgetId) => ({
        id: createId('widget'),
        kind: 'widget',
        widgetId,
        span: { w: 3, h: 2 },
      })),
      ...visible.map<AppItem>((packageName) => ({
        id: createId('app'),
        kind: 'app',
        packageName,
      })),
    ],
  };
  const page1: LayoutPage = {
    id: 'page-2',
    items: widgetIds.slice(1).map<WidgetItem>((widgetId, index) => ({
      id: createId('widget'),
      kind: 'widget',
      widgetId,
      span: index === 1 ? { w: 2, h: 2 } : { w: 3, h: 2 },
    })),
  };
  const dock = ['com.android.camera', 'com.google.android.dialer', 'com.google.android.apps.messaging', 'com.android.chrome']
    .filter((pkg) => apps.includes(pkg) && !layout.hidden.includes(pkg));
  return {
    ...layout,
    pages: [page0, page1],
    dock,
    seeded: true,
  };
}

function clonePages(pages: LayoutPage[]): LayoutPage[] {
  return pages.map((page) => ({ ...page, items: [...page.items] }));
}

function clampIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  return Math.min(Math.max(index, 0), length - 1);
}

/**
 * Pure layout reducer. Tests in tests/layout.test.ts cover moves across pages,
 * folders, dock changes and imports.
 */
export function layoutReducer(state: LayoutState, action: LayoutAction): LayoutState {
  switch (action.type) {
    case 'seed':
      return seedLayout(state, action.apps, action.widgetIds);

    case 'move': {
      const pages = clonePages(state.pages);
      const source = pages[action.from.page];
      const target = pages[action.to.page];
      if (!source || !target) return state;
      if (action.from.index < 0 || action.from.index >= source.items.length) return state;
      const [item] = source.items.splice(action.from.index, 1);
      if (!item) return state;
      const insertAt = clampIndex(action.to.index, target.items.length + 1);
      target.items.splice(insertAt, 0, item);
      return { ...state, pages: pages.filter((page, index) => index === 0 || page.items.length > 0) };
    }

    case 'addApp': {
      if (state.hidden.includes(action.packageName)) return state;
      const alreadyPlaced = state.pages.some((page) =>
        page.items.some((item) =>
          item.kind === 'app'
            ? item.packageName === action.packageName
            : item.kind === 'folder' && item.apps.includes(action.packageName),
        ),
      );
      if (alreadyPlaced) return state;
      const pages = clonePages(state.pages);
      const pageIndex = Math.min(Math.max(action.page, 0), pages.length - 1);
      const page = pages[pageIndex];
      if (!page) return state;
      const item: AppItem = { id: createId('app'), kind: 'app', packageName: action.packageName };
      page.items.splice(action.index ?? page.items.length, 0, item);
      return { ...state, pages };
    }

    case 'addWidget': {
      const pages = clonePages(state.pages);
      let pageIndex = Math.min(Math.max(action.page, 0), pages.length - 1);
      if (pages.length === 0) {
        pages.push(createEmptyPage(0));
        pageIndex = 0;
      }
      const page = pages[pageIndex];
      if (!page) return state;
      page.items.splice(action.index ?? page.items.length, 0, {
        id: createId('widget'),
        kind: 'widget',
        widgetId: action.widgetId,
        span: action.span,
      });
      return { ...state, pages };
    }

    case 'remove': {
      const pages = clonePages(state.pages);
      const page = pages[action.page];
      if (!page) return state;
      page.items = page.items.filter((item) => item.id !== action.id);
      return { ...state, pages: pages.filter((page2, index) => index === 0 || page2.items.length > 0) };
    }

    case 'resizeWidget': {
      const pages = clonePages(state.pages);
      const page = pages[action.page];
      if (!page) return state;
      page.items = page.items.map((item) =>
        item.id === action.id && item.kind === 'widget'
          ? {
              ...item,
              span: {
                w: Math.min(Math.max(action.span.w, 1), 6),
                h: Math.min(Math.max(action.span.h, 1), 4),
              },
            }
          : item,
      );
      return { ...state, pages };
    }

    case 'removePackage': {
      const pages = clonePages(state.pages);
      for (const page of pages) {
        page.items = page.items
          .filter((item) => !(item.kind === 'app' && item.packageName === action.packageName))
          .map((item) =>
            item.kind === 'folder'
              ? { ...item, apps: item.apps.filter((pkg) => pkg !== action.packageName) }
              : item,
          )
          .filter((item) => item.kind !== 'folder' || item.apps.length > 0);
      }
      return {
        ...state,
        pages,
        dock: state.dock.filter((pkg) => pkg !== action.packageName),
        hidden: state.hidden.filter((pkg) => pkg !== action.packageName),
      };
    }

    case 'hide':
      return {
        ...state,
        hidden: action.hidden
          ? Array.from(new Set([...state.hidden, action.packageName]))
          : state.hidden.filter((pkg) => pkg !== action.packageName),
      };

    case 'combine': {
      if (action.targetId === action.sourceId) return state;
      const pages = clonePages(state.pages);
      const page = pages[action.page];
      if (!page) return state;
      const target = page.items.find((item) => item.id === action.targetId);
      const source = page.items.find((item) => item.id === action.sourceId);
      if (!target || !source) return state;
      const gather = (item: LayoutItem): string[] =>
        item.kind === 'app' ? [item.packageName] : item.kind === 'folder' ? item.apps : [];
      const apps = Array.from(new Set([...gather(target), ...gather(source)]));
      if (apps.length < 2) return state;
      const folder: FolderItem = {
        id: target.kind === 'folder' ? target.id : createId('folder'),
        kind: 'folder',
        name: target.kind === 'folder' ? target.name : 'Folder',
        apps,
      };
      page.items = page.items
        .filter((item) => item.id !== action.sourceId)
        .map((item) => (item.id === action.targetId ? folder : item));
      return { ...state, pages };
    }

    case 'renameFolder': {
      const pages = clonePages(state.pages);
      const page = pages[action.page];
      if (!page) return state;
      page.items = page.items.map((item) =>
        item.id === action.id && item.kind === 'folder' ? { ...item, name: action.name } : item,
      );
      return { ...state, pages };
    }

    case 'addToDock':
      if (state.dock.includes(action.packageName) || state.hidden.includes(action.packageName)) return state;
      return { ...state, dock: [...state.dock, action.packageName] };

    case 'addShortcut': {
      const pages = clonePages(state.pages);
      let pageIndex = Math.min(Math.max(action.page, 0), pages.length - 1);
      if (pages.length === 0) {
        pages.push(createEmptyPage(0));
        pageIndex = 0;
      }
      const page = pages[pageIndex];
      if (!page) return state;
      const item: ShortcutItem = { id: createId('shortcut'), kind: 'shortcut', ...action.shortcut };
      page.items.splice(action.index ?? page.items.length, 0, item);
      return { ...state, pages };
    }

    case 'removeFromDock':
      return { ...state, dock: state.dock.filter((pkg) => pkg !== action.packageName) };

    case 'swapPages': {
      const pages = [...state.pages];
      const from = pages[action.from];
      const to = pages[action.to];
      if (!from || !to) return state;
      pages[action.from] = to;
      pages[action.to] = from;
      return { ...state, pages };
    }

    case 'import':
      return sanitizeLayout(action.layout);

    default:
      return state;
  }
}

export function sanitizeLayout(input: unknown): LayoutState {
  const fallback = defaultLayout();
  if (!input || typeof input !== 'object') return fallback;
  const candidate = input as Partial<LayoutState>;
  if (!Array.isArray(candidate.pages)) return fallback;
  const pages: LayoutPage[] = candidate.pages.slice(0, MAX_PAGES).map((page, index) => {
    const items = Array.isArray(page?.items) ? page.items : [];
    return {
      id: typeof page?.id === 'string' ? page.id : `page-${index + 1}`,
      items: items.flatMap<LayoutItem>((item) => {
        if (!item || typeof item !== 'object' || typeof item.id !== 'string') return [];
        if (item.kind === 'app' && typeof item.packageName === 'string') {
          return [{ id: item.id, kind: 'app', packageName: item.packageName }];
        }
        if (item.kind === 'folder' && Array.isArray(item.apps)) {
          return [{
            id: item.id,
            kind: 'folder',
            name: typeof item.name === 'string' ? item.name : 'Folder',
            apps: item.apps.filter((pkg): pkg is string => typeof pkg === 'string'),
          }];
        }
        if (item.kind === 'shortcut' && typeof item.label === 'string' && (item.target === 'settings' || item.target === 'web' || item.target === 'allApps')) {
          return [{
            id: item.id,
            kind: 'shortcut',
            target: item.target,
            label: item.label,
            value: typeof item.value === 'string' ? item.value : undefined,
          }];
        }
        if (item.kind === 'widget' && typeof item.widgetId === 'string') {
          const span = item.span ?? { w: 2, h: 2 };
          return [{
            id: item.id,
            kind: 'widget',
            widgetId: item.widgetId,
            span: {
              w: Math.min(Math.max(Number(span.w) || 1, 1), 6),
              h: Math.min(Math.max(Number(span.h) || 1, 1), 4),
            },
          }];
        }
        return [];
      }),
    };
  });
  return {
    version: 2,
    pages: pages.length > 0 ? pages : [createEmptyPage(0)],
    dock: Array.isArray(candidate.dock) ? candidate.dock.filter((pkg): pkg is string => typeof pkg === 'string') : [],
    hidden: Array.isArray(candidate.hidden) ? candidate.hidden.filter((pkg): pkg is string => typeof pkg === 'string') : [],
    seeded: candidate.seeded === true,
  };
}

interface LayoutStore extends LayoutState {
  dispatch: (action: LayoutAction) => void;
  replace: (layout: LayoutState) => void;
}

export const useLayout = create<LayoutStore>()(
  persist(
    (set) => ({
      ...defaultLayout(),
      dispatch: (action) =>
        set((state) => {
          const next = layoutReducer(
            { version: state.version, pages: state.pages, dock: state.dock, hidden: state.hidden, seeded: state.seeded },
            action,
          );
          return next;
        }),
      replace: (layout) => set(sanitizeLayout(layout)),
    }),
    {
      name: 'aurora.layout',
      version: 2,
      partialize: (state) => ({
        version: state.version,
        pages: state.pages,
        dock: state.dock,
        hidden: state.hidden,
        seeded: state.seeded,
      }),
    },
  ),
);
