import { useSettings } from '../store/settings';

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
};

export const WALLPAPER_PRESETS = Object.keys(GRADIENTS);

export function Wallpaper() {
  const kind = useSettings((s) => s.wallpaperKind);
  const value = useSettings((s) => s.wallpaperValue);
  const theme = useSettings((s) => s.theme);

  const background =
    kind === 'image' && value
      ? `linear-gradient(160deg, rgba(6,8,16,.55), rgba(6,8,16,.8)), url(${JSON.stringify(value)}) center/cover no-repeat`
      : GRADIENTS[value] ?? GRADIENTS[theme === 'light' ? 'graphite' : 'aurora']!;

  return <div className="wallpaper" style={{ background }} aria-hidden="true" />;
}
