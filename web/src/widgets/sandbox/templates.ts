/** Starter HTML for the template gallery. All use only the sandboxed launcher API. */

export const WATCHLIST_TEMPLATE = `<style>
  .wrap { display:flex; flex-direction:column; gap:6px; padding:10px 12px; }
  .head { display:flex; justify-content:space-between; font-size:11px; letter-spacing:.08em; text-transform:uppercase; opacity:.6; }
  .row { display:flex; align-items:baseline; justify-content:space-between; gap:8px; }
  .sym { font-weight:600; font-size:12px; }
  .val { font-variant-numeric:tabular-nums; font-size:12px; }
  .up { color:#38e1b0; } .down { color:#ff6b8a; }
  .stale { font-size:10px; color:#f4d35e; }
</style>
<div class="wrap">
  <div class="head"><span>Watchlist</span><span class="stale" data-bind="market.staleText"></span></div>
  <div id="rows"></div>
</div>
<script>
  function paint() {
    var rows = (window.launcherData.market && window.launcherData.market.quotes) || [];
    document.getElementById("rows").innerHTML = rows.slice(0, 4).map(function(q) {
      var up = q.changePercent >= 0;
      return '<div class="row"><span class="sym">' + q.symbol + '</span>' +
        '<span class="val ' + (up ? 'up' : 'down') + '">' +
        (up ? '\\u25B2' : '\\u25BC') + ' ' + q.value.toFixed(2) +
        ' (' + (up ? '+' : '') + q.changePercent.toFixed(2) + '%)</span></div>';
    }).join("");
  }
  launcher.onready = paint;
  launcher.ondata = paint;
  launcher.on("tick", paint);
</script>`;

export const STATS_TEMPLATE = `<style>
  .wrap { padding:8px 10px; display:grid; gap:4px; font-variant-numeric:tabular-nums; }
  .label { font-size:10px; text-transform:uppercase; letter-spacing:.08em; opacity:.6; }
  .big { font-size:20px; font-weight:650; }
  .bar { height:6px; border-radius:3px; background:rgba(255,255,255,.14); overflow:hidden; }
  .bar > i { display:block; height:100%; background:#38e1b0; width:0; transition:width .3s linear; }
</style>
<div class="wrap">
  <div class="label">CPU</div><div class="big" data-bind="stats.cpuText">--</div>
  <div class="bar"><i id="cpu"></i></div>
  <div class="label">Memory</div><div class="big" data-bind="stats.memText">--</div>
  <div class="bar"><i id="mem"></i></div>
</div>
<script>
  var counter = 0;
  launcher.on("tick", function() {
    counter += 1;
    launcher.getSystemStats().then(function(stats) {
      if (!stats) return;
      var cpu = Math.round(stats.cpuPercent);
      var mem = Math.round((stats.memUsedBytes / stats.memTotalBytes) * 100);
      window.launcherData.stats = {
        cpu: cpu, mem: mem,
        cpuText: cpu + "%",
        memText: mem + "% (" + (stats.memUsedBytes / 1073741824).toFixed(1) + " GB used)"
      };
      document.querySelector('[data-bind="stats.cpuText"]').textContent = cpu + "%";
      document.querySelector('[data-bind="stats.memText"]').textContent = mem + "%";
      document.getElementById("cpu").style.width = cpu + "%";
      document.getElementById("mem").style.width = mem + "%";
    });
  });
</script>`;

export const IFRAME_TEMPLATE = `<style>
  .wrap { padding:8px; display:flex; flex-direction:column; gap:6px; height:100%; }
  .hint { font-size:11px; opacity:.6; }
  iframe { width:100%; height:100%; border:0; border-radius:10px; background:#111; }
</style>
<div class="wrap">
  <div class="hint">Chart embed (sandbox allows one HTTPS frame)</div>
  <iframe title="Chart" src="https://s.tradingview.com/widgetembed/?symbol=NSE%3ANIFTY&interval=15&theme=dark"></iframe>
</div>`;

