/**
 * Pure spatial-navigation math, unit-tested in tests/focusManager.test.ts.
 * Keeps grid maths out of React so it is cheap to reason about.
 */
export type NavKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | 'Home' | 'End';

export interface GridGeometry {
  cols: number;
  count: number;
}

/** Returns the next focus index, clamped to the grid. */
export function computeNextIndex(current: number, key: NavKey, { cols, count }: GridGeometry): number {
  if (count <= 0) return -1;
  const safeCols = Math.max(1, cols);
  const index = Math.min(Math.max(current, 0), count - 1);
  const row = Math.floor(index / safeCols);
  const col = index % safeCols;
  const lastRow = Math.floor((count - 1) / safeCols);
  const lastCol = (count - 1) % safeCols;

  switch (key) {
    case 'ArrowLeft':
      if (col > 0) return index - 1;
      return index; // caller may flip the page
    case 'ArrowRight':
      return col < lastCol || row < lastRow ? Math.min(index + 1, count - 1) : index;
    case 'ArrowUp':
      if (row > 0) return index - safeCols;
      return index;
    case 'ArrowDown': {
      if (row < lastRow) {
        const candidate = index + safeCols;
        return candidate < count ? candidate : count - 1;
      }
      return index;
    }
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return index;
  }
}

export function isNavKey(key: string): key is NavKey {
  return ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key);
}

/** Roving tabindex: exactly one grid item is in the tab order. */
export function tabIndexFor(index: number, focusedIndex: number): 0 | -1 {
  return index === focusedIndex ? 0 : -1;
}
