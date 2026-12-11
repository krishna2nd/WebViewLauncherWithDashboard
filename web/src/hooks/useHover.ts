import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Hover with a small close delay so the pointer can travel from a button into
 * its popover without it snapping shut. Also tracks keyboard focus.
 */
export function useHover(closeDelayMs = 140) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancel = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const show = useCallback(() => {
    cancel();
    setOpen(true);
  }, [cancel]);

  const hide = useCallback(() => {
    cancel();
    timer.current = setTimeout(() => setOpen(false), closeDelayMs);
  }, [cancel, closeDelayMs]);

  useEffect(() => cancel, [cancel]);

  return {
    open,
    setOpen,
    show,
    hide,
    triggerProps: {
      onPointerEnter: show,
      onPointerLeave: hide,
      onFocus: show,
    },
    contentProps: {
      onPointerEnter: show,
      onPointerLeave: hide,
    },
  };
}
