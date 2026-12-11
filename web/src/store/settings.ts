import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemeMode = 'dark' | 'light' | 'auto' | 'fluorescent' | 'vibrant' | 'sunset' | 'ocean';
export type ResolvedTheme = Exclude<ThemeMode, 'auto'>;
export type ThemeScheme = 'dark' | 'light';
export type BannerPosition = 'top' | 'bottom' | 'hidden';

export interface ThemePreset {
  id: ThemeMode;
  label: string;
  hint: string;
  scheme: ThemeScheme;
  /** Default accent applied when the preset is selected. */
  accent: string;
}

/** Every selectable theme. `scheme` is what the WebView and widgets use. */
export const THEME_PRESETS: ThemePreset[] = [
  { id: 'dark', label: 'Dark', hint: 'Deep navy glass', scheme: 'dark', accent: '#7c5cff' },
  { id: 'light', label: 'Light', hint: 'Soft daylight', scheme: 'light', accent: '#5b3df5' },
  { id: 'fluorescent', label: 'Fluorescent', hint: 'Neon lime on black', scheme: 'dark', accent: '#c6ff2e' },
  { id: 'vibrant', label: 'Vibrant', hint: 'Hot magenta and violet', scheme: 'dark', accent: '#ff3dbf' },
  { id: 'sunset', label: 'Sunset', hint: 'Orange and rose glow', scheme: 'dark', accent: '#ff7a1a' },
  { id: 'ocean', label: 'Ocean', hint: 'Cyan and deep blue', scheme: 'dark', accent: '#22d3ee' },
  { id: 'auto', label: 'Auto', hint: 'Follows the system', scheme: 'dark', accent: '#7c5cff' },
];

const THEME_SCHEMES: Record<ThemeMode, ThemeScheme> = Object.fromEntries(
  THEME_PRESETS.map((preset) => [preset.id, preset.scheme]),
) as Record<ThemeMode, ThemeScheme>;

export interface Settings {
  theme: ThemeMode;
  accent: string;
  wallpaperKind: 'gradient' | 'image';
  wallpaperValue: string;
  blur: number;
  iconSize: number;
  gridWidth: number;
  gridWidthPx: number;
  gridHeightPx: number;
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
  onboarded: boolean;
  haptics: boolean;
  sounds: boolean;
  updateEndpoint: string;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  accent: '#7c5cff',
  wallpaperKind: 'gradient',
  wallpaperValue: 'aurora',
  blur: 18,
  iconSize: 72,
  gridWidth: 100,
  gridWidthPx: 0,
  gridHeightPx: 0,
  gridCols: 8,
  gridRows: 3,
  animationSpeed: 1,
  bannerPosition: 'top',
  use24Hour: true,
  showSeconds: true,
  refreshIntervalMs: 10_000,
  marketProvider: 'mock',
  marketEndpoint: '',
  marketApiKey: '',
  reduceMotion: false,
  onboarded: false,
  haptics: true,
  sounds: false,
  updateEndpoint: '',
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
      version: 4,
      migrate: (persisted: unknown) => {
        const previous = persisted as Partial<Settings>;
        const merged = { ...DEFAULT_SETTINGS, ...previous };
        // Upgrade old default grid/icon values to the TV/desktop-friendly defaults.
        if (previous.gridCols === 5) merged.gridCols = DEFAULT_SETTINGS.gridCols;
        if (previous.gridRows === 4) merged.gridRows = DEFAULT_SETTINGS.gridRows;
        if (previous.iconSize === 56) merged.iconSize = DEFAULT_SETTINGS.iconSize;
        if (previous.gridWidthPx === undefined) merged.gridWidthPx = DEFAULT_SETTINGS.gridWidthPx;
        if (previous.gridHeightPx === undefined) merged.gridHeightPx = DEFAULT_SETTINGS.gridHeightPx;
        return merged;
      }
    },
  ),
);

/** Returns the light/dark scheme for a mode; `auto` reads the system setting. */
export function resolveScheme(mode: ThemeMode): ThemeScheme {
  if (mode !== 'auto') return THEME_SCHEMES[mode] ?? 'dark';
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

/** Returns the theme name that goes on `data-theme`. */
export function resolveTheme(mode: ThemeMode): ResolvedTheme {
  return mode === 'auto' ? resolveScheme(mode) : (mode as ResolvedTheme);
}

/** Default accent colour for a theme preset. */
export function themeAccent(mode: ThemeMode): string {
  return THEME_PRESETS.find((preset) => preset.id === mode)?.accent ?? '#7c5cff';
}
