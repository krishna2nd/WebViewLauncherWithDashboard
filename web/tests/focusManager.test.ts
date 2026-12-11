import { describe, expect, it } from 'vitest';
import { computeNextIndex, isNavKey, tabIndexFor } from '../src/hooks/focusManager';

describe('computeNextIndex', () => {
  const grid = { cols: 3, count: 7 }; // 3 + 3 + 1

  it('moves within a row', () => {
    expect(computeNextIndex(0, 'ArrowRight', grid)).toBe(1);
    expect(computeNextIndex(2, 'ArrowLeft', grid)).toBe(1);
  });

  it('does not wrap horizontally', () => {
    expect(computeNextIndex(2, 'ArrowRight', grid)).toBe(3);
    expect(computeNextIndex(0, 'ArrowLeft', grid)).toBe(0);
    expect(computeNextIndex(6, 'ArrowRight', grid)).toBe(6);
  });

  it('moves between rows and clamps to the last item', () => {
    expect(computeNextIndex(1, 'ArrowDown', grid)).toBe(4);
    expect(computeNextIndex(4, 'ArrowDown', grid)).toBe(6);
    expect(computeNextIndex(6, 'ArrowUp', grid)).toBe(3);
    expect(computeNextIndex(1, 'ArrowUp', grid)).toBe(1);
  });

  it('supports Home and End', () => {
    expect(computeNextIndex(5, 'Home', grid)).toBe(0);
    expect(computeNextIndex(0, 'End', grid)).toBe(6);
  });

  it('handles empty and stale indexes safely', () => {
    expect(computeNextIndex(0, 'ArrowRight', { cols: 4, count: 0 })).toBe(-1);
    expect(computeNextIndex(99, 'ArrowRight', { cols: 2, count: 4 })).toBe(3);
    expect(computeNextIndex(-5, 'ArrowDown', { cols: 2, count: 4 })).toBe(2);
  });

  it('treats a single item grid as stable', () => {
    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'] as const) {
      expect(computeNextIndex(0, key, { cols: 5, count: 1 })).toBe(0);
    }
  });
});

describe('helpers', () => {
  it('recognises navigation keys only', () => {
    expect(isNavKey('ArrowUp')).toBe(true);
    expect(isNavKey('Enter')).toBe(false);
  });

  it('gives exactly one roving tab stop', () => {
    expect(tabIndexFor(2, 2)).toBe(0);
    expect(tabIndexFor(1, 2)).toBe(-1);
  });
});
