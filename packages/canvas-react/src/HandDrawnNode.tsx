import {
  getSubtreeSummary,
  HAND_DRAWN_FONT_FAMILY,
  sketchDiamondPath,
  sketchEllipsePath,
  sketchRectPath,
  type CanvasElement,
  type CardElement,
  type ContainerElement,
  type SceneStore,
} from '@logyx/canvas-core';
import React, { useMemo, useState } from 'react';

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
  ) => void;
}

function commitNodeText(
  store: SceneStore,
  element: CanvasElement,
  nextTitle: string,
  nextBody?: string,
): void {
  if (element.type === 'card') {
    store.upsertElements([{ ...element, title: nextTitle, text: nextBody ?? element.text }], {
      label: 'Edit Fokera',
    });
  } else if (element.type === 'container') {
    store.upsertElements([{ ...element, label: nextTitle }], { label: 'Rename Bubble' });
  } else if (element.type === 'text') {
    store.upsertElements([{ ...element, text: nextTitle }], { label: 'Edit Text' });
  } else if (element.type === 'rect' || element.type === 'diamond' || element.type === 'ellipse') {
    store.upsertElements([{ ...element, label: nextTitle }], { label: 'Edit Shape Label' });
  }
}

function renderContainerHeader(
  element: ContainerElement,
  store: SceneStore,
  readOnly: boolean,
): React.ReactElement {
  const summary = getSubtreeSummary(store.getState().elements, element.id);
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        fontWeight: 700,
        fontSize: '18px',
      }}
    >
      <span>{element.label}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        {summary.totalDescendantCount > 0 && (
          <span
            style={{
              fontSize: '13px',
              padding: '2px 8px',
              borderRadius: '999px',
              background: 'rgba(97, 85, 245, 0.22)',
            }}
          >
            {summary.totalDescendantCount} items
          </span>
        )}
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
              fontSize: '13px',
              padding: '2px 8px',
              borderRadius: '6px',
              border: '1px solid rgba(97, 85, 245, 0.45)',
              background: 'rgba(15, 23, 42, 0.4)',
              color: 'inherit',
              cursor: 'pointer',
              fontFamily: HAND_DRAWN_FONT_FAMILY,
            }}
          >
            {element.collapsed ? 'Expand' : 'Collapse'}
          </button>
        )}
      </div>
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
        <div style={{ fontWeight: 700, fontSize: '19px', marginBottom: '4px' }}>{element.title}</div>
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
        style={{
          fontWeight: 700,
          fontSize: '18px',
          background: 'transparent',
          border: '1px dashed #6155f5',
          color: 'inherit',
          fontFamily: HAND_DRAWN_FONT_FAMILY,
        }}
      />
      <textarea
        defaultValue={element.text}
        rows={3}
        onChange={(e) => onSave(element.title, e.target.value)}
        style={{
          fontSize: '15px',
          background: 'transparent',
          border: '1px dashed rgba(97, 85, 245, 0.5)',
          color: 'inherit',
          fontFamily: HAND_DRAWN_FONT_FAMILY,
        }}
      />
    </div>
  );
}

export function HandDrawnNode({
  element,
  store,
  isSelected,
  isLinkTarget,
  readOnly,
  onPointerDown,
  onStartQuickLink,
}: HandDrawnNodeProps): React.ReactElement | null {
  const [editing, setEditing] = useState(false);

  const sketch = useMemo(() => {
    const r = element.style.roughness;
    if (element.type === 'diamond') return sketchDiamondPath(element.width, element.height, element.seed, r);
    if (element.type === 'ellipse') return sketchEllipsePath(element.width, element.height, element.seed, r);
    return sketchRectPath(element.width, element.height, element.seed, r);
  }, [element.type, element.width, element.height, element.seed, element.style.roughness]);

  if (element.type === 'arrow' || element.type === 'line' || element.type === 'draw') return null;

  const strokeColor = isLinkTarget ? '#22c55e' : isSelected ? '#6155f5' : element.style.stroke;
  const saveText = (title: string, body?: string): void => commitNodeText(store, element, title, body);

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
        padding: element.type === 'text' ? '4px 6px' : '14px',
        pointerEvents: 'auto',
        cursor: readOnly ? 'default' : 'grab',
        boxSizing: 'border-box',
        fontFamily: HAND_DRAWN_FONT_FAMILY,
        outline: isSelected
          ? '1.5px dashed rgba(97, 85, 245, 0.75)'
          : isLinkTarget
            ? '2px solid #22c55e'
            : undefined,
        outlineOffset: '4px',
      }}
    >
      {element.type !== 'text' && (
        <svg
          width={element.width}
          height={element.height}
          style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }}
        >
          <path d={sketch.fillPath} fill={element.style.fill} stroke="none" />
          <path
            d={sketch.strokePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth={element.style.strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={element.type === 'container' && !element.collapsed ? '8 5' : undefined}
          />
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
          <div style={{ fontSize: `${element.style.fontSize}px`, fontWeight: 600 }}>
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

      {isSelected && !readOnly && (
        <button
          type="button"
          title="Drag from here to create a curved Red String link"
          aria-label={`Connect from ${element.id}`}
          onPointerDown={(e) => onStartQuickLink(e, element)}
          style={{
            position: 'absolute',
            right: -10,
            top: '50%',
            transform: 'translateY(-50%)',
            width: 18,
            height: 18,
            borderRadius: '999px',
            border: '2px solid #ffffff',
            background: '#ef4444',
            boxShadow: '0 0 10px rgba(239, 68, 68, 0.8)',
            cursor: 'crosshair',
            zIndex: 10,
          }}
        />
      )}
    </div>
  );
}
