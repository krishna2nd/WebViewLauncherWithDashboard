import type { WidgetPermission } from '../types';

/**
 * postMessage contract for HTML widgets.
 *
 * The guest runs in `<iframe sandbox="allow-scripts" srcdoc=...>`, so its
 * origin is opaque ("null") and it has no access to the parent DOM, cookies,
 * storage or `window.LauncherNative`. Every message carries a per-mount random
 * token; the host also checks `event.source === iframe.contentWindow`.
 */

export const SANDBOX_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; " +
  "img-src https: data:; font-src data:; connect-src 'none'; frame-src https:; " +
  "base-uri 'none'; form-action 'none'";

export const LAUNCHER_API_METHODS = [
  'system.getStats',
  'system.getWifi',
  'system.getBluetooth',
  'storage.get',
  'storage.set',
  'network.fetch',
  'time.now',
] as const;

export type LauncherApiMethod = (typeof LAUNCHER_API_METHODS)[number];

/** null = no permission beyond the sandbox; anything else must be granted. */
export const API_PERMISSION: Record<LauncherApiMethod, WidgetPermission | null> = {
  'system.getStats': 'system:read',
  'system.getWifi': 'system:read',
  'system.getBluetooth': 'system:read',
  'storage.get': 'storage',
  'storage.set': 'storage',
  'network.fetch': 'network:fetch',
  'time.now': null,
};

export interface SandboxInitData {
  stats: {
    cpuPercent: number;
    memUsedBytes: number;
    memTotalBytes: number;
    rxBytesPerSec: number;
    txBytesPerSec: number;
  } | null;
  market: {
    quotes: { symbol: string; value: number; changePercent: number; change: number }[];
    stale: boolean;
    updatedAt: number;
  } | null;
  theme: 'dark' | 'light';
}

export interface ApiResultMessage {
  type: 'api-result';
  id: number;
  ok: boolean;
  result?: unknown;
  error?: string;
}

export type GuestMessage =
  | { type: 'ready'; token: string }
  | { type: 'api'; token: string; id: number; method: LauncherApiMethod; args: unknown[] }
  | { type: 'log'; token: string; level: 'log' | 'warn' | 'error'; message: string }
  | { type: 'resize'; token: string; height: number }
  | { type: 'error'; token: string; message: string };

export type HostMessage =
  | { type: 'init'; token: string; permissions: WidgetPermission[]; data: SandboxInitData }
  | { type: 'data'; token: string; data: SandboxInitData }
  | { type: 'tick'; token: string; now: number }
  | { type: 'theme'; token: string; theme: 'dark' | 'light' }
  | ApiResultMessage;

export type ValidationResult = { ok: true; message: GuestMessage } | { ok: false; reason: string };

const MAX_MESSAGE_CHARS = 64_000;

export function validateGuestMessage(raw: unknown, expectedToken: string): ValidationResult {
  if (typeof raw === 'string') {
    if (raw.length > MAX_MESSAGE_CHARS) return { ok: false, reason: 'message too large' };
    try {
      raw = JSON.parse(raw) as unknown;
    } catch {
      return { ok: false, reason: 'not JSON' };
    }
  }
  if (!raw || typeof raw !== 'object') return { ok: false, reason: 'not an object' };
  const msg = raw as Record<string, unknown>;
  if (typeof msg.token !== 'string') return { ok: false, reason: 'missing token' };
  if (!timingSafeEqual(msg.token, expectedToken)) return { ok: false, reason: 'token mismatch' };
  switch (msg.type) {
    case 'ready':
      return { ok: true, message: { type: 'ready', token: msg.token } };
    case 'api': {
      if (typeof msg.id !== 'number' || !Number.isInteger(msg.id)) return { ok: false, reason: 'bad id' };
      if (typeof msg.method !== 'string' || !isLauncherApiMethod(msg.method)) {
        return { ok: false, reason: 'unknown method' };
      }
      if (!Array.isArray(msg.args) || msg.args.length > 8) return { ok: false, reason: 'bad args' };
      return {
        ok: true,
        message: { type: 'api', token: msg.token, id: msg.id, method: msg.method, args: msg.args },
      };
    }
    case 'log': {
      const level = msg.level === 'warn' || msg.level === 'error' ? msg.level : 'log';
      return {
        ok: true,
        message: { type: 'log', token: msg.token, level, message: String(msg.message ?? '').slice(0, 2000) },
      };
    }
    case 'resize': {
      const height = Number(msg.height);
      if (!Number.isFinite(height)) return { ok: false, reason: 'bad height' };
      return { ok: true, message: { type: 'resize', token: msg.token, height: Math.min(Math.max(height, 40), 1200) } };
    }
    case 'error':
      return {
        ok: true,
        message: { type: 'error', token: msg.token, message: String(msg.message ?? 'unknown error').slice(0, 2000) },
      };
    default:
      return { ok: false, reason: 'unknown type' };
  }
}

export function isLauncherApiMethod(method: string): method is LauncherApiMethod {
  return (LAUNCHER_API_METHODS as readonly string[]).includes(method);
}

export function isAllowed(method: LauncherApiMethod, permissions: readonly WidgetPermission[]): boolean {
  const needed = API_PERMISSION[method];
  return needed === null || permissions.includes(needed);
}

