import { create } from 'zustand';

export type Overlay = 'wifi' | 'bluetooth' | 'alerts' | 'clock' | null;

export interface ContextMenuState {
  packageName: string;
  x: number;
  y: number;
}

interface UiState {
  activePage: number;
  searchOpen: boolean;
  searchQuery: string;
  editMode: boolean;
  taskView: boolean;
  allAppsOpen: boolean;
  overlay: Overlay;
  contextMenu: ContextMenuState | null;
  settingsOpen: boolean;
  widgetEditor: { mode: 'create' | 'edit'; instanceId?: string } | null;
  toasts: string[];
  setActivePage: (page: number) => void;
  setSearch: (open: boolean, query?: string) => void;
  setEditMode: (value: boolean) => void;
  setTaskView: (value: boolean) => void;
  setAllAppsOpen: (value: boolean) => void;
  setOverlay: (overlay: Overlay) => void;
  setContextMenu: (menu: ContextMenuState | null) => void;
  setSettingsOpen: (open: boolean) => void;
  setWidgetEditor: (value: UiState['widgetEditor']) => void;
  toast: (message: string) => void;
  dismissToast: (index: number) => void;
}

export const useUi = create<UiState>((set) => ({
  activePage: 0,
  searchOpen: false,
  searchQuery: '',
  editMode: false,
  taskView: false,
  allAppsOpen: false,
  overlay: null,
  contextMenu: null,
  settingsOpen: false,
  widgetEditor: null,
  toasts: [],
  setActivePage: (page) => set({ activePage: Math.max(0, page) }),
  setSearch: (open, query = '') => set({ searchOpen: open, searchQuery: query }),
  setEditMode: (value) => set({ editMode: value }),
  setTaskView: (value) => set({ taskView: value }),
  setAllAppsOpen: (value) => set({ allAppsOpen: value }),
  setOverlay: (overlay) => set({ overlay }),
  setContextMenu: (menu) => set({ contextMenu: menu }),
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setWidgetEditor: (value) => set({ widgetEditor: value }),
  toast: (message) =>
    set((state) => ({ toasts: [...state.toasts.slice(-2), message] })),
  dismissToast: (index) =>
    set((state) => ({ toasts: state.toasts.filter((_, i) => i !== index) })),
}));