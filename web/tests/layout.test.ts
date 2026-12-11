import { describe, expect, it } from 'vitest';
import {
  defaultLayout,
  layoutReducer,
  sanitizeLayout,
  seedLayout,
  type LayoutState,
} from '../src/store/layout';

const apps = ['a.one', 'b.two', 'c.three', 'com.android.camera', 'com.google.android.dialer'];

function seeded(): LayoutState {
  return seedLayout(defaultLayout(), apps, ['w1', 'w2']);
}

describe('seedLayout', () => {
  it('places apps, widgets and a dock once', () => {
    const layout = seeded();
    expect(layout.dock).toEqual(['com.android.camera', 'com.google.android.dialer']);
    expect(layout.seeded).toBe(true);
    expect(layout.pages).toHaveLength(2);
    const page0 = layout.pages[0];
    expect(page0?.items.filter((item) => item.kind === 'app')).toHaveLength(5);
    expect(page0?.items.some((item) => item.kind === 'widget')).toBe(true);
    expect(layout.dock.length).toBeGreaterThan(0);
    expect(seedLayout(layout, apps, ['w1'])).toBe(layout);
  });

  it('skips hidden apps', () => {
    const hidden = { ...defaultLayout(), hidden: ['b.two'] };
    const layout = seedLayout(hidden, apps, ['w1']);
    expect(layout.pages[0]?.items.some((item) => item.kind === 'app' && item.packageName === 'b.two')).toBe(false);
  });
});

