import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useLayout } from '../../store/layout';
import { useUi } from '../../store/ui';
import { useWidgets } from '../../store/widgets';
import { getWidgetDefinition, WIDGET_CATALOG } from '../registry';
import { HtmlWidget } from '../HtmlWidget';
import { HTML_TEMPLATE_GALLERY, SCRAPE_TEMPLATE, WATCHLIST_TEMPLATE } from '../sandbox/templates';
import type { SettingsField, WidgetConfigValue, WidgetPermission } from '../types';

const CodeEditor = lazy(() => import('./CodeEditor'));

const PERMISSION_HELP: Record<WidgetPermission, string> = {
  'system:read': 'CPU, memory, network, Wi-Fi and Bluetooth status',
  'network:fetch': 'HTTPS requests through the native bridge (CORS-free)',
  storage: 'A private key-value store for this widget',
  tick: 'A once-per-second tick event while visible',
};

const ALL_PERMISSIONS: WidgetPermission[] = ['tick', 'system:read', 'storage', 'network:fetch'];

function toPermissions(raw: string): WidgetPermission[] {
  return raw
    .split(',')
    .map((value) => value.trim())
    .filter((value): value is WidgetPermission => ALL_PERMISSIONS.includes(value as WidgetPermission));
}

function ConfigField({
  field,
  value,
  onChange,
}: {
  field: SettingsField;
  value: WidgetConfigValue | undefined;
  onChange: (value: WidgetConfigValue) => void;
}) {
  switch (field.type) {
    case 'boolean':
      return (
        <label className="field field--inline">
          <input type="checkbox" checked={value === true || value === 'true'} onChange={(event) => onChange(event.target.checked)} />
          <span>{field.label}</span>
        </label>
      );
    case 'select':
      return (
        <label className="field">
          <span>{field.label}</span>
          <select value={String(value ?? '')} onChange={(event) => onChange(event.target.value)}>
            {(field.options ?? []).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          {field.help ? <em>{field.help}</em> : null}
        </label>
      );
    case 'textarea':
    case 'code':
      return (
        <div className="field">
          <span>{field.label}</span>
          <Suspense fallback={<textarea aria-label={field.label} rows={8} value={String(value ?? '')} readOnly />}>
            <CodeEditor label={field.label} value={String(value ?? '')} onChange={onChange} rows={field.type === 'code' ? 20 : 5} />
          </Suspense>
          {field.help ? <em>{field.help}</em> : null}
        </div>
      );
    case 'number':
      return (
        <label className="field">
          <span>{field.label}</span>
          <input
            type="number"
            min={field.min}
            max={field.max}
            value={Number(value ?? 0)}
            onChange={(event) => onChange(Number(event.target.value))}
          />
        </label>
      );
    default:
      return (
        <label className="field">
          <span>{field.label}</span>
          <input
            type="text"
            value={String(value ?? '')}
            placeholder={field.placeholder}
            onChange={(event) => onChange(event.target.value)}
          />
          {field.help ? <em>{field.help}</em> : null}
        </label>
      );
  }
}

/** Add/edit widget modal with live preview, permissions, templates and JSON import/export. */
export function WidgetEditor() {
  const editor = useUi((state) => state.widgetEditor);
  const close = useUi((state) => state.setWidgetEditor);
  const toast = useUi((state) => state.toast);
  const pageIndex = useUi((state) => state.activePage);
  const instances = useWidgets((state) => state.instances);
  const addInstance = useWidgets((state) => state.add);
  const updateInstance = useWidgets((state) => state.update);
  const removeInstance = useWidgets((state) => state.remove);
  const dispatch = useLayout((state) => state.dispatch);

  const editing = editor?.mode === 'edit' ? instances.find((instance) => instance.id === editor.instanceId) : undefined;
  const [definitionId, setDefinitionId] = useState(editing?.definitionId ?? 'html');
  const definition = getWidgetDefinition(definitionId) ?? WIDGET_CATALOG[0];
  const [title, setTitle] = useState(editing?.title ?? definition?.title ?? 'Widget');
  const [config, setConfig] = useState<Record<string, WidgetConfigValue>>({
    ...(definition?.defaultConfig ?? {}),
    ...(editing?.config ?? {}),
  });
  const [permissions, setPermissions] = useState<WidgetPermission[]>(editing?.permissions ?? ['tick']);
  const [showPreview, setShowPreview] = useState(true);
  const [importText, setImportText] = useState('');
  const [scrapeUrl, setScrapeUrl] = useState('https://');

  useEffect(() => {
    if (!editor) return;
    const nextEditing = editor.mode === 'edit' ? instances.find((instance) => instance.id === editor.instanceId) : undefined;
    const nextDefinition = getWidgetDefinition(nextEditing?.definitionId ?? 'html') ?? WIDGET_CATALOG[0];
    setDefinitionId(nextDefinition?.id ?? 'html');
    setTitle(nextEditing?.title ?? nextDefinition?.title ?? 'Widget');
    setConfig({ ...(nextDefinition?.defaultConfig ?? {}), ...(nextEditing?.config ?? {}) });
    setPermissions(nextEditing?.permissions ?? ['tick']);
    // Only re-init when the editor target changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor?.mode, editor?.instanceId]);

  const previewConfig = useMemo(() => {
    if (definition?.type === 'html') {
      return { ...config, permissions: permissions.join(',') };
    }
    return config;
  }, [config, definition?.type, permissions]);

  if (!editor || !definition) return null;

  const setField = (key: string, value: WidgetConfigValue) => setConfig((prev) => ({ ...prev, [key]: value }));

  const save = () => {
    const finalConfig = definition.type === 'html' ? { ...config, permissions: permissions.join(',') } : config;
    if (editing) {
      updateInstance(editing.id, { title: title.trim() || definition.title, config: finalConfig, permissions });
      toast('Widget updated');
    } else {
      const id = addInstance(definition.id, title.trim() || definition.title, finalConfig, permissions);
      dispatch({ type: 'addWidget', page: pageIndex, widgetId: id, span: definition.size });
      toast('Widget added to this page');
    }
    close(null);
  };

  const exportWidget = () => {
    const payload = {
      format: 'aurora-widget',
      definitionId: definition.id,
      title,
      config,
      permissions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${definition.id}-widget.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const importWidget = () => {
    try {
      const parsed = JSON.parse(importText) as { definitionId?: string; title?: string; config?: Record<string, WidgetConfigValue>; permissions?: WidgetPermission[] };
      const importedDefinition = parsed.definitionId ? getWidgetDefinition(parsed.definitionId) : undefined;
      if (!importedDefinition) throw new Error('Unknown widget type');
      setDefinitionId(importedDefinition.id);
      setTitle(typeof parsed.title === 'string' ? parsed.title : importedDefinition.title);
      setConfig({ ...importedDefinition.defaultConfig, ...(parsed.config ?? {}) });
      setPermissions(Array.isArray(parsed.permissions) ? parsed.permissions.filter((p) => ALL_PERMISSIONS.includes(p)) : ['tick']);
      toast('Widget imported into the editor');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Import failed');
    }
  };

  return (
    <div className="sheet-backdrop" onPointerDown={(event) => {
      if (event.target === event.currentTarget) close(null);
    }}>
      <div className="widget-editor glass" role="dialog" aria-modal="true" aria-label={editing ? 'Edit widget' : 'Add widget'}>
        <header className="widget-editor__head">
          <div>
            <h2>{editing ? 'Edit widget' : 'Add widget'}</h2>
            <p>{definition.description}</p>
          </div>
          <button type="button" className="icon-button" aria-label="Close widget editor" onClick={() => close(null)}>✕</button>
        </header>

        <div className="widget-editor__layout">
          <div className="widget-editor__form">
            {!editing ? (
              <label className="field">
                <span>Widget type</span>
                <select
                  value={definitionId}
                  onChange={(event) => {
                    const next = getWidgetDefinition(event.target.value);
                    if (!next) return;
                    setDefinitionId(next.id);
                    setTitle(next.title);
                    setConfig({ ...next.defaultConfig });
                    setPermissions(next.permissions);
                  }}
                >
                  {WIDGET_CATALOG.map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
                </select>
              </label>
            ) : null}

            <label className="field">
              <span>Title</span>
              <input value={title} onChange={(event) => setTitle(event.target.value)} />
            </label>

            {definition.settingsSchema.map((field) => (
              <ConfigField key={field.key} field={field} value={config[field.key]} onChange={(value) => setField(field.key, value)} />
            ))}

            {definition.type === 'html' ? (
              <>
                <div className="field">
                  <span>Template gallery</span>
                  <div className="template-gallery">
                    {HTML_TEMPLATE_GALLERY.map((template) => (
                      <button
                        key={template.id}
                        type="button"
                        className="template"
                        onClick={() => {
                          setConfig((prev) => ({ ...prev, html: template.config.html, permissions: template.config.permissions }));
                          setPermissions(toPermissions(template.config.permissions));
                        }}
                      >
                        <strong>{template.name}</strong>
                        <span>{template.description}</span>
                      </button>
                    ))}
                    <button type="button" className="template" onClick={() => setConfig((prev) => ({ ...prev, html: WATCHLIST_TEMPLATE }))}>
                      <strong>Blank start</strong>
                      <span>Simple watchlist skeleton</span>
                    </button>
                  </div>
                </div>
                <div className="field">
                  <span>Web scrape wizard</span>
                  <p style={{ fontSize: 12, opacity: 0.7, margin: '4px 0' }}>
                    Enter an HTTPS URL. Aurora fetches it through the native bridge (CORS-free) and renders the response.
                  </p>
                  <input
                    type="url"
                    inputMode="url"
                    placeholder="https://api.example.com/data"
                    value={scrapeUrl}
                    onChange={(event) => setScrapeUrl(event.target.value)}
                  />
                  <div className="settings__buttons" style={{ marginTop: 6 }}>
                    <button
                      type="button"
                      className="button button--small"
                      disabled={!scrapeUrl.startsWith('https://')}
                      onClick={() => {
                        const html = SCRAPE_TEMPLATE.replace('https://api.example.com/data', scrapeUrl);
                        setConfig((prev) => ({ ...prev, html, permissions: 'tick,network:fetch' }));
                        setPermissions(['tick', 'network:fetch']);
                        toast('Scrape template inserted');
                      }}
                    >
                      Insert scrape template
                    </button>
                    <button
                      type="button"
                      className="button button--small"
                      onClick={() => {
                        setConfig((prev) => ({ ...prev, permissions: 'tick,network:fetch' }));
                        setPermissions((prev) => Array.from(new Set([...prev, 'network:fetch', 'tick'])));
                        toast('network:fetch enabled');
                      }}
                    >
                      Enable fetch permission
                    </button>
                  </div>
                </div>
                <div className="field">
                  <span>Import / export widget JSON</span>
                  <textarea
                    rows={3}
                    placeholder='{"definitionId":"html","title":"My widget","config":{"html":"<b>Hi</b>"}}'
                    value={importText}
                    onChange={(event) => setImportText(event.target.value)}
                  />
                  <div className="settings__buttons">
                    <button type="button" className="button button--small" onClick={importWidget} disabled={!importText.trim()}>Import</button>
                    <button type="button" className="button button--small" onClick={exportWidget}>Export</button>
                  </div>
                </div>
              </>
            ) : null}

            <fieldset className="permissions-fieldset">
              <legend>Permissions</legend>
              <p>The widget can only use what you enable here. It never receives the native bridge.</p>
              {ALL_PERMISSIONS.map((permission) => (
                <label key={permission} className="field field--inline">
                  <input
                    type="checkbox"
                    checked={permissions.includes(permission)}
                    onChange={(event) => {
                      setPermissions((prev) =>
                        event.target.checked ? [...prev, permission] : prev.filter((item) => item !== permission),
                      );
                    }}
                  />
                  <span>
                    <code>{permission}</code> — {PERMISSION_HELP[permission]}
                  </span>
                </label>
              ))}
            </fieldset>

            <div className="widget-editor__actions">
              <button type="button" className="button button--primary" onClick={save}>Save widget</button>
              <button type="button" className="button" onClick={() => setShowPreview((value) => !value)}>
                {showPreview ? 'Hide preview' : 'Show preview'}
              </button>
              {editing ? (
                <button
                  type="button"
                  className="button button--danger"
                  onClick={() => {
                    removeInstance(editing.id);
                    const page = useLayout.getState().pages.findIndex((candidate) =>
                      candidate.items.some((item) => item.kind === 'widget' && item.widgetId === editing.id),
                    );
                    if (page >= 0) {
                      const item = useLayout.getState().pages[page]?.items.find((entry) => entry.kind === 'widget' && entry.widgetId === editing.id);
                      if (item) dispatch({ type: 'remove', page, id: item.id });
                    }
                    toast('Widget deleted');
                    close(null);
                  }}
                >
                  Delete
                </button>
              ) : null}
            </div>
          </div>

          <div className="widget-editor__preview">
            <span className="widget-editor__preview-label">Live preview</span>
            {showPreview ? (
              definition.type === 'html' ? (
                <div className="preview-frame preview-frame--html">
                  <HtmlWidget
                    instanceId={editing?.id ?? 'preview'}
                    config={previewConfig}
                    permissions={permissions}
                    active
                    showConsole
                  />
                </div>
              ) : (
                <div className="preview-frame">
                  <definition.component
                    instanceId={editing?.id ?? 'preview'}
                    title={title}
                    config={config}
                    editMode={false}
                    width={300}
                    height={200}
                    active
                  />
                </div>
              )
            ) : (
              <p className="widget-editor__muted">Preview hidden.</p>
            )}
            <p className="widget-editor__security">
              Runs in <code>&lt;iframe sandbox="allow-scripts"&gt;</code> with a strict CSP. Messages are checked by
              per-mount token and <code>event.source</code>. Network is limited to HTTPS through the host bridge.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
