import { useEffect, useState } from 'react';

/**
 * True only while the launcher is actually in front of the user.
 * MainActivity sets window.__auroraVisibility and fires `aurora-visibility`
 * on resume/pause; document.visibilityState covers the desktop browser.
 */
export function useVisibility(): boolean {
  const [visible, setVisible] = useState(() => isVisible());

  useEffect(() => {
    const update = () => setVisible(isVisible());
    document.addEventListener('visibilitychange', update);
    document.addEventListener('aurora-visibility', update);
    return () => {
      document.removeEventListener('visibilitychange', update);
      document.removeEventListener('aurora-visibility', update);
    };
  }, []);

  return visible;
}

function isVisible(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.visibilityState === 'hidden') return false;
  if (typeof window !== 'undefined' && window.__auroraVisibility === false) return false;
  return true;
}