describe('layoutReducer', () => {
  it('moves an item and drops empty trailing pages', () => {
    const layout = seeded();
    const page0 = layout.pages[0]!;
    const firstAppIndex = page0.items.findIndex((item) => item.kind === 'app');
    const moved = layoutReducer(layout, {
      type: 'move',
      from: { page: 0, index: firstAppIndex },
      to: { page: 1, index: 0 },
    });
    expect(moved.pages[1]?.items[0]?.kind).toBe('app');
    expect(moved.pages[0]?.items.some((item) => item.id === page0.items[firstAppIndex]?.id)).toBe(false);
  });

  it('ignores out-of-range moves', () => {
    const layout = seeded();
    expect(layoutReducer(layout, { type: 'move', from: { page: 0, index: 99 }, to: { page: 0, index: 0 } })).toBe(layout);
    expect(layoutReducer(layout, { type: 'move', from: { page: 9, index: 0 }, to: { page: 0, index: 0 } })).toBe(layout);
  });

  it('creates a folder when one app is dropped on another', () => {
    const layout = seeded();
    const page = layout.pages[0]!;
    const appItems = page.items.filter((item) => item.kind === 'app');
    const target = appItems[0]!;
    const source = appItems[1]!;
    const next = layoutReducer(layout, { type: 'combine', page: 0, targetId: target.id, sourceId: source.id });
    const folder = next.pages[0]?.items.find((item) => item.kind === 'folder');
    expect(folder).toBeDefined();
    if (folder?.kind === 'folder') {
      expect(folder.apps.sort()).toEqual(['a.one', 'b.two']);
    }
    expect(next.pages[0]?.items.find((item) => item.id === source.id)).toBeUndefined();
  });

  it('refuses to fold a widget into a folder', () => {
    const layout = seeded();
    const page = layout.pages[0]!;
    const app = page.items.find((item) => item.kind === 'app')!;
    const widget = page.items.find((item) => item.kind === 'widget')!;
    const next = layoutReducer(layout, { type: 'combine', page: 0, targetId: widget.id, sourceId: app.id });
    expect(next).toBe(layout);
  });

  it('renames folders', () => {
    const layout = seeded();
    const appItems = layout.pages[0]!.items.filter((item) => item.kind === 'app');
    const folded = layoutReducer(layout, {
      type: 'combine',
      page: 0,
      targetId: appItems[0]!.id,
      sourceId: appItems[1]!.id,
    });
    const folder = folded.pages[0]!.items.find((item) => item.kind === 'folder')!;
    const final = layoutReducer(folded, { type: 'renameFolder', page: 0, id: folder.id, name: 'Work' });
    const renamed = final.pages[0]?.items.find((item) => item.id === folder.id);
    expect(renamed?.kind === 'folder' && renamed.name).toBe('Work');
  });

  it('removes a package everywhere it appears', () => {
    const layout = seedLayout(defaultLayout(), apps, []);
    const withDock = layoutReducer(layout, { type: 'addToDock', packageName: 'a.one' });
    const removed = layoutReducer(withDock, { type: 'removePackage', packageName: 'a.one' });
    expect(removed.pages.some((page) => page.items.some((item) => item.kind === 'app' && item.packageName === 'a.one'))).toBe(false);
    expect(removed.dock).not.toContain('a.one');
  });

  it('hides and restores packages', () => {
    const layout = seeded();
    const hidden = layoutReducer(layout, { type: 'hide', packageName: 'a.one', hidden: true });
    expect(hidden.hidden).toContain('a.one');
    const restored = layoutReducer(hidden, { type: 'hide', packageName: 'a.one', hidden: false });
    expect(restored.hidden).not.toContain('a.one');
  });

  it('adds apps once and skips hidden ones', () => {
    const layout = seedLayout(defaultLayout(), [], []);
    const added = layoutReducer(layout, { type: 'addApp', page: 0, packageName: 'new.app' });
    expect(added.pages[0]?.items).toHaveLength(1);
    expect(layoutReducer(added, { type: 'addApp', page: 0, packageName: 'new.app' })).toBe(added);
    const hidden = layoutReducer(added, { type: 'hide', packageName: 'new.app', hidden: true });
    expect(layoutReducer(hidden, { type: 'addApp', page: 0, packageName: 'new.app' })).toBe(hidden);
  });

  it('resizes widgets within limits', () => {
    const layout = seeded();
    const widget = layout.pages[0]!.items.find((item) => item.kind === 'widget')!;
    const resized = layoutReducer(layout, { type: 'resizeWidget', page: 0, id: widget.id, span: { w: 9, h: 0 } });
    const item = resized.pages[0]?.items.find((entry) => entry.id === widget.id);
    expect(item?.kind === 'widget' && item.span).toEqual({ w: 6, h: 1 });
  });

  it('swaps pages', () => {
    const layout = seeded();
    const swapped = layoutReducer(layout, { type: 'swapPages', from: 0, to: 1 });
    expect(swapped.pages[0]?.id).toBe(layout.pages[1]?.id);
  });
});

describe('sanitizeLayout', () => {
  it('rejects garbage and keeps the default', () => {
    expect(sanitizeLayout(null).pages).toHaveLength(1);
    expect(sanitizeLayout({ pages: 'no' }).pages).toHaveLength(1);
  });

  it('drops invalid items and clamps widget spans', () => {
    const layout = sanitizeLayout({
      version: 2,
      seeded: true,
      dock: ['x', 4],
      hidden: 'nope',
      pages: [
        {
          id: 'p1',
          items: [
            { id: '1', kind: 'app', packageName: 'ok' },
            { id: '2', kind: 'app' },
            { id: '3', kind: 'widget', widgetId: 'w', span: { w: 99, h: -3 } },
            { id: '4', kind: 'folder', name: 'F', apps: ['a', 5] },
            'garbage',
          ],
        },
      ],
    });
    expect(layout.pages[0]?.items).toHaveLength(3);
    const widget = layout.pages[0]?.items.find((item) => item.kind === 'widget');
    expect(widget?.kind === 'widget' && widget.span).toEqual({ w: 6, h: 1 });
    const folder = layout.pages[0]?.items.find((item) => item.kind === 'folder');
    expect(folder?.kind === 'folder' && folder.apps).toEqual(['a']);
    expect(layout.dock).toEqual(['x']);
    expect(layout.hidden).toEqual([]);
  });
});
