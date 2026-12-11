import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useApps } from '../store/apps';

interface AppIconProps {
  packageName: string;
  label: string;
  index: number;
  itemId: string;
  tabIndex: number;
  editMode: boolean;
  size: number;
  onOpen: () => void;
  onContextMenu: (event: { clientX: number; clientY: number }) => void;
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onMove: (direction: -1 | 1) => void;
}

/**
 * One launchable app. The icon loads only when the tile scrolls into view and
 * comes from the native LRU/IndexedDB cache, so a 100-app drawer does not block
 * the first paint.
 */
export function AppIcon({
  packageName,
  label,
  index,
  itemId,
  tabIndex,
  editMode,
  size,
  onOpen,
  onContextMenu,
  onPointerDown,
  onMove,
}: AppIconProps) {
  const icon = useApps((state) => state.icons[packageName]);
  const loadIcon = useApps((state) => state.loadIcon);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const [visible, setVisible] = useState(false);
  const longPress = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    const node = buttonRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '120px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (visible && icon === undefined) void loadIcon(packageName);
  }, [visible, icon, loadIcon, packageName]);

  useEffect(() => () => {
    if (longPress.current) clearTimeout(longPress.current);
  }, []);

  const openContextMenu = (x: number, y: number) => {
    if (navigator.vibrate) navigator.vibrate(8);
    onContextMenu({ clientX: x, clientY: y });
  };

  return (
    <div
      className={`app-tile ${editMode ? 'is-editing' : ''}`}
      style={{ ['--icon-size' as string]: `${size}px`, ['--i' as string]: index }}
      data-item-id={itemId}
      data-package={packageName}
      data-focus-index={index}
    >
      <button
        ref={buttonRef}
        type="button"
        className="app-tile__button"
        tabIndex={editMode ? -1 : tabIndex}
        aria-label={`${label}${editMode ? ', editing' : ''}`}
        onPointerDown={(event) => {
          onPointerDown(event);
          longPress.current = setTimeout(() => {
            suppressClick.current = true;
            openContextMenu(event.clientX, event.clientY);
          }, 460);
        }}
        onPointerUp={() => {
          if (longPress.current) clearTimeout(longPress.current);
        }}
        onPointerCancel={() => {
          if (longPress.current) clearTimeout(longPress.current);
        }}
        onClick={(event) => {
          if (suppressClick.current) {
            suppressClick.current = false;
            return;
          }
          if (editMode) {
            openContextMenu(event.clientX, event.clientY);
          } else {
            onOpen();
          }
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          openContextMenu(event.clientX, event.clientY);
        }}
      >
        <span className="app-tile__icon">
          {icon ? (
            <img src={icon} alt="" width={size} height={size} draggable={false} loading="lazy" decoding="async" />
          ) : (
            <span className="app-tile__placeholder" aria-hidden="true">
              {label.slice(0, 1).toUpperCase()}
            </span>
          )}
        </span>
        <span className="app-tile__label">{label}</span>
      </button>
      {editMode ? (
        <div className="app-tile__edit">
          <button type="button" className="icon-button" aria-label={`Remove ${label}`} onClick={() => openContextMenu(0, 0)}>
            ✕
          </button>
          <button type="button" className="icon-button" aria-label={`Move ${label} left`} onClick={() => onMove(-1)}>
            ‹
          </button>
          <button type="button" className="icon-button" aria-label={`Move ${label} right`} onClick={() => onMove(1)}>
            ›
          </button>
        </div>
      ) : null}
    </div>
  );
}
