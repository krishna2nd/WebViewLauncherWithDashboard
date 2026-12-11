import { useEffect, useRef } from 'react';
import { getBridge } from './bridge/NativeBridge';
import { AllAppsDrawer } from './components/AllAppsDrawer';
import { BottomBar } from './components/BottomBar';
import { ContextMenu } from './components/ContextMenu';
import { Dashboard } from './components/Dashboard';
import { MarketBanner } from './components/MarketBanner';
import { Onboarding } from './components/Onboarding';
import { SearchOverlay } from './components/SearchOverlay';
import { SettingsPanel } from './components/SettingsPanel';
import { TaskManager } from './components/TaskManager';
import { Toasts } from './components/Toasts';
import { TopBar } from './components/TopBar';
import { Wallpaper } from './components/Wallpaper';
import { RuntimeProvider } from './state/RuntimeContext';
import { clearIconMemoryCache } from './services/iconCache';
import { useApps } from './store/apps';
import { useLayout } from './store/layout';
import { resolveScheme, resolveTheme, useSettings } from './store/settings';
import { useUi } from './store/ui';
import { SEED_WIDGET_IDS } from './store/widgets';
import { WidgetEditor } from './widgets/editor/WidgetEditor';

/**
 * Keyboard contract (desktop-class):
 *   /            open search (or type any printable character)
 *   Alt+Tab      toggle task view  (Super also works)
 *   Esc          close the top-most overlay, else leave edit mode
 *   F2           rename an open folder
 *   Delete       remove the focused item in edit mode
 *   arrows/Home/End move focus; Enter launches
 */
function useGlobalKeys() {
  const taskView = useUi((state) => state.taskView);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target !== null &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (event.key === 'Escape') {
        const ui = useUi.getState();
        if (ui.contextMenu) return ui.setContextMenu(null);
        if (ui.searchOpen) return ui.setSearch(false);
        if (ui.widgetEditor) return ui.setWidgetEditor(null);
        if (ui.settingsOpen) return ui.setSettingsOpen(false);
        if (ui.overlay) return ui.setOverlay(null);
        if (ui.taskView) return ui.setTaskView(false);
        if (ui.editMode) return ui.setEditMode(false);
        return;
      }

      if (event.altKey && event.key === 'Tab') {
        event.preventDefault();
        useUi.getState().setTaskView(!useUi.getState().taskView);
        return;
      }
      if ((event.key === 'Meta' || event.key === 'OS') && !typing) {
        event.preventDefault();
        useUi.getState().setTaskView(!useUi.getState().taskView);
        return;
      }
      if (typing) return;
      if (event.key === '/') {
        event.preventDefault();
        useUi.getState().setSearch(true, '');
        return;
      }
      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        useUi.getState().setSearch(true, event.key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [taskView]);
}

function useNativeIntegration() {
  const dispatch = useLayout((state) => state.dispatch);
  const loadApps = useApps((state) => state.load);
  const apps = useApps((state) => state.apps);
  const seeded = useLayout((state) => state.seeded);
  const hidden = useLayout((state) => state.hidden);
  const pages = useLayout((state) => state.pages);
  const loadIconsRequested = useRef(false);

  useEffect(() => {
    void loadApps();
  }, [loadApps]);

  useEffect(() => {
    if (apps.length === 0) return;
    if (!seeded) {
      if (loadIconsRequested.current) return;
      loadIconsRequested.current = true;
      dispatch({ type: 'seed', apps: apps.map((app) => app.packageName), widgetIds: [...SEED_WIDGET_IDS] });
      return;
    }
    // Keep every installed app on the home page by default, including apps
    // installed after the first run.
    const placed = new Set<string>();
    for (const page of pages) {
      for (const item of page.items) {
        if (item.kind === 'app') placed.add(item.packageName);
        if (item.kind === 'folder') item.apps.forEach((pkg) => placed.add(pkg));
      }
    }
    for (const app of apps) {
      if (!placed.has(app.packageName) && !hidden.includes(app.packageName)) {
        dispatch({ type: 'addApp', page: 0, packageName: app.packageName });
      }
    }
  }, [apps, dispatch, seeded, hidden, pages]);

  useEffect(() => {
    const bridge = getBridge();
    const unsubscribe = bridge.onAny((event) => {
      if (event.type === 'packages:changed') void loadApps();
      if (event.type === 'memory:trim') clearIconMemoryCache();
    });
    return unsubscribe;
  }, [loadApps]);
}

