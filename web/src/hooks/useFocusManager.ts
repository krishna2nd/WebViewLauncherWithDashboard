import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { computeNextIndex, isNavKey, type GridGeometry, type NavKey } from './focusManager';

interface FocusManagerOptions extends GridGeometry {
  active: boolean;
  onActivate?: (index: number, item: HTMLElement) => void;
  onEdge?: (direction: 'left' | 'right') => void;
  onEscape?: () => void;
}

/**
 * Roving-tabindex focus manager for the app grid. Arrow keys move focus,
 * Home/End jump to the ends, Enter/Space launch, Escape bubbles to the caller.
 * Focus is moved with `element.focus()` only after the index changes, so mouse
 * users never get scroll jumps.
 */
export function useFocusManager({ cols, count, active, onActivate, onEdge, onEscape }: FocusManagerOptions) {
  const [focusedIndex, setFocusedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const shouldFocus = useRef(false);

  useEffect(() => {
    setFocusedIndex((index) => Math.min(index, Math.max(0, count - 1)));
  }, [count]);

  useEffect(() => {
    if (!shouldFocus.current) return;
    shouldFocus.current = false;
    const node = containerRef.current?.querySelector<HTMLElement>(`[data-focus-index="${focusedIndex}"]`);
    node?.focus({ preventScroll: true });
    // jsdom has no scrollIntoView; real WebViews do.
    node?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [focusedIndex]);

  const focusItem = useCallback((index: number) => {
    shouldFocus.current = true;
    setFocusedIndex(Math.max(0, index));
  }, []);

  const onKeyDown = useCallback(
    (event: ReactKeyboardEvent) => {
      if (!active) return;
      if (event.key === 'Escape') {
        onEscape?.();
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') {
        const node = event.target as HTMLElement;
        const raw = node.closest<HTMLElement>('[data-focus-index]')?.dataset.focusIndex;
        const index = raw === undefined ? focusedIndex : Number(raw);
        if (onActivate) {
          event.preventDefault();
          onActivate(index, node);
        }
        return;
      }
      if (!isNavKey(event.key)) return;
      const next = computeNextIndex(focusedIndex, event.key as NavKey, { cols, count });
      if (next === focusedIndex) {
        if (event.key === 'ArrowLeft') onEdge?.('left');
        if (event.key === 'ArrowRight') onEdge?.('right');
        return;
      }
      event.preventDefault();
      focusItem(next);
    },
    [active, cols, count, focusedIndex, focusItem, onActivate, onEdge, onEscape],
  );

  return { focusedIndex, focusItem, containerRef, onKeyDown, tabIndexFor: (index: number) => (index === focusedIndex ? 0 : -1) };
}

/** Minimal focus trap for popovers and modals. */
export function useFocusTrap(active: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!active) return;
    const node = ref.current;
    if (!node) return;
    const previous = document.activeElement as HTMLElement | null;
    const focusables = () =>
      Array.from(
        node.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);

    focusables()[0]?.focus({ preventScroll: true });

    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handler, true);
    return () => {
      document.removeEventListener('keydown', handler, true);
      previous?.focus({ preventScroll: true });
    };
  }, [active]);

  return ref;
}
