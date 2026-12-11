import { useEffect, useState } from 'react';
import type { WidgetDefinition, WidgetProps } from './types';

function NotesWidget({ instanceId, config }: WidgetProps) {
  const storageKey = `widget.note.${instanceId}`;
  const [value, setValue] = useState(String(config.text ?? ''));
  const [saved, setSaved] = useState(true);

  useEffect(() => {
    setValue(String(config.text ?? ''));
  }, [config.text]);

  useEffect(() => {
    if (saved) return;
    const timer = setTimeout(() => {
      setSaved(true);
      try {
        localStorage.setItem(storageKey, value);
      } catch {
        // Private mode: keep the session value only.
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [value, saved, storageKey]);

  return (
    <div className="widget-notes">
      <div className="widget-notes__head">
        <span>{config.title || 'Quick note'}</span>
        <span className="widget-notes__status">{saved ? 'Saved' : 'Saving…'}</span>
      </div>
      <textarea
        aria-label="Widget note"
        value={value}
        onChange={(event) => {
          setSaved(false);
          setValue(event.target.value);
        }}
        placeholder="Write a note…"
      />
    </div>
  );
}

export const notesWidget: WidgetDefinition = {
  id: 'notes',
  type: 'notes',
  title: 'Notes',
  description: 'A small auto-saving note.',
  size: { w: 2, h: 2 },
  permissions: [],
  settingsSchema: [
    { key: 'title', label: 'Heading', type: 'text', placeholder: 'Quick note' },
    { key: 'text', label: 'Note text', type: 'textarea' },
  ],
  defaultConfig: { title: 'Quick note', text: '' },
  component: NotesWidget,
};
