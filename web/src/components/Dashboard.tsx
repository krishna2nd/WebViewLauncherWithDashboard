import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react';
import { getBridge } from '../bridge/NativeBridge';
import { useFocusTrap } from '../hooks/useFocusManager';
import { useFocusManager } from '../hooks/useFocusManager';
import { useApps } from '../store/apps';
import { useLayout, type FolderItem, type LayoutItem } from '../store/layout';
import { useSettings } from '../store/settings';
import { useUi } from '../store/ui';
import { useWidgets } from '../store/widgets';
import { WIDGET_CATALOG } from '../widgets/registry';
import { AppIcon } from './AppIcon';
import { WidgetHost } from '../widgets/WidgetHost';

interface DragState {
  active: boolean;
  packageName: string;
  itemId: string;
  index: number;
  x: number;
  y: number;
  icon: string | null;
  overItemId: string | null;
}

function useDraggable() {
  const dragRef = useRef<{
    startX: number;
    startY: number;
    packageName: string;
    itemId: string;
    index: number;
    pointerId: number;
  } | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const icons = useApps((state) => state.icons);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>, item: { packageName: string; itemId: string; index: number }) => {
      if (event.button !== 0) return;
      dragRef.current = {
        startX: event.clientX,
        startY: event.clientY,
        pointerId: event.pointerId,
        ...item,
      };
    },
    [],
  );

  useEffect(() => {
    const move = (event: PointerEvent) => {
      const pending = dragRef.current;
      if (!pending) return;
      const distance = Math.hypot(event.clientX - pending.startX, event.clientY - pending.startY);
      setDrag((current) => {
        if (!current && distance < 9) return current;
        const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-item-id]');
        return {
          active: true,
          packageName: pending.packageName,
          itemId: pending.itemId,
          index: pending.index,
          x: event.clientX,
          y: event.clientY,
          icon: icons[pending.packageName] ?? null,
          overItemId: target && target.dataset.itemId !== pending.itemId ? target.dataset.itemId ?? null : null,
        };
      });
    };
    const up = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [icons]);

  return { drag, setDrag, onPointerDown };
}

function DockIcon({ packageName }: { packageName: string }) {
  const label = useApps((state) => state.apps.find((app) => app.packageName === packageName)?.label ?? packageName);
  const icon = useApps((state) => state.icons[packageName]);
  const loadIcon = useApps((state) => state.loadIcon);
  const toast = useUi((state) => state.toast);
  const size = useSettings((state) => state.iconSize);

  useEffect(() => {
    if (icon === undefined) void loadIcon(packageName);
  }, [icon, loadIcon, packageName]);

  return (
    <button
      type="button"
      className="dock__item"
      aria-label={label}
      style={{ ['--icon-size' as string]: `${size - 8}px` }}
      onClick={() =>
        void getBridge()
          .request('launchApp', { packageName })
          .catch((error: unknown) => toast(error instanceof Error ? error.message : 'Could not launch app'))
      }
    >
      {icon ? <img src={icon} alt="" draggable={false} width={size - 8} height={size - 8} /> : <span className="dock__fallback">{label.slice(0, 1)}</span>}
    </button>
  );
}

