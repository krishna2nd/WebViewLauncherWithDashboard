import { Component, useEffect, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from 'react';
import type { WidgetItem } from '../store/layout';
import { useUi } from '../store/ui';
import { useWidgets } from '../store/widgets';
import { getWidgetDefinition } from './registry';
import type { WidgetConfigValue, WidgetDefinition } from './types';

class WidgetErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn('Widget crashed', error, info.componentStack);
  }

  override render() {
    if (this.state.error) {
      return (
        <div className="widget-empty" role="alert">
          This widget stopped: {this.state.error.message}
          <button type="button" className="widget-retry" onClick={() => this.setState({ error: null })}>
            Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Mounts a widget only when it approaches the viewport and unmounts it when it
 * leaves. Off-page widgets are not mounted at all, which keeps the WebView heap
 * small on a 4 GB device.
 */
export function WidgetHost({ item, active }: { item: WidgetItem; active: boolean }) {
  const instance = useWidgets((state) => state.instances.find((candidate) => candidate.id === item.widgetId));
  const editMode = useUi((state) => state.editMode);
  const [inView, setInView] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInView(active);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setInView(entry.isIntersecting);
      },
      { rootMargin: '200px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [active]);

  const definition = instance ? getWidgetDefinition(instance.definitionId) : undefined;
  const config = useMemo<Record<string, WidgetConfigValue>>(
    () => (definition && instance ? { ...definition.defaultConfig, ...instance.config } : {}),
    [definition, instance],
  );

  if (!instance) {
    return (
      <div ref={ref} className="widget widget--missing">
        Widget data is missing.
      </div>
    );
  }
  if (!definition) {
    return (
      <div ref={ref} className="widget widget--missing">
        Unknown widget type: {instance.definitionId}
      </div>
    );
  }
  const shouldRender = active && (inView || editMode);
  const Widget = definition.component;

  return (
    <div
      ref={ref}
      className={`widget widget--${definition.type} ${editMode ? 'is-editing' : ''}`}
      data-widget-id={instance.id}
    >
      <div className="widget__chrome">
        <span className="widget__title">{instance.title}</span>
        {editMode ? <span className="widget__hint">edit</span> : null}
      </div>
      <div className="widget__body">
        {shouldRender ? (
          <WidgetErrorBoundary>
            <Widget
              instanceId={instance.id}
              title={instance.title}
              config={config}
              editMode={editMode}
              width={0}
              height={0}
              active={active}
            />
          </WidgetErrorBoundary>
        ) : (
          <div className="widget-empty" aria-hidden="true" />
        )}
      </div>
    </div>
  );
}

export type { WidgetDefinition };
