# Aurora Launcher

A home-screen launcher made of a thin Kotlin shell around one full-screen WebView.
The shell talks to a React + TypeScript UI through a typed bridge. The UI has
status bars, a scrolling market banner, an app and widget dashboard, a task
view, a widget framework with a sandboxed HTML widget, and a settings panel.

```
┌──────────────────────────────────────────────────────────────┐
│ Android (Kotlin)                                             │
│  MainActivity ── WebViewAssetLoader ── https://appassets…    │
│      │              │                                        │
│      │         assets/web/index.html  (Vite build)           │
│      │                                                       │
│  LauncherBridge  ◄── window.LauncherNative.call()            │
│      │      └──────► window.__auroraBridge.resolve/receive   │
│  NotificationRelayService, PackageChangeReceiver,            │
│  SystemStateReceiver, SystemInfoReader, HttpFetcher          │
└──────────────────────────────┬───────────────────────────────┘
                               │ JSON over @JavascriptInterface
┌──────────────────────────────▼───────────────────────────────┐
│ Web (React 18 + TS strict + Zustand)                         │
│  bridge/    NativeBridge.ts, mockBridge.ts, types.ts         │
│  store/     settings, layout reducer, apps, widgets, ui      │
│  hooks/     focus manager, stats, device state, market data  │
│  components TopBar, BottomBar, MarketBanner, Dashboard,      │
│             TaskManager, SearchOverlay, SettingsPanel        │
│  widgets/   registry, WidgetHost, Chart, Stats, Clock,       │
│             Notes, QuickToggle, HtmlWidget + sandbox editor  │
│  services/  market provider, cache, backoff, icon cache      │
└──────────────────────────────────────────────────────────────┘
```

## Repository layout

```
.
├── app/                         Android application module
│   ├── build.gradle.kts
│   └── src/main/
│       ├── AndroidManifest.xml  HOME intent filter, permissions, services
│       ├── assets/web/          generated Vite bundle (checked in)
│       ├── java/com/aurora/launcher/
│       │   ├── MainActivity.kt            WebView host, insets, back, trim
│       │   ├── PermissionsActivity.kt     plain-language permission screen
│       │   ├── bridge/LauncherBridge.kt   the only JS-visible API
│       │   ├── bridge/LauncherEvents.kt   native → JS push events
│       │   ├── services/NotificationRelayService.kt
│       │   ├── receivers/…                package + system state
│       │   └── util/…                     apps/icons, device state, HTTPS
│       └── res/…
├── dist/                        prebuilt debug APK
├── tools/android-setup.sh       downloads JDK 17 + Android SDK into /tmp
├── build.gradle.kts, settings.gradle.kts, gradle.properties
├── gradle/wrapper/gradle-wrapper.properties
└── web/                         React + TS project
    ├── index.html               CSP, mount point
    ├── vite.config.ts           relative base, manual chunks, vitest
    ├── scripts/copy-to-android.mjs
    ├── src/…
    └── tests/…                  Vitest + Testing Library
```

## Build and run

### Web (desktop, mock data)

```bash
cd web
npm install
npm run dev          # http://localhost:3000 — mock bridge, fake apps, demo market
npm run typecheck
npm test             # 45 unit + component tests
npm run build        # typecheck, Vite build, copy into app/src/main/assets/web
```

Open `http://localhost:3000/?mock=1` to force mock mode even if a native bridge
exists. `npm run build` writes the bundle to `app/src/main/assets/web`.

### Android

1. Open the repository root in Android Studio (Gradle 8.9, AGP 8.5.2, JDK 17).
   Android Studio creates the Gradle wrapper on first sync. Or run
   `gradle wrapper --gradle-version 8.9` with a local Gradle install.
2. Build and install the debug app:
   ```bash
   ./gradlew :app:installDebug
   ```
3. Set Aurora as the home app:
   ```bash
   adb shell cmd package set-home-activity com.aurora.launcher/.MainActivity
   ```
   or Settings → Apps → Default apps → Home app → Aurora Launcher.
4. Press Home. The WEB bundle loads from
   `https://appassets.androidplatform.net/assets/web/index.html`, never `file://`.

The Gradle wrapper binaries are not committed. Android Studio creates them on
first sync, or run `gradle wrapper --gradle-version 8.9` with Gradle installed.

### Prebuilt APK

A debug APK is built and checked into `dist/`:

```
dist/aurora-launcher-with-dashboard-debug.apk   ≈ 2.3 MB
```

Install it on a device or emulator with USB debugging on:

