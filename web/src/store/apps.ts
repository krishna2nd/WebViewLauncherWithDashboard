import { create } from 'zustand';
import { getBridge } from '../bridge/NativeBridge';
import type { InstalledApp } from '../bridge/types';
import { getCachedIcon, putCachedIcon } from '../services/iconCache';

interface AppsState {
  apps: InstalledApp[];
  loading: boolean;
  error: string | null;
  icons: Record<string, string | null>;
  iconRequests: Set<string>;
  load: () => Promise<void>;
  loadIcon: (packageName: string) => Promise<string | null>;
  byPackage: (packageName: string) => InstalledApp | undefined;
}

export const useApps = create<AppsState>((set, get) => ({
  apps: [],
  loading: false,
  error: null,
  icons: {},
  iconRequests: new Set(),

  load: async () => {
    if (get().loading) return;
    set({ loading: true, error: null });
    try {
      const apps = await getBridge().request('getInstalledApps', {});
      set({ apps, loading: false });
    } catch (error) {
      set({
        loading: false,
        error: error instanceof Error ? error.message : 'Could not read installed apps',
      });
    }
  },

  loadIcon: async (packageName) => {
    const state = get();
    if (packageName in state.icons) return state.icons[packageName] ?? null;
    if (state.iconRequests.has(packageName)) return null;

    const cached = await getCachedIcon(packageName);
    if (cached) {
      set((s) => ({ icons: { ...s.icons, [packageName]: cached } }));
      return cached;
    }

    set((s) => {
      const next = new Set(s.iconRequests);
      next.add(packageName);
      return { iconRequests: next };
    });
    try {
      const { icon } = await getBridge().request('getAppIcon', { packageName });
      if (icon) await putCachedIcon(packageName, icon);
      set((s) => ({ icons: { ...s.icons, [packageName]: icon } }));
      return icon;
    } catch {
      set((s) => ({ icons: { ...s.icons, [packageName]: null } }));
      return null;
    } finally {
      set((s) => {
        const next = new Set(s.iconRequests);
        next.delete(packageName);
        return { iconRequests: next };
      });
    }
  },

  byPackage: (packageName) => get().apps.find((app) => app.packageName === packageName),
}));
