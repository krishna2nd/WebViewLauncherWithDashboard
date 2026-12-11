import { useEffect, useState } from 'react';
import { useRuntime } from '../state/RuntimeContext';
import type { Candle } from '../services/marketProvider';
import type { WidgetDefinition } from './types';

function tradingViewUrl(symbol: string, interval: string, theme: string): string {
  const base = 'https://s.tradingview.com/widgetembed/';
  const params = new URLSearchParams({
    symbol,
    interval,
    theme,
    style: '1',
    hide_side_toolbar: '1',
    allow_symbol_change: '0',
    save_image: '0',
    withdateranges: '0',
  });
  return `${base}?${params.toString()}`;
}

function CandleChart({ candles }: { candles: Candle[] }) {
  if (candles.length < 2) {
    return <div className="widget-empty">No candle data from the current provider.</div>;
  }
  const width = 320;
  const height = 150;
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);
  const max = Math.max(...highs);
  const min = Math.min(...lows);
  const range = max - min || 1;
  const step = width / candles.length;
  const y = (value: number) => height - ((value - min) / range) * (height - 12) - 6;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="candle-chart" role="img" aria-label="Candlestick chart">
      {[0.25, 0.5, 0.75].map((fraction) => (
        <line key={fraction} x1={0} x2={width} y1={height * fraction} y2={height * fraction} className="candle-grid" />
      ))}
      {candles.map((candle, index) => {
        const up = candle.close >= candle.open;
        const x = index * step + step / 2;
        const bodyTop = y(Math.max(candle.open, candle.close));
        const bodyHeight = Math.max(1.5, Math.abs(y(candle.open) - y(candle.close)));
        return (
          <g key={candle.time} className={up ? 'candle-up' : 'candle-down'}>
            <line x1={x} x2={x} y1={y(candle.high)} y2={y(candle.low)} strokeWidth={1} />
            <rect x={x - step * 0.28} y={bodyTop} width={step * 0.56} height={bodyHeight} rx={1} />
          </g>
        );
      })}
    </svg>
  );
}

function ChartWidget({ config }: { config: Record<string, string | number | boolean> }) {
  const { market } = useRuntime();
  const mode = String(config.mode ?? 'native');
  const symbol = String(config.symbol ?? 'NSE:NIFTY');
  const interval = String(config.interval ?? '15');
  const theme = String(config.theme ?? 'dark');
  const [candles, setCandles] = useState<Candle[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (mode !== 'native') return;
    let cancelled = false;
    setLoading(true);
    market
      .candles(symbol)
      .then((result) => {
        if (!cancelled) setCandles(result);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // `market.candles` is stable per provider; refresh when symbol/mode changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, symbol]);

  return (
    <div className="widget-chart">
      <div className="widget-chart__head">
        <strong>{symbol.replace(':', ' · ')}</strong>
        {market.stale ? <span className="badge badge--warn">delayed</span> : null}
      </div>
      {mode === 'tradingview' ? (
        <iframe
          title={`TradingView chart for ${symbol}`}
          src={tradingViewUrl(symbol, interval, theme)}
          className="widget-chart__frame"
          loading="lazy"
          referrerPolicy="no-referrer"
          sandbox="allow-scripts allow-same-origin allow-popups"
        />
      ) : loading ? (
        <div className="widget-empty">Loading candles…</div>
      ) : (
        <CandleChart candles={candles} />
      )}
    </div>
  );
}

export const chartWidget: WidgetDefinition = {
  id: 'chart',
  type: 'chart',
  title: 'Market chart',
  description: 'TradingView embed or a lightweight SVG candlestick chart fed by the market provider.',
  size: { w: 3, h: 2 },
  minSize: { w: 2, h: 2 },
  permissions: [],
  settingsSchema: [
    {
      key: 'mode',
      label: 'Renderer',
      type: 'select',
      options: [
        { value: 'tradingview', label: 'TradingView embed' },
        { value: 'native', label: 'Lightweight candles' },
      ],
      help: 'The lightweight chart needs candle data from your provider.',
    },
    { key: 'symbol', label: 'Symbol', type: 'text', placeholder: 'NSE:NIFTY', help: 'TradingView format, e.g. NSE:NIFTY, BSE:SENSEX, NASDAQ:AAPL' },
    {
      key: 'interval',
      label: 'Interval',
      type: 'select',
      options: [
        { value: '5', label: '5 min' },
        { value: '15', label: '15 min' },
        { value: '60', label: '1 hour' },
        { value: 'D', label: 'Daily' },
      ],
    },
    {
      key: 'theme',
      label: 'Chart theme',
      type: 'select',
      options: [
        { value: 'dark', label: 'Dark' },
        { value: 'light', label: 'Light' },
      ],
    },
  ],
  // Native candles are the default because TradingView restricts some index
  // symbols inside embeds. Switch to the embed in the widget editor.
  defaultConfig: { mode: 'native', symbol: 'NSE:NIFTY', interval: '15', theme: 'dark' },
  component: ChartWidget,
};