function FolderOverlay({ folder, onClose }: { folder: FolderItem; onClose: () => void }) {
  const apps = useApps((state) => state.apps);
  const icons = useApps((state) => state.icons);
  const loadIcon = useApps((state) => state.loadIcon);
  const toast = useUi((state) => state.toast);
  const dispatch = useLayout((state) => state.dispatch);
  const pages = useLayout((state) => state.pages);
  const pageIndex = pages.findIndex((page) => page.items.some((item) => item.id === folder.id));
  const trapRef = useFocusTrap(true, onClose);
  const [name, setName] = useState(folder.name);

  useEffect(() => {
    for (const pkg of folder.apps) if (icons[pkg] === undefined) void loadIcon(pkg);
  }, [folder.apps, icons, loadIcon]);

  return (
    <div className="folder-backdrop" onPointerDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <div className="folder glass" ref={trapRef} role="dialog" aria-modal="true" aria-label={`Folder ${folder.name}`}>
        <header className="folder__head">
          <input
            value={name}
            aria-label="Folder name"
            onChange={(event) => setName(event.target.value)}
            onBlur={() => {
              const trimmed = name.trim() || 'Folder';
              dispatch({ type: 'renameFolder', page: pageIndex, id: folder.id, name: trimmed });
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.currentTarget.blur();
                onClose();
              }
            }}
          />
          <button type="button" className="button button--small" onClick={onClose}>Close</button>
        </header>
        <div className="folder__grid">
          {folder.apps.map((pkg) => {
            const app = apps.find((candidate) => candidate.packageName === pkg);
            return (
              <button
                key={pkg}
                type="button"
                className="folder__app"
                onClick={() => {
                  onClose();
                  void getBridge()
                    .request('launchApp', { packageName: pkg })
                    .catch((error: unknown) => toast(error instanceof Error ? error.message : 'Could not launch app'));
                }}
              >
                <span className="folder__icon">
                  {icons[pkg] ? <img src={icons[pkg] ?? ''} alt="" width={40} height={40} /> : null}
                </span>
                <span>{app?.label ?? pkg}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function Dashboard() {
  const pages = useLayout((state) => state.pages);
  const dock = useLayout((state) => state.dock);
  const dispatch = useLayout((state) => state.dispatch);
  const apps = useApps((state) => state.apps);
  const gridCols = useSettings((state) => state.gridCols);
  const gridRows = useSettings((state) => state.gridRows);
  const gridWidth = useSettings((state) => state.gridWidth);
  const iconSize = useSettings((state) => state.iconSize);
  const editMode = useUi((state) => state.editMode);
  const setEditMode = useUi((state) => state.setEditMode);
  const activePage = useUi((state) => state.activePage);
  const setActivePage = useUi((state) => state.setActivePage);
  const setContextMenu = useUi((state) => state.setContextMenu);
  const taskView = useUi((state) => state.taskView);
  const searchOpen = useUi((state) => state.searchOpen);
  const setWidgetEditor = useUi((state) => state.setWidgetEditor);
  const toast = useUi((state) => state.toast);
  const addWidgetInstance = useWidgets((state) => state.add);
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);

  const pageIndex = Math.min(activePage, Math.max(0, pages.length - 1));
  const currentPage = pages[pageIndex];
  const { drag, setDrag, onPointerDown } = useDraggable();
  const scrollLock = useRef(0);

  const itemLabel = useCallback(
    (item: LayoutItem): string => {
      if (item.kind === 'app') return apps.find((app) => app.packageName === item.packageName)?.label ?? item.packageName;
      if (item.kind === 'folder') return item.name;
      if (item.kind === 'shortcut') return item.label;
      return useWidgets.getState().instances.find((instance) => instance.id === item.widgetId)?.title ?? 'Widget';
    },
    [apps],
  );

  const launch = useCallback(
    (packageName: string) => {
      void getBridge()
        .request('launchApp', { packageName })
        .catch((error: unknown) => toast(error instanceof Error ? error.message : 'Could not launch app'));
    },
    [toast],
  );

  const goToPage = useCallback(
    (next: number) => {
      if (pages.length === 0) return;
      const wrapped = Math.min(Math.max(next, 0), pages.length - 1);
      setActivePage(wrapped);
    },
    [pages.length, setActivePage],
  );

  const focus = useFocusManager({
    cols: gridCols,
    count: currentPage?.items.length ?? 0,
    active: !taskView && !searchOpen && !openFolderId,
    onEdge: (direction) => goToPage(direction === 'left' ? pageIndex - 1 : pageIndex + 1),
    onActivate: (index) => {
      const item = currentPage?.items[index];
      if (!item) return;
      if (item.kind === 'app') launch(item.packageName);
      else if (item.kind === 'folder') setOpenFolderId(item.id);
      else if (item.kind === 'shortcut') {
        const sc = item as { target: string; value?: string };
        if (sc.target === 'allApps') useUi.getState().setAllAppsOpen(true);
        else if (sc.target === 'settings') void getBridge().request('openSettings', { type: (sc.value ?? 'app') as any }).catch((e: unknown) => toast(e instanceof Error ? e.message : 'Could not open settings'));
        else if (sc.target === 'web' && sc.value) void getBridge().request('openUrl', { url: sc.value }).catch((e: unknown) => toast(e instanceof Error ? e.message : 'Could not open link'));
      }
      else if (editMode) setWidgetEditor({ mode: 'edit', instanceId: item.widgetId });
    },
  });

  const completeDrag = useCallback(
    (state: DragState) => {
      const page = useLayout.getState().pages[pageIndex];
      if (!page) return;
      const targetId = state.overItemId;
      if (!targetId || targetId === state.itemId) return;
      const target = page.items.find((item) => item.id === targetId);
      const source = page.items.find((item) => item.id === state.itemId);
      if (!target || !source) return;
      const targetIndex = page.items.findIndex((item) => item.id === targetId);
      if (source.kind === 'app' && target.kind === 'app') {
        // Drop one app onto another: make a folder.
        dispatch({ type: 'combine', page: pageIndex, targetId, sourceId: source.id });
        useUi.getState().toast('Folder created');
      } else {
        dispatch({
          type: 'move',
          from: { page: pageIndex, index: state.index },
          to: { page: pageIndex, index: targetIndex },
        });
      }
    },
    [dispatch, pageIndex],
  );

  useEffect(() => {
    if (!drag) return;
    const finish = () => {
      if (drag.active) completeDrag(drag);
      setDrag(null);
    };
    window.addEventListener('pointerup', finish, { once: true });
    return () => window.removeEventListener('pointerup', finish);
  }, [drag, completeDrag, setDrag]);

  // Trackpad / shift-wheel page switching.
  const onWheel = (event: ReactWheelEvent) => {
    if (Math.abs(event.deltaX) < Math.abs(event.deltaY) * 0.8) return;
    const now = Date.now();
    if (now - scrollLock.current < 450 || Math.abs(event.deltaX) < 24) return;
    scrollLock.current = now;
    goToPage(pageIndex + (event.deltaX > 0 ? 1 : -1));
  };

  // Horizontal pointer swipe on the page background.
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onSwipeStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('[data-item-id], button, a, input')) return;
    swipe.current = { x: event.clientX, y: event.clientY };
  };
  const onSwipeEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!swipe.current) return;
    const dx = event.clientX - swipe.current.x;
    const dy = event.clientY - swipe.current.y;
    swipe.current = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) goToPage(pageIndex + (dx < 0 ? 1 : -1));
  };

  const addWidget = (definitionId: string) => {
    const definition = WIDGET_CATALOG.find((entry) => entry.id === definitionId);
    if (!definition) return;
    const instanceId = addWidgetInstance(definition.id, definition.title, { ...definition.defaultConfig }, definition.permissions);
    dispatch({ type: 'addWidget', page: pageIndex, widgetId: instanceId, span: definition.size });
    setCatalogOpen(false);
    toast(`${definition.title} widget added`);
  };

  return (
    <div
      className="dashboard"
      onWheel={onWheel}
      onPointerDown={onSwipeStart}
      onPointerUp={onSwipeEnd}
    >
      <div className="dashboard__toolbar">
        <button
          type="button"
          className="search-trigger"
          onClick={() => useUi.getState().setSearch(true)}
          aria-label="Search apps"
        >
          <span aria-hidden="true">⌕</span>
          <span>Search apps</span>
          <kbd>/</kbd>
        </button>
        <div className="dashboard__toolbar-actions">
          <button type="button" className="icon-button" aria-label="Previous page" onClick={() => goToPage(pageIndex - 1)} disabled={pageIndex === 0}>
            ‹
          </button>
          <button type="button" className="icon-button" aria-label="Next page" onClick={() => goToPage(pageIndex + 1)} disabled={pageIndex >= pages.length - 1}>
            ›
          </button>
        </div>
      </div>

      <div className="pages" style={{ ['--cols' as string]: gridCols }}>
        <div className="pages__track" style={{ transform: `translate3d(-${pageIndex * 100}%, 0, 0)` }}>
          {pages.map((page, index) => (
            <section
              key={page.id}
              className="page"
              aria-label={`Page ${index + 1} of ${pages.length}`}
              aria-hidden={index !== pageIndex}
              style={{ ['--rows' as string]: gridRows }}
            >
              <div
                ref={index === pageIndex ? focus.containerRef : undefined}
                className={`grid ${editMode ? 'is-editing' : ''} ${drag?.active ? 'is-dragging' : ''}`}
                style={{ ['--cols' as string]: gridCols, ['--icon-size' as string]: `${iconSize}px`, maxWidth: `${gridWidth}%`, margin: '0 auto' }}
                role="group"
                aria-label="Apps and widgets"
                tabIndex={-1}
                onKeyDown={(event) => {
                  focus.onKeyDown(event);
                  if (event.key === 'F2' && currentPage) {
                    const item = currentPage.items[focus.focusedIndex];
                    if (item?.kind === 'folder') {
                      event.preventDefault();
                      setOpenFolderId(item.id);
                    }
                    return;
                  }
                  if (editMode && currentPage && (event.key === 'Delete' || event.key === 'Backspace')) {
                    const focused = focus.focusedIndex;
                    const item = currentPage.items[focused];
                    if (item) {
                      event.preventDefault();
                      dispatch({ type: 'remove', page: pageIndex, id: item.id });
                      toast(`${itemLabel(item)} removed`);
                    }
                  }
                }}
              >
                {page.items.map((item, itemIndex) => {
                  if (item.kind === 'app') {
                    const app = apps.find((candidate) => candidate.packageName === item.packageName);
                    return (
                      <AppIcon
                        key={item.id}
                        packageName={item.packageName}
                        label={app?.label ?? item.packageName}
                        index={itemIndex}
                        itemId={item.id}
                        tabIndex={focus.tabIndexFor(itemIndex)}
                        editMode={editMode}
                        size={iconSize}
                        onOpen={() => launch(item.packageName)}
                        onContextMenu={({ clientX, clientY }) => setContextMenu({ packageName: item.packageName, x: clientX, y: clientY })}
                        onPointerDown={(event) => onPointerDown(event, { packageName: item.packageName, itemId: item.id, index: itemIndex })}
                        onMove={(direction) =>
                          dispatch({
                            type: 'move',
                            from: { page: pageIndex, index: itemIndex },
                            to: { page: pageIndex, index: itemIndex + direction },
                          })
                        }
                      />
                    );
                  }
                  if (item.kind === 'folder') {
                    return (
                      <div
                        key={item.id}
                        className={`folder-tile ${drag?.overItemId === item.id ? 'is-drop-target' : ''}`}
                        data-item-id={item.id}
                        data-focus-index={itemIndex}
                        style={{ ['--icon-size' as string]: `${iconSize}px` }}
                      >
                        <button
                          type="button"
                          className="folder-tile__button"
                          tabIndex={editMode ? -1 : focus.tabIndexFor(itemIndex)}
                          aria-label={`Folder ${item.name}, ${item.apps.length} apps`}
                          onClick={() => setOpenFolderId(item.id)}
                          onContextMenu={(event) => {
                            const first = item.apps[0];
                            if (first) setContextMenu({ packageName: first, x: event.clientX, y: event.clientY });
                          }}
                        >
                          <span className="folder-tile__icons">
                            {item.apps.slice(0, 4).map((pkg) => (
                              <span key={pkg} className="folder-tile__mini">
                                <MiniIcon packageName={pkg} size={Math.round(iconSize * 0.42)} />
                              </span>
                            ))}
                          </span>
                          <span className="app-tile__label">{item.name}</span>
                        </button>
                      </div>
                    );
                  }
                  if (item.kind === 'shortcut') {
                    const sc = item as { id: string; target: string; label: string; value?: string };
                    const icon = sc.target === 'settings' ? '⚙' : sc.target === 'allApps' ? '◫' : '🌐';
                    let favicon: string | null = null;
                    if (sc.target === 'web' && sc.value) {
                      try { favicon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(new URL(sc.value).hostname)}&sz=64`; } catch { favicon = null; }
                    }
                    return (
                      <div
                        key={item.id}
                        className={`app-tile ${editMode ? 'is-editing' : ''}`}
                        style={{ ['--icon-size' as string]: `${iconSize}px`, ['--i' as string]: itemIndex }}
                        data-item-id={item.id}
                        data-focus-index={itemIndex}
                      >
                        <button
                          type="button"
                          className="app-tile__button"
                          tabIndex={editMode ? -1 : focus.tabIndexFor(itemIndex)}
                          aria-label={sc.label}
                          onClick={() => {
                            if (sc.target === 'allApps') useUi.getState().setAllAppsOpen(true);
                            else if (sc.target === 'settings') void getBridge().request('openSettings', { type: (sc.value ?? 'app') as any }).catch((e: unknown) => toast(e instanceof Error ? e.message : 'Could not open settings'));
                            else if (sc.target === 'web' && sc.value) void getBridge().request('openUrl', { url: sc.value }).catch((e: unknown) => toast(e instanceof Error ? e.message : 'Could not open link'));
                          }}
                          onContextMenu={(event) => {
                            event.preventDefault();
                          }}
                        >
                          <span className="app-tile__icon">
                            {favicon ? <img src={favicon} alt="" width={iconSize} height={iconSize} onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} /> : <span className="app-tile__placeholder" aria-hidden="true">{icon}</span>}
                          </span>
                          <span className="app-tile__label">{sc.label}</span>
                        </button>
                        {editMode ? (
                          <div className="app-tile__edit">
                            <button type="button" className="icon-button" aria-label={`Remove ${sc.label}`} onClick={() => dispatch({ type: 'remove', page: pageIndex, id: item.id })}>✕</button>
                            <button type="button" className="icon-button" aria-label={`Move ${sc.label} left`} onClick={() => dispatch({ type: 'move', from: { page: pageIndex, index: itemIndex }, to: { page: pageIndex, index: itemIndex - 1 } })}>‹</button>
                            <button type="button" className="icon-button" aria-label={`Move ${sc.label} right`} onClick={() => dispatch({ type: 'move', from: { page: pageIndex, index: itemIndex }, to: { page: pageIndex, index: itemIndex + 1 } })}>›</button>
                          </div>
                        ) : null}
                      </div>
                    );
                  }
                  return (
                    <div
                      key={item.id}
                      className={`widget-slot ${drag?.overItemId === item.id ? 'is-drop-target' : ''}`}
                      data-item-id={item.id}
                      data-focus-index={itemIndex}
                      style={{ gridColumn: `span ${item.span.w}`, gridRow: `span ${item.span.h}` }}
                    >
                      <WidgetHost item={item} active={index === pageIndex && !taskView} />
                      {editMode ? (
                        <div className="widget-slot__tools">
                          <button
                            type="button"
                            className="icon-button"
                            aria-label="Edit widget"
                            onClick={() => setWidgetEditor({ mode: 'edit', instanceId: item.widgetId })}
                          >
                            ✎
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            aria-label="Remove widget"
                            onClick={() => dispatch({ type: 'remove', page: pageIndex, id: item.id })}
                          >
                            ✕
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            aria-label="Wider"
                            onClick={() => dispatch({ type: 'resizeWidget', page: pageIndex, id: item.id, span: { w: item.span.w + 1, h: item.span.h } })}
                          >
                            +
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            aria-label="Taller"
                            onClick={() => dispatch({ type: 'resizeWidget', page: pageIndex, id: item.id, span: { w: item.span.w, h: item.span.h + 1 } })}
                          >
                            ↕
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
                {page.items.length === 0 ? (
                  <p className="dashboard__empty">
                    This page is empty. {editMode ? 'Add a widget below.' : 'Open Edit to add apps and widgets.'}
                  </p>
                ) : null}
              </div>
            </section>
          ))}
        </div>
      </div>

      <nav className="pager" aria-label="Pages">
        {pages.map((page, index) => (
          <button
            key={page.id}
            type="button"
            className={`pager__dot ${index === pageIndex ? 'is-active' : ''}`}
            aria-label={`Go to page ${index + 1}`}
            aria-current={index === pageIndex}
            onClick={() => goToPage(index)}
          />
        ))}
        {editMode ? (
          <button
            type="button"
            className="pager__add"
            aria-label="Add page"
            onClick={() => {
              useLayout.setState((state) => ({
                pages: [...state.pages, { id: `page-${state.pages.length + 1}-${Date.now()}`, items: [] }],
              }));
              setActivePage(pages.length);
            }}
          >
            +
          </button>
        ) : null}
      </nav>

      {dock.length > 0 ? (
        <div className="dock glass" role="toolbar" aria-label="Dock">
          {dock.map((pkg) => (
            <DockIcon key={pkg} packageName={pkg} />
          ))}
        </div>
      ) : null}

      {editMode ? (
        <div className="edit-toolbar glass" role="toolbar" aria-label="Edit mode">
          <button type="button" className="button button--small" onClick={() => setCatalogOpen((open) => !open)} aria-expanded={catalogOpen}>
            + Add widget
          </button>
          <button type="button" className="button button--small" onClick={() => useUi.getState().setSearch(true)}>
            + Add app
          </button>
          <button type="button" className="button button--small" onClick={() => setEditMode(false)}>
            Done
          </button>
        </div>
      ) : null}

      {catalogOpen ? (
        <div className="catalog glass" role="dialog" aria-label="Widget catalog">
          <header>
            <h2>Widgets</h2>
            <button type="button" className="icon-button" aria-label="Close widget catalog" onClick={() => setCatalogOpen(false)}>✕</button>
          </header>
          <div className="catalog__grid">
            {WIDGET_CATALOG.map((definition) => (
              <button key={definition.id} type="button" className="catalog__item" onClick={() => addWidget(definition.id)}>
                <strong>{definition.title}</strong>
                <span>{definition.description}</span>
                <em>{definition.size.w}×{definition.size.h}</em>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {openFolderId ? (
        (() => {
          const folder = currentPage?.items.find((item) => item.id === openFolderId);
          return folder && folder.kind === 'folder' ? (
            <FolderOverlay folder={folder} onClose={() => setOpenFolderId(null)} />
          ) : null;
        })()
      ) : null}

      {drag?.active ? (
        <div className="drag-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          {drag.icon ? <img src={drag.icon} alt="" width={iconSize} height={iconSize} /> : <span className="drag-ghost__fallback" />}
          {drag.overItemId ? <span className="drag-ghost__hint">Drop to group</span> : null}
        </div>
      ) : null}

    </div>
  );
}

function MiniIcon({ packageName, size }: { packageName: string; size: number }) {
  const icon = useApps((state) => state.icons[packageName]);
  const loadIcon = useApps((state) => state.loadIcon);
  useEffect(() => {
    if (icon === undefined) void loadIcon(packageName);
  }, [icon, loadIcon, packageName]);
  return icon ? <img src={icon} alt="" width={size} height={size} /> : <span className="folder-tile__mini-fallback" />;
}

export type { LayoutItem };