```bash
adb install -r dist/aurora-launcher-with-dashboard-debug.apk
adb shell cmd package set-home-activity com.aurora.launcher/.MainActivity
```

It is a **debug** build: it is signed with the Android debug key and WebView
remote debugging is enabled. Do not ship it to a store. For release, use
Android Studio → Build → Generate Signed Bundle / APK.

This APK was produced in this workspace with JDK 17, Gradle 8.9, AGP 8.5.2 and
Android SDK 35 (`tools/android-setup.sh` downloads that toolchain into `/tmp`).
The Kotlin sources compile, but the app was **not run on a device here**, so
launcher behaviour on a real phone is still unverified.

### Web bundle size (measured by `npm run build`)

| Chunk | gzip |
|---|---|
| react vendor | 43.1 kB |
| app (index) | 36.9 kB |
| styles | 7.5 kB |
| store (zustand) | 4.0 kB |
| mock bridge (lazy) | 3.4 kB |
| code editor (lazy) | 0.5 kB |
| index.html | 0.5 kB |
| **total** | **≈ 96 kB** |

Budget was 300 kB gzip excluding widget libraries. No UI framework, no animation
library (CSS transitions and the Web Animations-compatible CSS keyframes only).

## Themes

Seven themes are built in. Pick one in Settings → Appearance → Theme.

| Theme | Look | Scheme |
|---|---|---|
| Dark | Deep navy glass, violet accent | dark |
| Light | Daylight wallpaper, indigo accent | light |
| Fluorescent | Neon lime and cyan on black | dark |
| Vibrant | Hot magenta and violet | dark |
| Sunset | Orange and rose glow | dark |
| Ocean | Cyan and deep blue | dark |
| Auto | Follows the system light/dark setting | light or dark |

- Each preset sets its own accent colour. You can then pick a custom accent.
- A theme also selects its matching gradient wallpaper. A custom HTTPS
  wallpaper image is kept when you change theme.
- Colours live in `web/src/styles/tokens.css` as `:root[data-theme='…']` blocks.
  Presets are listed in `THEME_PRESETS` in `web/src/store/settings.ts`.
- Widgets and the WebView only need a light or dark scheme, so
  `resolveScheme()` maps every theme to one of the two.
- `resolveTheme()` returns the name for `data-theme`; the launcher root and
  `<html>` both get it, and `color-scheme` follows the light/dark scheme.

## Permissions and what each one enables

| Permission | Why | If denied |
|---|---|---|
| `QUERY_ALL_PACKAGES` | List every launchable app | Only partially visible app list |
| `PACKAGE_USAGE_STATS` (special access) | Recent apps in task view | Task view says usage access is off; empty list, no fake entries |
| Notification listener access | Alert badge and list | Popover explains access is off with a settings button |
| `ACCESS_FINE_LOCATION` + `NEARBY_WIFI_DEVICES` (33+) | SSID and Wi-Fi scan results | Popover says scan needs permission |
| `BLUETOOTH_CONNECT` (31+) | Paired/connected devices | Popover shows the security-exception reason |
| `INTERNET` | Market feed, widget HTTPS | Market falls back to the last cached snapshot, flagged stale |

The permission guide is a native screen: Bridge → `openSettings("permissions")`,
or Settings → Permissions → Permission guide.

## TV and Android 11 compatibility

- The manifest declares `android.hardware.touchscreen` and `android.software.leanback` as optional, so the APK installs on Android TV. `MainActivity` is a `LEANBACK_LAUNCHER` activity and ships a 320×180 `res/drawable/banner.xml` TV banner.
- D-pad/remote navigation uses the same arrow-key spatial navigator as keyboard input; Enter activates the focused tile.
- minSdk is 26 (Android 8), so Android 11 (API 30) devices are supported; version-gated APIs (`BLUETOOTH_CONNECT`, `NEARBY_WIFI_DEVICES`) are guarded with `Build.VERSION` checks.
- Icon size, grid columns and grid rows are adjustable in Settings → Appearance; changes apply to the grid, folders and dock.

## All apps and shortcuts

- The bottom bar has an **Apps** button (◫) that opens a searchable drawer listing every
  installed app. Tap an app to launch it; long-press/right-click for app actions.
- Settings → **Shortcuts** lets you add shortcuts to the home screen:
  - Phone settings shortcuts (Wi-Fi, Bluetooth, Display, Sound, Notifications, Location,
    Permissions, App info).
  - Web shortcuts (HTTPS URL) that open in the browser; a favicon is fetched when available.
  - An "All apps" shortcut that opens the drawer.
