import { resolveTheme, useSettings, type ResolvedTheme } from '../store/settings';

const GRADIENTS: Record<string, string> = {
  aurora:
    'radial-gradient(120% 90% at 12% 0%, #2b1a5e 0%, transparent 55%),' +
    'radial-gradient(100% 80% at 90% 10%, #0f4a5c 0%, transparent 52%),' +
    'radial-gradient(90% 90% at 50% 110%, #3a1240 0%, transparent 60%),' +
    'linear-gradient(160deg, #0a0e1c 0%, #101528 45%, #070a14 100%)',
  sunset:
    'radial-gradient(100% 80% at 20% 0%, #51203a 0%, transparent 55%),' +
    'radial-gradient(90% 80% at 90% 20%, #6b3a1d 0%, transparent 50%),' +
    'linear-gradient(160deg, #120c16 0%, #1b1018 50%, #0b080e 100%)',
  ocean:
    'radial-gradient(110% 80% at 10% 10%, #0b3a4a 0%, transparent 55%),' +
    'radial-gradient(90% 80% at 90% 0%, #123a6b 0%, transparent 50%),' +
    'linear-gradient(160deg, #071018 0%, #0a1826 55%, #050a12 100%)',
  graphite:
    'radial-gradient(120% 90% at 50% 0%, #232a3d 0%, transparent 60%),' +
    'linear-gradient(160deg, #0e1118 0%, #161a24 60%, #080a0f 100%)',
  daylight:
    'radial-gradient(80% 60% at 10% 0%, rgba(150, 178, 255, 0.65) 0%, transparent 60%),' +
    'radial-gradient(70% 60% at 92% 6%, rgba(255, 206, 168, 0.5) 0%, transparent 58%),' +
    'linear-gradient(160deg, #eef2fb 0%, #dfe6f5 55%, #c9d4ea 100%)',
  fluorescent:
    'radial-gradient(75% 60% at 12% 0%, rgba(198, 255, 46, 0.42) 0%, transparent 60%),' +
    'radial-gradient(70% 60% at 92% 8%, rgba(24, 232, 200, 0.34) 0%, transparent 58%),' +
    'radial-gradient(85% 70% at 50% 112%, rgba(126, 255, 92, 0.22) 0%, transparent 62%),' +
    'linear-gradient(160deg, #041005 0%, #06180c 50%, #020803 100%)',
  vibrant:
    'radial-gradient(100% 80% at 15% 0%, #4a0f45 0%, transparent 55%),' +
    'radial-gradient(90% 80% at 88% 8%, #3b1173 0%, transparent 52%),' +
    'radial-gradient(90% 90% at 50% 110%, #5c0a2e 0%, transparent 60%),' +
    'linear-gradient(160deg, #150618 0%, #1a0a26 50%, #0a0410 100%)',
};

/** Gradient that belongs to each theme. Picking a theme switches to it. */
export const WALLPAPER_FOR_THEME: Record<ResolvedTheme, string> = {
  dark: 'aurora',
  light: 'daylight',
  fluorescent: 'fluorescent',
  vibrant: 'vibrant',
  sunset: 'sunset',
  ocean: 'ocean',
};

export const WALLPAPER_PRESETS = Object.keys(GRADIENTS);

export function Wallpaper() {
  const kind = useSettings((s) => s.wallpaperKind);
  const value = useSettings((s) => s.wallpaperValue);
  const theme = useSettings((s) => s.theme);
  const resolved = resolveTheme(theme);

  const background =
    kind === 'image' && value
      ? `linear-gradient(160deg, rgba(6,8,16,.55), rgba(6,8,16,.8)), url(${JSON.stringify(value)}) center/cover no-repeat`
      : GRADIENTS[value] ?? GRADIENTS[WALLPAPER_FOR_THEME[resolved]]!;

  return <div className="wallpaper" style={{ background }} aria-hidden="true" />;
}
