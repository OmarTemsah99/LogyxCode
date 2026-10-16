import {
  getSubtreeSummary,
  HAND_DRAWN_FONT_FAMILY,
  sketchCollapsedDeckPath,
  sketchDiamondPath,
  sketchEllipsePath,
  sketchRectPath,
  type CanvasElement,
  type CardElement,
  type ContainerElement,
  type Point,
  type SceneStore,
} from '@logyx/canvas-core';
import React, { useMemo, useState } from 'react';

export type ConnectionSide = 'top' | 'right' | 'bottom' | 'left';
export type ResizeHandle = 'nw' | 'ne' | 'se' | 'sw';

export interface HandDrawnNodeProps {
  readonly element: CanvasElement;
  readonly store: SceneStore;
  readonly isSelected: boolean;
  readonly isLinkTarget: boolean;
  readonly readOnly: boolean;
  readonly onPointerDown: (e: React.PointerEvent<HTMLDivElement>, element: CanvasElement) => void;
  readonly onStartQuickLink: (
    e: React.PointerEvent<HTMLButtonElement>,
    element: CanvasElement,
    anchorWorld: Point,
  ) => void;
  readonly onStartResize: (
    e: React.PointerEvent<HTMLButtonElement>,
    element: CanvasElement,
    handle: ResizeHandle,
  ) => void;
}

const CONNECTION_PORTS: readonly { readonly side: ConnectionSide; readonly style: React.CSSProperties }[] = [
  { side: 'top', style: { top: -8, left: '50%', transform: 'translateX(-50%)' } },
  { side: 'right', style: { right: -8, top: '50%', transform: 'translateY(-50%)' } },
  { side: 'bottom', style: { bottom: -8, left: '50%', transform: 'translateX(-50%)' } },
  { side: 'left', style: { left: -8, top: '50%', transform: 'translateY(-50%)' } },
];

const RESIZE_HANDLES: readonly { readonly handle: ResizeHandle; readonly cursor: string; readonly style: React.CSSProperties }[] = [
  { handle: 'nw', cursor: 'nwse-resize', style: { top: -6, left: -6 } },
  { handle: 'ne', cursor: 'nesw-resize', style: { top: -6, right: -6 } },
  { handle: 'se', cursor: 'nwse-resize', style: { bottom: -6, right: -6 } },
  { handle: 'sw', cursor: 'nesw-resize', style: { bottom: -6, left: -6 } },
];

export function getPortWorldPoint(element: CanvasElement, side: ConnectionSide): Point {
  if (side === 'top') return { x: element.x + element.width / 2, y: element.y };
  if (side === 'right') return { x: element.x + element.width, y: element.y + element.height / 2 };
  if (side === 'bottom') return { x: element.x + element.width / 2, y: element.y + element.height };
  return { x: element.x, y: element.y + element.height / 2 };
}

function commitNodeText(store: SceneStore, element: CanvasElement, nextTitle: string, nextBody?: string): void {
  if (element.type === 'card') {
    store.upsertElements([{ ...element, title: nextTitle, text: nextBody ?? element.text }], { label: 'Edit Fokera' });
  } else if (element.type === 'container') {
    store.upsertElements([{ ...element, label: nextTitle }], { label: 'Rename Bubble' });
  } else if (element.type === 'text') {
    store.upsertElements([{ ...element, text: nextTitle }], { label: 'Edit Text' });
  } else if (element.type === 'rect' || element.type === 'diamond' || element.type === 'ellipse') {
    store.upsertElements([{ ...element, label: nextTitle }], { label: 'Edit Shape Label' });
  }
}