- Shortcuts render as normal tiles: drag, move and remove them in edit mode. Web shortcuts
  use the `openUrl` bridge; settings shortcuts use `openSettings`.

## Setting Aurora as the default launcher

`AndroidManifest.xml` registers `MainActivity` with `CATEGORY_HOME`,
`CATEGORY_DEFAULT`, `CATEGORY_LAUNCHER`, `launchMode="singleTask"` and an
`exported="true"` activity. Android shows the home-app chooser on first Home
press. To make it permanent: Settings → Apps → Default apps → Home app.

The back button is handled in `MainActivity`: it first asks the web UI
(`window.__auroraHandleBack`), which closes the top overlay, then edit mode,
then returns to page 1, and only then falls back to `moveTaskToBack`.

## Bridge contract

Native side: `app/src/main/java/com/aurora/launcher/bridge/LauncherBridge.kt`.
Typed side: `web/src/bridge/NativeBridge.ts` with `BridgeResultMap` in
`web/src/bridge/types.ts`. Methods: `getInstalledApps`, `launchApp`,
`getAppIcon` (PNG data URI, LRU-cached), `uninstallApp`, `openAppInfo`,
`getWifiInfo`, `getBluetoothDevices`, `getNotifications`,
`clearNotifications`, `dismissNotification`, `getRecentApps`,
`getSystemStats`, `openSettings`, `openUrl`, `httpFetch`, `storageGet/Set/Remove`,
`requestPermissions`, `getPermissions`, `exitLauncher`, `ping`.

Every call has a callback id and a 15 s timeout. Native results resolve with
`{ ok, data }`; errors reject with `{ code, message }` (`BridgeError`). Push
events are JSON objects `{ type, data }` sent through
`window.__auroraBridge.receive` (packages, Wi-Fi, Bluetooth, notifications,
battery, permission results, insets, memory trim).

## Adding a widget

1. Create a component with the `WidgetProps` signature and export a
   `WidgetDefinition` (see `web/src/widgets/ClockWidget.tsx`):

   ```tsx
   export const myWidget: WidgetDefinition = {
     id: 'my-widget',
     type: 'clock', // one of the ThemeCategory values on WidgetDefinition
     title: 'My widget',
     description: 'What it does',
     size: { w: 2, h: 1 },
     permissions: [],
     settingsSchema: [{ key: 'city', label: 'City', type: 'text' }],
     defaultConfig: { city: 'Pune' },
     component: MyWidget,
   };
   ```

2. Register it in `web/src/widgets/registry.ts`.
3. Open the launcher → Edit → **+ Add widget**. The catalog is built from the
   registry, so no layout code changes are needed. `WidgetHost` mounts it only
   when visible and unmounts it when off-screen.

Sizes are grid cells (`span w × h`). Widgets are draggable via edit mode and
resizable with the +/↕ buttons. Every item is stored in the Zustand layout
store and persisted to `localStorage`; Settings → Layout exports/imports the
whole layout and widget definitions as JSON.

## Custom HTML/JS widgets

The widget editor now includes a **Web scrape wizard**: enter an HTTPS URL, insert
the scrape template, and Aurora fetches it through the native bridge (CORS-free)
and renders the response as JSON or text. The `network:fetch` permission is
enabled by the wizard.

Open Edit → Add widget → *HTML / JS widget*, or edit the seeded **Watchlist**
widget. The editor has a template gallery (watchlist, system stats, iframe
chart, markdown note), a live preview, an error console, permission checkboxes
and JSON import/export.

A widget is HTML + CSS + JS with optional `{{ binding }}` placeholders:

```html
<div class="row">
  <b>{{ market.quotes.0.symbol }}</b>
  <span>{{ market.quotes.0.value }}</span>
</div>
<img data-bind-attr="src:stats.icon" />

<script>
  launcher.onready = (data) => console.log('ready', data);
  launcher.on('tick', async () => {
    const stats = await launcher.getSystemStats(); // needs "system:read"
    document.body.dataset.cpu = stats.cpuPercent.toFixed(0);
  });
</script>
```

Available API:

| Call | Permission |
|---|---|
| `launcher.getSystemStats()` | `system:read` |
| `launcher.getWifi()` / `getBluetooth()` | `system:read` |
| `launcher.storage.get(key)` / `set(key, value)` | `storage` |
| `launcher.fetch(url, options)` — HTTPS only, via native bridge | `network:fetch` |
| `launcher.on('tick', fn)` — once per second while visible | `tick` |
| `launcher.ready()` / `data`/`ondata` hooks | none |