function useBackHandler() {
  useEffect(() => {
    window.__auroraHandleBack = () => {
      const ui = useUi.getState();
      const layout = useLayout.getState();
      if (ui.contextMenu) {
        ui.setContextMenu(null);
        return true;
      }
      if (ui.allAppsOpen) {
        ui.setAllAppsOpen(false);
        return true;
      }
      if (ui.searchOpen) {
        ui.setSearch(false);
        return true;
      }
      if (ui.widgetEditor) {
        ui.setWidgetEditor(null);
        return true;
      }
      if (ui.settingsOpen) {
        ui.setSettingsOpen(false);
        return true;
      }
      if (ui.overlay) {
        ui.setOverlay(null);
        return true;
      }
      if (ui.taskView) {
        ui.setTaskView(false);
        return true;
      }
      if (ui.editMode) {
        ui.setEditMode(false);
        return true;
      }
      if (ui.activePage > 0 && layout.pages.length > 1) {
        ui.setActivePage(0);
        return true;
      }
      return false; // let MainActivity send the user home
    };
    window.__auroraHomePressed = () => {
      const ui = useUi.getState();
      ui.setSearch(false);
      ui.setAllAppsOpen(false);
      ui.setContextMenu(null);
      ui.setTaskView(false);
      ui.setSettingsOpen(false);
      ui.setWidgetEditor(null);
      ui.setActivePage(0);
    };
    return () => {
      delete window.__auroraHandleBack;
      delete window.__auroraHomePressed;
    };
  }, []);
}

function useSwipeGestures() {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onPointerDown: (event: React.PointerEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest('[data-item-id], button, a, input, textarea, select')) return;
      start.current = { x: event.clientX, y: event.clientY };
    },
    onPointerUp: (event: React.PointerEvent) => {
      if (!start.current) return;
      const dx = event.clientX - start.current.x;
      const dy = event.clientY - start.current.y;
      start.current = null;
      const ui = useUi.getState();
      if (Math.abs(dy) < 70 || Math.abs(dy) < Math.abs(dx)) return;
      if (dy < 0 && !ui.taskView) ui.setTaskView(true);
      if (dy > 0 && ui.taskView) ui.setTaskView(false);
    },
  };
}

export default function App() {
  const settings = useSettings();
  const taskView = useUi((state) => state.taskView);
  useGlobalKeys();
  useNativeIntegration();
  useBackHandler();

  // Lightweight haptic feedback on button taps.
  useEffect(() => {
    const handler = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('button')) return;
      if (!useSettings.getState().haptics) return;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(8);
    };
    document.addEventListener('click', handler, true);
    return () => document.removeEventListener('click', handler, true);
  }, []);

  // Lightweight update check.
  useEffect(() => {
    const endpoint = settings.updateEndpoint?.trim();
    if (!endpoint) return;
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(endpoint, { cache: 'no-store' });
        if (!response.ok) return;
        const data = (await response.json()) as { version?: string; url?: string };
        if (cancelled || !data.version || data.version === '1.0.0') return;
        // Naive version compare: any different newer string triggers a toast.
        useUi.getState().toast(`Update available: ${data.version}`);
        if (data.url) {
          // Store for manual open; no auto-download.
        }
      } catch {
        // Ignore network errors.
      }
    })();
    return () => { cancelled = true; };
  }, [settings.updateEndpoint]);
  const swipe = useSwipeGestures();
  const theme = resolveTheme(settings.theme);
  const reduceMotion =
    settings.reduceMotion ||
    settings.animationSpeed === 0 ||
    (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = resolveScheme(settings.theme);
  }, [theme, settings.theme]);

  return (
    <div
      className={`launcher ${reduceMotion ? 'reduce-motion' : ''} ${taskView ? 'taskview-open' : ''}`}
      data-theme={theme}
      style={{
        ['--accent' as string]: settings.accent,
        ['--blur' as string]: `${settings.blur}px`,
        ['--speed' as string]: String(settings.animationSpeed),
        ['--icon-size' as string]: `${settings.iconSize}px`,
      }}
    >
      <Wallpaper />
      <RuntimeProvider>
        <TopBar />
        {settings.bannerPosition === 'top' ? <MarketBanner /> : null}
        <main className="stage" onPointerDown={swipe.onPointerDown} onPointerUp={swipe.onPointerUp}>
          <TaskManager />
          <div className={`dashboard-layer ${taskView ? 'is-behind' : ''}`}>
            <Dashboard />
          </div>
        </main>
        {settings.bannerPosition === 'bottom' ? <MarketBanner /> : null}
        <BottomBar />
        <SearchOverlay />
        <ContextMenu />
        <AllAppsDrawer />
        <SettingsPanel />
        <Onboarding />
        <WidgetEditor />
        <Toasts />
      </RuntimeProvider>
    </div>
  );
}