export function describeMethod(method: LauncherApiMethod): string {
  switch (method) {
    case 'system.getStats':
      return 'Read CPU, memory and network stats';
    case 'system.getWifi':
      return 'Read Wi-Fi status';
    case 'system.getBluetooth':
      return 'Read Bluetooth devices';
    case 'storage.get':
    case 'storage.set':
      return 'Save widget data on this device';
    case 'network.fetch':
      return 'Fetch HTTPS URLs through the launcher bridge';
    case 'time.now':
      return 'Read the current time';
  }
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function createToken(): string {
  if (typeof crypto !== 'undefined' && 'getRandomValues' in crypto) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/**
 * Wraps user HTML with a strict CSP, the token handshake and the `launcher`
 * API. The user script body runs after the bridge exists, so `launcher.*` is
 * always defined. Errors are forwarded to the host console.
 */
export function buildSandboxDocument(userHtml: string, token: string, permissions: WidgetPermission[]): string {
  const safeToken = JSON.stringify(token);
  const safePermissions = JSON.stringify(permissions);
  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP}">`;
  const bridgeScript = `<script>
(function(){
  "use strict";
  var TOKEN = ${safeToken};
  var PERMISSIONS = ${safePermissions};
  var seq = 0;
  var pending = {};
  var handlers = {};
  var data = {};
  function post(msg) { msg.token = TOKEN; parent.postMessage(msg, "*"); }
  function render() {
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    var node;
    while ((node = walker.nextNode())) {
      var text = node.nodeValue || "";
      if (text.indexOf("{{") === -1) continue;
      node.nodeValue = text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, function(_, key) {
        var value = key.split(".").reduce(function(acc, part) { return acc && acc[part]; }, data);
        return value === undefined || value === null ? "" : String(value);
      });
    }
    document.querySelectorAll("[data-bind]").forEach(function(el) {
      var key = el.getAttribute("data-bind");
      var value = key.split(".").reduce(function(acc, part) { return acc && acc[part]; }, data);
      el.textContent = value === undefined || value === null ? "" : String(value);
    });
    document.querySelectorAll("[data-bind-attr]").forEach(function(el) {
      var spec = el.getAttribute("data-bind-attr") || "";
      var parts = spec.split(":");
      if (parts.length !== 2) return;
      var value = parts[1].split(".").reduce(function(acc, part) { return acc && acc[part]; }, data);
      if (value !== undefined && value !== null) el.setAttribute(parts[0], String(value));
    });
  }
  function call(method, args) {
    return new Promise(function(resolve, reject) {
      var id = ++seq;
      pending[id] = { resolve: resolve, reject: reject };
      post({ type: "api", id: id, method: method, args: args || [] });
    });
  }
  window.addEventListener("message", function(event) {
    var msg = event.data;
    if (!msg || msg.token !== TOKEN) return;
    if (msg.type === "init") {
      data = msg.data || {};
      window.launcherData = data;
      render();
      if (window.launcher && typeof window.launcher.onready === "function") window.launcher.onready(data);
      post({ type: "ready" });
    } else if (msg.type === "data") {
      data = msg.data || {};
      window.launcherData = data;
      render();
      if (window.launcher && typeof window.launcher.ondata === "function") window.launcher.ondata(data);
    } else if (msg.type === "tick") {
      (handlers.tick || []).forEach(function(fn) { try { fn({ now: msg.now }); } catch (e) { reportError(e); } });
    } else if (msg.type === "api-result") {
      var entry = pending[msg.id];
      if (!entry) return;
      delete pending[msg.id];
      if (msg.ok) entry.resolve(msg.result); else entry.reject(new Error(msg.error || "API error"));
    }
  });
  function reportError(error) {
    var message = error && error.message ? error.message : String(error);
    post({ type: "error", message: message });
    post({ type: "log", level: "error", message: message });
  }
  window.addEventListener("error", function(e) { reportError(e.error || e.message); });
  window.addEventListener("unhandledrejection", function(e) { reportError(e.reason); });
  var originalConsole = window.console;
  ["log", "warn", "error"].forEach(function(level) {
    originalConsole[level] = function() {
      var text = Array.prototype.slice.call(arguments).map(function(a) {
        try { return typeof a === "string" ? a : JSON.stringify(a); } catch (e) { return String(a); }
      }).join(" ");
      post({ type: "log", level: level, message: text.slice(0, 2000) });
    };
  });
  window.launcher = {
    token: TOKEN,
    permissions: PERMISSIONS,
    getSystemStats: function() { return call("system.getStats"); },
    getWifi: function() { return call("system.getWifi"); },
    getBluetooth: function() { return call("system.getBluetooth"); },
    fetch: function(url, options) { return call("network.fetch", [url, options || {}]); },
    storage: {
      get: function(key) { return call("storage.get", [key]); },
      set: function(key, value) { return call("storage.set", [key, value]); }
    },
    on: function(event, handler) {
      if (!handlers[event]) handlers[event] = [];
      handlers[event].push(handler);
      return function() {
        handlers[event] = (handlers[event] || []).filter(function(fn) { return fn !== handler; });
      };
    },
    ready: function() { return call("time.now"); }
  };
  window.addEventListener("load", function() { post({ type: "ready" }); });
})();
</script>`;
  return `<!doctype html><html><head>${cspMeta}<style>
    :root{color-scheme:dark light;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}
    html,body{margin:0;height:100%;background:transparent;color:#e8ecf8;font-size:13px;line-height:1.35}
    *{box-sizing:border-box}
  </style></head><body>${bridgeScript}${userHtml}</body></html>`;
}