Security model:

- Widget code runs in `<iframe sandbox="allow-scripts" srcdoc="…">` — no parent
  DOM, no cookies, no storage, no `window.LauncherNative`.
- A random 128-bit token per mount is embedded in the document. The host only
  accepts `postMessage` payloads where `event.source` is the iframe window and
  the token matches; malformed/oversized messages are dropped.
- The host checks the per-widget permission list for each API call. The iframe
  cannot call the bridge directly.
- CSP inside the widget document: `default-src 'none'; script-src
  'unsafe-inline'; style-src 'unsafe-inline'; img-src https: data:;
  connect-src 'none'; frame-src https:`.
- Note: a `srcdoc` frame inherits the parent document's CSP. The launcher shell
  therefore allows inline scripts (`script-src 'self' 'unsafe-inline'`) so user
  widget scripts can run. The shell itself ships only bundled scripts, never
  injects user HTML into the parent DOM, and keeps `object-src 'none'`. If you
  want a stricter parent policy, host widgets on a separate static page instead
  of `srcdoc`.

## Market data

Interface: `MarketDataProvider` in `web/src/services/marketProvider.ts`, with a
plugged provider chosen in Settings → Market.

- **Mock** (`MockMarketProvider`): deterministic demo quotes and headlines,
  clearly labelled `demo`. Used by `npm run dev` and tests.
- **HTTPS endpoint** (`HttpMarketProvider`): goes through the native
  `httpFetch` bridge, so CORS does not apply. Set the endpoint and optional API
  key in Settings, or at build time with `VITE_MARKET_ENDPOINT`,
  `VITE_MARKET_API_KEY`. `DEFAULT_MARKET_CONFIG` in
  `web/src/services/marketConfig.ts` is the file-level default.

Expected response:

```json
{
  "quotes": [
    { "symbol": "NIFTY 50", "name": "Nifty 50", "value": 24871.4,
      "change": 132.6, "changePercent": 0.54, "currency": "INR" }
  ],
  "headlines": [
    { "id": "h1", "title": "…", "source": "…", "url": "https://…",
      "region": "IN", "publishedAt": 1710000000000 }
  ],
  "candles": [
    { "time": 1710000000, "open": 100, "high": 102, "low": 99, "close": 101 }
  ]
}
```

The first three quotes are always ordered **NIFTY 50, SENSEX, INDIA VIX**.
Headlines must be HTTPS; other links are dropped. Refresh every 10 s by default
(configurable 5–60 s), paused while hidden. A failed refresh keeps the last
snapshot and shows a `stale` badge. Backoff is exponential with jitter
(2 s → 5 min cap). The endpoint must use HTTPS; the native fetcher rejects
private/loopback hosts and responses over 2 MB.

Chart widget: choose *TradingView embed* (symbol e.g. `NSE:NIFTY`,
`BSE:SENSEX`, `NASDAQ:AAPL`) or *Lightweight candles* driven by the provider's
`candles` array. The demo defaults to the local candle chart because TradingView
restricts some index symbols inside embeds; switch the renderer in the widget
editor when your symbol works.

## Native restrictions (explicit, not faked)

- **Hotspot clients**: no public API for tethered devices on Android 9+. The
  Wi-Fi popover shows `Hotspot clients: unavailable` with the reason. A
  privileged or rooted system would be needed.
- **Bluetooth battery**: no public per-device battery API. The UI shows `—` and
  states why.
- **Whole-device CPU**: `/proc/stat` is restricted for normal apps since
  Android 8. `SystemInfoReader` tries it and otherwise reports **this process's**
  CPU load, labelled `process` in the UI and widget. Numbers are never invented.
- **Memory per app**: hidden from normal apps since Android 8. Recent-app cards
  show `—` and the task view explains it.
- **Killing apps**: normal apps cannot stop other apps or remove them from
  system recents. Cards offer *switch* and explain that *close* is not allowed.
- **Wi-Fi/Bluetooth toggles**: apps cannot flip radios directly. Quick-toggle
  cards open the matching system settings screen.
- **Usage access / notification access**: special access, granted in system
  settings. The launcher degrades gracefully when denied.
- **QUERY_ALL_PACKAGES**: Google Play restricts this permission for launchers;
  it is legitimate here but review the policy before store distribution.
- **Uninstall**: uses `ACTION_DELETE`; Android always asks the user to confirm.
- **CORS**: the market provider uses the native HTTPS fetcher, so CORS does not
  block it. `web/` itself never bypasses TLS or the CSP.