export const MARKDOWN_TEMPLATE = `<style>
  .wrap { padding:12px; }
  textarea { width:100%; height:120px; border-radius:10px; padding:8px; font:12px ui-monospace,monospace;
    background:rgba(255,255,255,.07); color:inherit; border:1px solid rgba(255,255,255,.16); resize:none; }
  .out { margin-top:8px; font-size:13px; line-height:1.5; }
</style>
<div class="wrap">
  <div class="hint" style="font-size:11px;opacity:.6;margin-bottom:6px">Quick note (auto-saved via launcher.storage)</div>
  <textarea id="note" placeholder="# Plan\n- Review PR"></textarea>
  <div class="out" id="out"></div>
</div>
<script>
  var note = document.getElementById("note");
  function paint() {
    document.getElementById("out").textContent = note.value.replace(/^#+\s*/gm, "").replace(/^- /gm, "• ");
  }
  launcher.storage.get("note").then(function(value) {
    if (typeof value === "string") note.value = value;
    paint();
  }).catch(function() { paint(); });
  note.addEventListener("input", function() {
    paint();
    launcher.storage.set("note", note.value);
  });
</script>`;

export interface TemplateEntry {
  id: string;
  name: string;
  description: string;
  config: { html: string; permissions: string };
}

export const SCRAPE_TEMPLATE = `<style>
  .wrap { padding:10px 12px; display:flex; flex-direction:column; gap:6px; }
  .head { display:flex; justify-content:space-between; font-size:11px; letter-spacing:.08em; text-transform:uppercase; opacity:.6; }
  .url { font-size:10px; opacity:.5; word-break:break-all; }
  .status { font-size:11px; }
  .ok { color:#38e1b0; } .err { color:#ff6b8a; }
  .out { font:11px ui-monospace,monospace; white-space:pre-wrap; max-height:160px; overflow:auto; padding:6px; border-radius:8px; background:rgba(255,255,255,.06); }
</style>
<div class="wrap">
  <div class="head"><span>Web data</span><span class="status" id="status">idle</span></div>
  <div class="url" id="url"></div>
  <div class="out" id="out">No data yet.</div>
</div>
<script>
  // Edit this URL (must be HTTPS). The launcher fetches it through the native bridge (CORS-free).
  var SCRAPE_URL = "https://api.example.com/data";
  var out = document.getElementById("out");
  var status = document.getElementById("status");
  var urlEl = document.getElementById("url");
  urlEl.textContent = SCRAPE_URL;
  function load() {
    status.textContent = "loading"; status.className = "status";
    launcher.fetch(SCRAPE_URL, { method: "GET" }).then(function(res) {
      if (!res || res.status < 200 || res.status >= 300) {
        status.textContent = "error " + (res ? res.status : ""); status.className = "status err";
        out.textContent = res ? String(res.body).slice(0, 2000) : "no response";
        return;
      }
      status.textContent = "ok"; status.className = "status ok";
      try { out.textContent = JSON.stringify(JSON.parse(res.body), null, 2).slice(0, 4000); }
      catch (e) { out.textContent = String(res.body).slice(0, 4000); }
    }).catch(function(err) {
      status.textContent = "failed"; status.className = "status err";
      out.textContent = String(err && err.message ? err.message : err);
    });
  }
  launcher.onready = load;
  launcher.on("tick", function() { if (window.__scrapeTick === undefined) { window.__scrapeTick = 0; } window.__scrapeTick++; if (window.__scrapeTick % 30 === 0) load(); });
</script>`;

export const HTML_TEMPLATE_GALLERY: TemplateEntry[] = [
  { id: 'watchlist', name: 'Stock watchlist', description: 'Market quotes with green/red arrows', config: { html: WATCHLIST_TEMPLATE, permissions: 'tick' } },
  { id: 'stats', name: 'System stats', description: 'CPU and memory bars via launcher.getSystemStats()', config: { html: STATS_TEMPLATE, permissions: 'tick,system:read' } },
  { id: 'chart', name: 'Iframe chart', description: 'TradingView embed inside the sandbox', config: { html: IFRAME_TEMPLATE, permissions: 'tick' } },
  { id: 'note', name: 'Markdown note', description: 'Persisted note using launcher.storage', config: { html: MARKDOWN_TEMPLATE, permissions: 'storage' } },
  { id: 'scrape', name: 'Web scraped data', description: 'Fetch an HTTPS URL through the bridge and render JSON/text (needs network:fetch)', config: { html: SCRAPE_TEMPLATE, permissions: 'tick,network:fetch' } },
];
