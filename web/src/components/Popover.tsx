import { useEffect, type ReactNode } from 'react';
import { useFocusTrap } from '../hooks/useFocusManager';

interface PopoverProps {
  open: boolean;
  onClose: () => void;
  label: string;
  align?: 'start' | 'end' | 'center';
  children: ReactNode;
  onPointerEnter?: () => void;
  onPointerLeave?: () => void;
  className?: string;
}

/**
 * Glass popover used by the status bars. role="dialog" with aria-modal="false":
 * it does not block the rest of the launcher, but it traps Tab, closes on Esc
 * and returns focus to the trigger.
 */
export function Popover({
  open,
  onClose,
  label,
  align = 'start',
  children,
  onPointerEnter,
  onPointerLeave,
  className = '',
}: PopoverProps) {
  const trapRef = useFocusTrap(open, onClose);

  useEffect(() => {
    if (!open) return;
    const handler = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('.popover') || target?.closest('[data-popover-trigger]')) return;
      onClose();
    };
    document.addEventListener('pointerdown', handler);
    return () => document.removeEventListener('pointerdown', handler);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      ref={trapRef}
      className={`popover popover--${align} ${className}`}
      role="dialog"
      aria-label={label}
      aria-modal="false"
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      {children}
    </div>
  );
}