## Performance and memory

Principles used:

- One WebView, hardware accelerated. One 1 s stats poll, one market poll; both
  stop on `visibilitychange` (MainActivity pushes `__auroraVisibility`).
- Only `transform`/`opacity` animate. Icons load lazily via IntersectionObserver
  and are cached as PNG data URIs in a native LRU and IndexedDB; memory cache is
  cleared on `TRIM_MEMORY`.
- Widgets mount only when near the viewport, unmount when they leave it, and are
  suspended off-page. `content-visibility: auto` on pages and widgets.
- Layout state is a pure reducer; no per-frame React state updates for drag.
- Max one bridge stats message per second; package scans run on a 2-thread
  executor, never the UI thread.
- Release builds disable WebView remote debugging; file access, geolocation and
  content access are off; only asset-loader content is served.

Measured here: production web bundle ≈ 96 kB gzip (table above), 97 modules,
build 1.4 s. WebView process RAM was **not** measured on a device in this
environment; do not treat the 150 MB target as verified.

How to profile on a real device:

```bash
# Chrome DevTools remote debugging (debug builds only)
adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>
# then open chrome://inspect

# Memory
adb shell dumpsys meminfo com.aurora.launcher
adb shell dumpsys gfxinfo com.aurora.launcher framestats

# Confirm the web bundle and assets
adb logcat | grep -i "chromium"
```

Target: under 150 MB idle WebView RAM with 2 pages and the default widget set,
60 fps scrolling and page transitions on a 4 GB mid-range device. Check
`gfxinfo` jank percentages before and after changes.

## Tests

`cd web && npm test`

- `focusManager.test.ts` — spatial navigation maths.
- `layout.test.ts` — seed, move, folder creation, hide, resize, import validation.
- `marketProvider.test.ts` — parsing, pinned order, mock determinism, backoff,
  stale cache fallback.
- `widgetSandbox.test.ts` — token/source validation, permission gate, CSP and
  bridge isolation, document construction.
- `keyboardNav.test.tsx` — roving tabindex, arrows, Home/End, Enter/Space with
  Testing Library.

## Manual QA checklist

**Touch**
- Long-press an icon: context menu appears; tap elsewhere closes it.
- Drag an icon onto another: folder forms; open the folder, launch an app.
- Swipe horizontally between pages; page indicator updates.
- Swipe up from the dashboard background: task view opens; swipe down closes.
- Pinch/zoom does nothing (disabled); scrolling works inside the widget editor.

**Mouse**
- Hover Wi-Fi/Bluetooth/Alerts: popover opens; move into it, it stays; click
  outside closes. Hover pauses the market marquee.
- Right-click an icon: menu at the pointer, clamped to the viewport.
- Wheel/trackpad horizontal scroll switches pages once per gesture.
- Click a headline: opens a Custom Tab/browser, launcher stays on screen.

**Keyboard**
- Tab reaches the top bar, grid (one tab stop), dock, bottom bar.
- Arrow keys move focus; Home/End jump; Enter launches; Delete removes in edit
  mode; Esc closes menu/popover/search/editor, then edit mode, then page 1.
- `/` focuses search; typing any letter opens search with that letter; Enter
  launches the selection.
- Alt+Tab and Super toggle the task view; F2 on a focused folder opens rename.
- Focus ring is visible on every control.

**Permission denial**
- Deny notification access: alerts popover shows the explanation and settings
  button; no crash.
- Deny usage access: task view shows the permission notice.
- Deny location: Wi-Fi popover says the scan needs permission; SSID may show
  "No network".
- Deny Bluetooth: popover shows the security message.

**Offline**
- Disable Wi-Fi/data: banner keeps last quotes with `stale`; retry indicator
  appears; no crash. Weather/HTML widgets that fetch show their own error text.
- Kill the app on an endpoint failure: reopening hydrates the session cache.

**Low memory**
- Run `adb shell am send-trim-memory com.aurora.launcher RUNNING_LOW` and check
  icon memory cache is cleared and pages still render.
- Background the launcher for 5+ minutes: timers stop (no bridge traffic),
  widgets suspend; return and confirm values refresh.

**Rotation and display**
- Rotate portrait/landscape: grid reflows, popovers stay in view, task cards
  scroll.
- Change font size / display size: labels truncate, no overlap.

**Screen off/on**
- Lock and unlock: clock resumes, one stats sample per second resumes, task
  view state resets sensibly.
- Press Home while in another app: launcher returns without rebuilding the
  WebView; HOME again resets to page 1 and closes overlays.
