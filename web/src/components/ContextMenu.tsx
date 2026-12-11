import { useEffect, useRef } from 'react';
import { getBridge } from '../bridge/NativeBridge';
import { useApps } from '../store/apps';
import { useLayout } from '../store/layout';
import { useUi } from '../store/ui';

interface MenuEntry {
  label: string;
  hint?: string;
  danger?: boolean;
  onSelect: () => void;
}

/**
 * Right-click / long-press menu for an app. Keyboard: arrows move, Enter runs,
 * Esc closes. Position is clamped to the viewport.
 */
export function ContextMenu() {
  const menu = useUi((state) => state.contextMenu);
  const close = useUi((state) => state.setContextMenu);
  const apps = useApps((state) => state.apps);
  const layout = useLayout();
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menu) return;
    const node = ref.current;
    node?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  }, [menu]);

  if (!menu) return null;
  const app = apps.find((candidate) => candidate.packageName === menu.packageName);
  const pageIndex = layout.pages.findIndex((page) =>
    page.items.some((item) =>
      item.kind === 'app'
        ? item.packageName === menu.packageName
        : item.kind === 'folder' && item.apps.includes(menu.packageName),
    ),
  );
  const page = layout.pages[pageIndex];
  const item = page?.items.find((candidate) =>
    candidate.kind === 'app'
      ? candidate.packageName === menu.packageName
      : candidate.kind === 'folder' && candidate.apps.includes(menu.packageName),
  );

  const entries: MenuEntry[] = [
    {
      label: 'Open',
      hint: 'Enter',
      onSelect: () => {
        void getBridge().request('launchApp', { packageName: menu.packageName }).catch((error: unknown) =>
          useUi.getState().toast(error instanceof Error ? error.message : 'Could not launch app'),
        );
        close(null);
      },
    },
    {
      label: 'App info',
      onSelect: () => {
        void getBridge().request('openAppInfo', { packageName: menu.packageName });
        close(null);
      },
    },
    {
      label: layout.dock.includes(menu.packageName) ? 'Remove from dock' : 'Add to dock',
      onSelect: () => {
        layout.dispatch(
          layout.dock.includes(menu.packageName)
            ? { type: 'removeFromDock', packageName: menu.packageName }
            : { type: 'addToDock', packageName: menu.packageName },
        );
        close(null);
      },
    },
    {
      label: 'Add to home screen',
      onSelect: () => {
        const pageIndex = Math.max(0, useUi.getState().activePage);
        layout.dispatch({ type: 'addApp', page: pageIndex, packageName: menu.packageName });
        useUi.getState().toast('Added to home screen');
        close(null);
      },
    },
    {
      label: 'Hide from launcher',
      onSelect: () => {
        if (item) layout.dispatch({ type: 'remove', page: pageIndex, id: item.id });
        layout.dispatch({ type: 'removePackage', packageName: menu.packageName });
        layout.dispatch({ type: 'hide', packageName: menu.packageName, hidden: true });
        close(null);
      },
    },
    {
      label: 'Uninstall',
      danger: true,
      onSelect: () => {
        void getBridge().request('uninstallApp', { packageName: menu.packageName });
        close(null);
      },
    },
  ];

  return (
    <div
      className="menu-backdrop"
      onPointerDown={() => close(null)}
      onContextMenu={(event) => {
        event.preventDefault();
        close(null);
      }}
    >
      <div
        ref={ref}
        className="menu"
        role="menu"
        aria-label={`${app?.label ?? menu.packageName} actions`}
        style={{
          left: `${Math.min(menu.x, window.innerWidth - 240)}px`,
          top: `${Math.min(menu.y, window.innerHeight - entries.length * 44 - 24)}px`,
        }}
        onPointerDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          const buttons = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
          const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
          if (event.key === 'Escape') {
            event.stopPropagation();
            close(null);
          } else if (event.key === 'ArrowDown') {
            event.preventDefault();
            buttons[(index + 1) % buttons.length]?.focus();
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            buttons[(index - 1 + buttons.length) % buttons.length]?.focus();
          }
        }}
      >
        <div className="menu__head">
          <strong>{app?.label ?? menu.packageName}</strong>
          <span>{menu.packageName}</span>
        </div>
        {entries.map((entry) => (
          <button
            key={entry.label}
            type="button"
            role="menuitem"
            className={`menu__item ${entry.danger ? 'is-danger' : ''}`}
            onClick={entry.onSelect}
          >
            {entry.label}
            {entry.hint ? <kbd>{entry.hint}</kbd> : null}
          </button>
        ))}
      </div>
    </div>
  );
}