function renderContainerHeader(element: ContainerElement, store: SceneStore, readOnly: boolean): React.ReactElement {
  const summary = getSubtreeSummary(store.getState().elements, element.id);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', height: '100%', justifyContent: element.collapsed ? 'center' : 'flex-start' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontWeight: 700, fontSize: '19px' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span aria-hidden="true">{element.collapsed ? '🗂️' : '🫧'}</span>
          <span>{element.label}</span>
        </span>
        {!readOnly && (
          <button
            type="button"
            aria-label={element.collapsed ? `Expand ${element.label}` : `Collapse ${element.label}`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              store.toggleContainerCollapse(element.id);
            }}
            style={{
              fontSize: '14px',
              fontWeight: 700,
              padding: '2px 10px',
              borderRadius: '6px',
              border: `1.5px dashed ${element.style.stroke}`,
              background: element.collapsed ? 'rgba(97, 85, 245, 0.22)' : 'rgba(15, 23, 42, 0.35)',
              color: 'inherit',
              cursor: 'pointer',
              fontFamily: HAND_DRAWN_FONT_FAMILY,
            }}
          >
            {element.collapsed ? '+ Expand' : '− Collapse'}
          </button>
        )}
      </div>
      {(element.collapsed || summary.totalDescendantCount > 0) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px', opacity: 0.9 }}>
          <span style={{ padding: '1px 8px', borderRadius: '999px', border: `1px dashed ${element.style.stroke}`, background: 'rgba(97, 85, 245, 0.14)' }}>
            {summary.totalDescendantCount} items ({summary.cardCount} Fokeras · {summary.nestedContainerCount} Bubbles)
          </span>
        </div>
      )}
    </div>
  );
}

function renderCardContent(
  element: CardElement,
  editing: boolean,
  onDone: () => void,
  onSave: (title: string, body?: string) => void,
): React.ReactElement {
  if (!editing) {
    return (
      <>
        <div style={{ fontWeight: 700, fontSize: '19px', marginBottom: '4px', borderBottom: '1px dashed rgba(148, 163, 184, 0.3)', paddingBottom: '3px' }}>
          {element.title}
        </div>
        <div style={{ fontSize: '16px', opacity: 0.88, whiteSpace: 'pre-wrap' }}>
          {element.text || 'Double-click to write Fokera note...'}
        </div>
      </>
    );
  }
  return (
    <div onPointerDown={(e) => e.stopPropagation()} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <input
        autoFocus
        defaultValue={element.title}
        onBlur={(e) => {
          onSave(e.target.value, element.text);
          onDone();
        }}
        style={{ fontWeight: 700, fontSize: '18px', background: 'transparent', border: '1px dashed #6155f5', color: 'inherit', fontFamily: HAND_DRAWN_FONT_FAMILY }}
      />
      <textarea
        defaultValue={element.text}
        rows={3}
        onChange={(e) => onSave(element.title, e.target.value)}
        style={{ fontSize: '15px', background: 'transparent', border: '1px dashed rgba(97, 85, 245, 0.5)', color: 'inherit', fontFamily: HAND_DRAWN_FONT_FAMILY }}
      />
    </div>
  );
}

