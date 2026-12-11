import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemeMode = 'dark' | 'light' | 'auto';
export type BannerPosition = 'top' | 'bottom' | 'hidden';

export interface Settings {
  theme: ThemeMode;
  accent: string;
  wallpaperKind: 'gradient' | 'image';
  wallpaperValue: string;
  blur: number;
  iconSize: number;
  gridCols: number;
  gridRows: number;
  /** 0 = off, 0.5 = fast, 1 = normal, 1.5 = slow (duration multiplier). */
  animationSpeed: number;
  bannerPosition: BannerPosition;
  use24Hour: boolean;
  showSeconds: boolean;
  refreshIntervalMs: number;
  marketProvider: 'mock' | 'native';
  marketEndpoint: string;
  marketApiKey: string;
  reduceMotion: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  accent: '#7c5cff',
  wallpaperKind: 'gradient',
  wallpaperValue: 'aurora',
  blur: 18,
  iconSize: 56,
  gridCols: 5,
  gridRows: 4,
  animationSpeed: 1,
  bannerPosition: 'top',
  use24Hour: true,
  showSeconds: true,
  refreshIntervalMs: 10_000,
  marketProvider: 'mock',
  marketEndpoint: '',
  marketApiKey: '',
  reduceMotion: false,
};

interface SettingsState extends Settings {
  patch: (patch: Partial<Settings>) => void;
  reset: () => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      patch: (patch) => set(patch),
      reset: () => set({ ...DEFAULT_SETTINGS }),
    }),
    {
      name: 'aurora.settings',
      version: 1,
    },
  ),
);

export function resolveTheme(mode: ThemeMode): 'dark' | 'light' {
  if (mode !== 'auto') return mode;
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}
