import { useMemo } from 'react';
import { getBridge } from '../bridge/NativeBridge';
import { useRuntime } from '../state/RuntimeContext';
import { useSettings } from '../store/settings';
import type { Headline, Quote } from '../services/marketProvider';

function formatValue(quote: Quote): string {
  return quote.value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function QuoteItem({ quote }: { quote: Quote }) {
  const up = quote.change >= 0;
  return (
    <span className={`ticker__quote ${up ? 'is-up' : 'is-down'}`}>
      <span className="ticker__symbol">{quote.symbol}</span>
      <span className="ticker__value">{formatValue(quote)}</span>
      <span className="ticker__change">
        <span aria-hidden="true">{up ? '▲' : '▼'}</span>
        {up ? '+' : ''}
        {quote.change.toFixed(2)} ({up ? '+' : ''}
        {quote.changePercent.toFixed(2)}%)
      </span>
    </span>
  );
}

function HeadlineItem({ headline }: { headline: Headline }) {
  return (
    <button
      type="button"
      className="ticker__headline"
      onClick={() => void getBridge().request('openUrl', { url: headline.url })}
      title={`${headline.title} — ${headline.source}`}
    >
      <span className={`ticker__region ticker__region--${headline.region.toLowerCase()}`}>{headline.region}</span>
      {headline.title}
      <span className="ticker__source">{headline.source}</span>
    </button>
  );
}

export function MarketBanner() {
  const { market } = useRuntime();
  const provider = useSettings((s) => s.marketProvider);
  const snapshot = market.snapshot;

  const duration = useMemo(() => {
    const items = (snapshot?.quotes.length ?? 0) + (snapshot?.headlines.length ?? 0);
    return Math.max(24, Math.min(90, items * 5));
  }, [snapshot]);

  if (!snapshot) {
    return (
      <div className="banner banner--empty" role="status">
        <span>{market.error ? `Market data unavailable: ${market.error}` : 'Loading market data…'}</span>
      </div>
    );
  }

  const content = (
    <>
      {snapshot.quotes.map((quote) => (
        <QuoteItem key={quote.symbol} quote={quote} />
      ))}
      {snapshot.headlines.map((headline) => (
        <HeadlineItem key={headline.id} headline={headline} />
      ))}
    </>
  );

  return (
    <section className="banner" aria-label="Markets">
      <div className="banner__label">
        MARKETS
        {market.stale ? <span className="badge badge--warn" title={market.error ?? 'Last known values'}>stale</span> : null}
        {provider === 'mock' ? <span className="badge" title="Mock provider, not live data">demo</span> : null}
      </div>
      <div className="banner__viewport">
        <div className="banner__track" style={{ animationDuration: `${duration}s` }} aria-label="Market ticker">
          <div className="banner__group">{content}</div>
          <div className="banner__group" aria-hidden="true">{content}</div>
        </div>
      </div>
      {market.error ? (
        <span className="banner__error" title={market.error}>
          ⟳ retrying
        </span>
      ) : null}
    </section>
  );
}