export function HandDrawnNode(props: HandDrawnNodeProps): React.ReactElement | null {
  const { element, store, isSelected, isLinkTarget, readOnly, onPointerDown, onStartQuickLink, onStartResize } = props;
  const [editing, setEditing] = useState(false);

  const sketch = useMemo(() => {
    const r = element.style.roughness;
    if (element.type === 'diamond') return sketchDiamondPath(element.width, element.height, element.seed, r);
    if (element.type === 'ellipse') return sketchEllipsePath(element.width, element.height, element.seed, r);
    return sketchRectPath(element.width, element.height, element.seed, r);
  }, [element.type, element.width, element.height, element.seed, element.style.roughness]);

  const deckPath = useMemo(() => {
    if (element.type !== 'container' || !element.collapsed) return '';
    return sketchCollapsedDeckPath(element.width, element.height, element.seed, element.style.roughness);
  }, [element]);

  if (element.type === 'arrow' || element.type === 'line' || element.type === 'draw') return null;

  const strokeColor = isLinkTarget ? '#22c55e' : element.style.stroke;
  const saveText = (title: string, body?: string): void => commitNodeText(store, element, title, body);
  const canResize = isSelected && !readOnly && !(element.type === 'container' && element.collapsed);

  return (
    <div
      data-element-id={element.id}
      data-element-type={element.type}
      onPointerDown={(e) => onPointerDown(e, element)}
      onDoubleClick={(e) => {
        if (!readOnly) {
          e.stopPropagation();
          setEditing(true);
        }
      }}
      style={{
        position: 'absolute',
        left: element.x,
        top: element.y,
        width: element.width,
        height: element.height,
        padding: element.type === 'text' ? '4px 6px' : '12px 14px',
        pointerEvents: 'auto',
        cursor: readOnly ? 'default' : 'grab',
        boxSizing: 'border-box',
        fontFamily: HAND_DRAWN_FONT_FAMILY,
        outline: isSelected ? '1.5px dashed rgba(97, 85, 245, 0.85)' : isLinkTarget ? '2px solid #22c55e' : undefined,
        outlineOffset: '5px',
      }}
    >
      {element.type !== 'text' && (
        <svg width={element.width} height={element.height} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }}>
          <path d={sketch.fillPath} fill={element.style.fill} stroke="none" />
          {sketch.hachurePath && element.style.fill !== 'transparent' && (
            <path d={sketch.hachurePath} fill="none" stroke={strokeColor} strokeWidth={1} strokeOpacity={element.type === 'container' && !element.collapsed ? 0.08 : 0.22} strokeLinecap="round" />
          )}
          {deckPath && (
            <path d={deckPath} data-testid={`collapsed-deck-${element.id}`} fill="none" stroke={strokeColor} strokeWidth={element.style.strokeWidth} strokeOpacity={0.85} strokeLinecap="round" />
          )}
          <path d={sketch.strokePath} fill="none" stroke={strokeColor} strokeWidth={element.style.strokeWidth} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={element.type === 'container' && !element.collapsed ? '9 6' : undefined} />
        </svg>
      )}

      <div style={{ position: 'relative', zIndex: 1, height: '100%' }}>
        {element.type === 'container' && renderContainerHeader(element, store, readOnly)}
        {element.type === 'card' && renderCardContent(element, editing, () => setEditing(false), saveText)}
        {(element.type === 'rect' || element.type === 'ellipse' || element.type === 'diamond') && (
          <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontSize: '18px', fontWeight: 600 }}>
            {editing ? (
              <input
                autoFocus
                defaultValue={element.label ?? ''}
                onPointerDown={(e) => e.stopPropagation()}
                onBlur={(e) => {
                  saveText(e.target.value);
                  setEditing(false);
                }}
                style={{ width: '85%', textAlign: 'center', background: 'transparent', border: '1px dashed #6155f5', color: 'inherit', fontFamily: HAND_DRAWN_FONT_FAMILY, fontSize: '18px' }}
              />
            ) : (
              <span>{element.label}</span>
            )}
          </div>
        )}
        {element.type === 'text' && (
          <div style={{ fontSize: `${element.style.fontSize}px`, fontWeight: 600, color: element.style.stroke }}>
            {editing ? (
              <input
                autoFocus
                defaultValue={element.text}
                onPointerDown={(e) => e.stopPropagation()}
                onBlur={(e) => {
                  saveText(e.target.value);
                  setEditing(false);
                }}
                style={{ background: 'transparent', border: '1px dashed #6155f5', color: 'inherit', fontFamily: HAND_DRAWN_FONT_FAMILY, fontSize: `${element.style.fontSize}px` }}
              />
            ) : (
              element.text
            )}
          </div>
        )}
      </div>

      {isSelected &&
        !readOnly &&
        CONNECTION_PORTS.map((port) => (
          <button
            key={port.side}
            type="button"
            data-testid={`connect-port-${port.side}-${element.id}`}
            title={`Drag from ${port.side} to connect a curved Red String link`}
            aria-label={port.side === 'right' ? `Connect from ${element.id}` : `Connect from ${port.side} of ${element.id}`}
            onPointerDown={(e) => onStartQuickLink(e, element, getPortWorldPoint(element, port.side))}
            style={{ position: 'absolute', ...port.style, width: 14, height: 14, padding: 0, borderRadius: '999px', border: '2px solid #ffffff', background: '#ef4444', boxShadow: '0 0 8px rgba(239, 68, 68, 0.75)', cursor: 'crosshair', zIndex: 10 }}
          />
        ))}

      {canResize &&
        RESIZE_HANDLES.map((h) => (
          <button
            key={h.handle}
            type="button"
            data-testid={`resize-handle-${h.handle}-${element.id}`}
            title={`Resize (${h.handle.toUpperCase()})`}
            aria-label={`Resize ${h.handle} of ${element.id}`}
            onPointerDown={(e) => onStartResize(e, element, h.handle)}
            style={{ position: 'absolute', ...h.style, width: 11, height: 11, padding: 0, borderRadius: '2px', border: '1.5px solid #ffffff', background: '#6155f5', cursor: h.cursor, zIndex: 11 }}
          />
        ))}
    </div>
  );
}
