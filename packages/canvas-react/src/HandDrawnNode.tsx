import {
  getStrokeDasharray,
  getSubtreeSummary,
  HAND_DRAWN_FONT_FAMILY,
  resolveThemeStrokeColor,
  sketchCollapsedDeckPath,
  sketchDiamondPath,
  sketchEllipsePath,
  sketchRectPath,
  type AnchorSide,
  type CanvasElement,
  type CanvasTheme,
  type CardElement,
  type ContainerElement,
  type Point,
  type SceneStore,
} from '@logyx/canvas-core';
import React, { useMemo, useState } from 'react';

export type ConnectionSide = AnchorSide;
export type ResizeHandle = 'nw' | 'ne' | 'se' | 'sw';

export interface HandDrawnNodeProps {
  readonly element: CanvasElement;
  readonly store: SceneStore;
  readonly isSelected: boolean;
  readonly isLinkTarget: boolean;
  readonly isTextTarget?: boolean;
  readonly autoEdit?: boolean;
  readonly onEditDone?: () => void;
  readonly activeTargetSide?: AnchorSide | null;
  readonly zIndex?: number;
  readonly theme?: CanvasTheme;
  readonly readOnly: boolean;
  readonly cursor?: string;
  readonly onPointerDown: (e: React.PointerEvent<HTMLDivElement>, element: CanvasElement) => void;
  readonly onStartResize: (e: React.PointerEvent<HTMLButtonElement>, element: CanvasElement, handle: ResizeHandle) => void;
}

const SIDE_HIGHLIGHT_STYLES: Readonly<Record<AnchorSide, React.CSSProperties>> = {
  top: { top: -3, left: '18%', width: '64%', height: 5 },
  right: { right: -3, top: '18%', width: 5, height: '64%' },
  bottom: { bottom: -3, left: '18%', width: '64%', height: 5 },
  left: { left: -3, top: '18%', width: 5, height: '64%' },
};

const RESIZE_HANDLES: readonly { readonly handle: ResizeHandle; readonly cursor: string; readonly style: React.CSSProperties }[] = [
  { handle: 'nw', cursor: 'nwse-resize', style: { top: -6, left: -6 } },
  { handle: 'ne', cursor: 'nesw-resize', style: { top: -6, right: -6 } },
  { handle: 'se', cursor: 'nwse-resize', style: { bottom: -6, right: -6 } },
  { handle: 'sw', cursor: 'nesw-resize', style: { bottom: -6, left: -6 } },
];

export function getPortWorldPoint(element: CanvasElement, side: AnchorSide): Point {
  if (side === 'top') return { x: element.x + element.width / 2, y: element.y };
  if (side === 'right') return { x: element.x + element.width, y: element.y + element.height / 2 };
  if (side === 'bottom') return { x: element.x + element.width / 2, y: element.y + element.height };
  return { x: element.x, y: element.y + element.height / 2 };
}

function commitNodeText(store: SceneStore, element: CanvasElement, nextTitle: string, nextBody?: string): void {
  const current = store.getState().elements.get(element.id) ?? element;
  if (current.type === 'card') store.upsertElements([{ ...current, title: nextTitle, text: nextBody ?? current.text }], { label: 'Edit Fokera' });
  else if (current.type === 'container') store.upsertElements([{ ...current, label: nextTitle }], { label: 'Rename Bubble' });
  else if (current.type === 'text') {
    if (nextTitle.trim().length === 0) store.deleteElements([current.id]);
    else store.upsertElements([{ ...current, text: nextTitle }], { label: 'Edit Text' });
  } else if (current.type === 'rect' || current.type === 'diamond' || current.type === 'ellipse') {
    store.upsertElements([{ ...current, label: nextTitle }], { label: 'Edit Shape Label' });
  }
}

function renderContainerHeader(element: ContainerElement, store: SceneStore, readOnly: boolean, strokeColor: string): React.ReactElement {
  const summary = getSubtreeSummary(store.getState().elements, element.id);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: element.collapsed ? '10px' : '6px', height: '100%', justifyContent: element.collapsed ? 'center' : 'flex-start' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', fontWeight: 700, fontSize: '18px' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0, flex: 1 }}>
          <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={strokeColor} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
            {element.collapsed ? <path d="m12 2 10 5-10 5L2 7l10-5Zm10 10-10 5-10-5m20 5-10 5-10-5" /> : <rect x="3" y="4" width="18" height="16" rx="3" strokeDasharray="4 3" />}
          </svg>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: element.collapsed ? 'nowrap' : 'normal' }}>{element.label}</span>
        </span>
        {!readOnly && (
          <button
            type="button" aria-label={element.collapsed ? `Expand ${element.label}` : `Collapse ${element.label}`}
            onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); store.toggleContainerCollapse(element.id); }}
            style={{
              display: 'inline-flex', alignItems: 'center', flexShrink: 0, whiteSpace: 'nowrap', fontSize: '14px', fontWeight: 700, lineHeight: 1.2, padding: '4px 10px',
              borderRadius: '6px', border: `1.5px dashed ${strokeColor}`, background: element.collapsed ? 'rgba(16, 185, 129, 0.22)' : 'rgba(16, 185, 129, 0.1)', color: 'inherit', cursor: 'pointer', fontFamily: HAND_DRAWN_FONT_FAMILY,
            }}
          >
            {element.collapsed ? '+ Expand' : '− Collapse'}
          </button>
        )}
      </div>
      {(element.collapsed || summary.totalDescendantCount > 0) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', opacity: 0.92 }}>
          <span style={{ padding: '2px 9px', borderRadius: '999px', border: `1px dashed ${strokeColor}`, background: 'rgba(16, 185, 129, 0.12)', whiteSpace: 'nowrap' }}>
            {summary.totalDescendantCount} items ({summary.cardCount} Fokeras · {summary.nestedContainerCount} Bubbles)
          </span>
        </div>
      )}
    </div>
  );
}

const WRAP_TEXT_STYLE: React.CSSProperties = {
  whiteSpace: 'pre-wrap', overflowWrap: 'break-word', wordBreak: 'break-word', overflow: 'hidden',
};

function computeWrappedLineCount(text: string, element?: CanvasElement): number {
  const fontSize = element?.style.fontSize || 18;
  const pad = element?.type === 'text' ? 12 : 28;
  const charsPerLine = Math.max(1, Math.floor(Math.max(36, (element?.width ?? 160) - pad) / (fontSize * 0.56)));
  return Math.max(1, (text || '').split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / charsPerLine)), 0));
}

function syncTextareaAndExpandElement(el: HTMLTextAreaElement, store?: SceneStore, element?: CanvasElement): void {
  const fontSize = element?.style.fontSize || 18;
  const pad = element?.type === 'text' ? 12 : 28;
  const totalLines = computeWrappedLineCount(el.value, element);
  el.rows = totalLines;
  const lineBlockH = Math.ceil(totalLines * fontSize * 1.38);
  el.style.height = 'auto';
  const measuredH = Math.max(el.scrollHeight || 0, lineBlockH);
  el.style.height = `${measuredH}px`;
  if (!store || !element) return;
  const current = store.getState().elements.get(element.id) ?? element;
  const nextH = Math.max(current.height, measuredH + pad);
  if (current.type === 'rect' || current.type === 'ellipse' || current.type === 'diamond') {
    store.upsertElements([{ ...current, height: nextH, label: el.value }], { recordHistory: false });
  } else if (current.type === 'text') {
    store.upsertElements([{ ...current, height: nextH, text: el.value }], { recordHistory: false });
  } else if (nextH > current.height) {
    store.upsertElements([{ ...current, height: nextH }], { recordHistory: false });
  }
}

function handleMultilineKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>, store?: SceneStore, element?: CanvasElement): void {
  if (e.key !== 'Enter') return;
  if (!e.shiftKey) { e.preventDefault(); e.currentTarget.blur(); return; }
  e.preventDefault();
  const el = e.currentTarget;
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  el.value = `${el.value.slice(0, start)}\n${el.value.slice(end)}`;
  el.selectionStart = start + 1; el.selectionEnd = start + 1;
  syncTextareaAndExpandElement(el, store, element);
}

function renderCardContent(element: CardElement, editing: boolean, onDone: () => void, onSave: (title: string, body?: string) => void): React.ReactElement {
  const baseFont = element.style.fontSize || 18;
  const align = element.style.textAlign || 'left';
  if (!editing) {
    return (
      <div style={{ textAlign: align }}>
        <div style={{ fontWeight: 700, fontSize: `${Math.round(baseFont * 1.05)}px`, marginBottom: '4px', borderBottom: '1px dashed rgba(148, 163, 184, 0.35)', paddingBottom: '3px', ...WRAP_TEXT_STYLE }}>{element.title}</div>
        <div style={{ fontSize: `${Math.max(12, baseFont - 2)}px`, opacity: 0.88, ...WRAP_TEXT_STYLE }}>{element.text || 'Double-click to write Fokera note...'}</div>
      </div>
    );
  }
  return (
    <div onPointerDown={(e) => e.stopPropagation()} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <textarea
        autoFocus aria-label="Edit card title" defaultValue={element.title} rows={computeWrappedLineCount(element.title, element)} wrap="soft"
        onKeyDown={(e) => handleMultilineKeyDown(e)} onChange={(e) => onSave(e.target.value, element.text)} onBlur={(e) => { onSave(e.target.value, element.text); onDone(); }}
        style={{ fontWeight: 700, fontSize: `${baseFont}px`, textAlign: align, background: 'transparent', border: 'none', outline: 'none', color: 'inherit', fontFamily: HAND_DRAWN_FONT_FAMILY, resize: 'none', ...WRAP_TEXT_STYLE }}
      />
      <textarea
        aria-label="Edit card body" defaultValue={element.text} rows={Math.max(3, computeWrappedLineCount(element.text, element))} wrap="soft"
        onKeyDown={(e) => handleMultilineKeyDown(e)} onChange={(e) => onSave(element.title, e.target.value)}
        style={{ fontSize: `${Math.max(12, baseFont - 2)}px`, textAlign: align, background: 'transparent', border: 'none', outline: 'none', color: 'inherit', fontFamily: HAND_DRAWN_FONT_FAMILY, resize: 'none', ...WRAP_TEXT_STYLE }}
      />
    </div>
  );
}

export function HandDrawnNode(props: HandDrawnNodeProps): React.ReactElement | null {
  const { element, store, isSelected, isLinkTarget, isTextTarget = false, autoEdit = false, onEditDone, activeTargetSide, zIndex = 1, theme = 'dark', readOnly, onPointerDown, onStartResize } = props;
  const [editing, setEditing] = useState(false);
  const isEditing = editing || autoEdit;
  const finishEditing = (): void => { setEditing(false); onEditDone?.(); };

  const sketch = useMemo(() => {
    const r = 1.4;
    if (element.type === 'diamond') return sketchDiamondPath(element.width, element.height, element.seed, r);
    if (element.type === 'ellipse') return sketchEllipsePath(element.width, element.height, element.seed, r);
    const roundness = element.type === 'rect' && (element.style.roundness ?? 0) >= 14 ? element.style.roundness : 0;
    return sketchRectPath(element.width, element.height, element.seed, r, roundness);
  }, [element.type, element.width, element.height, element.seed, element.style.roundness]);

  const deckPath = useMemo(() => {
    if (element.type !== 'container' || !element.collapsed) return '';
    return sketchCollapsedDeckPath(element.width, element.height, element.seed, 1.4);
  }, [element]);

  if (element.type === 'arrow' || element.type === 'line' || element.type === 'draw') return null;

  const isBoundText = element.type === 'text' && Boolean(element.parentId);
  const strokeColor = resolveThemeStrokeColor(element.style.stroke, theme);
  const fillVal = element.style.fill;
  const isHexFill = fillVal.startsWith('#') && fillVal.length === 7;
  const fillOpacity = fillVal === 'transparent' ? (isTextTarget ? 0.12 : 0) : isHexFill ? (element.type === 'container' && !element.collapsed ? 0.14 : 0.28) : 1;
  const hachureStroke = isHexFill ? fillVal : strokeColor;
  const saveText = (title: string, body?: string): void => commitNodeText(store, element, title, body);
  const canResize = isSelected && !readOnly && !isBoundText && !(element.type === 'container' && element.collapsed);
  const dashArray =
    getStrokeDasharray(element.style.strokeStyle, element.style.strokeWidth) ??
    (element.type === 'container' && !element.collapsed ? '9 6' : undefined);
  const nodePadding =
    element.type === 'text' ? '4px 6px' : element.type === 'container' && element.collapsed ? '16px 20px' : '12px 14px';

  return (
    <div
      data-element-id={element.id} data-element-type={element.type} data-text-hover={isTextTarget ? 'true' : undefined}
      onPointerDown={(e) => onPointerDown(e, element)}
      onDoubleClick={(e) => { if (!readOnly) { e.stopPropagation(); setEditing(true); } }}
      style={{
        position: 'absolute', left: element.x, top: element.y, width: element.width, height: element.height, zIndex,
        padding: nodePadding, pointerEvents: 'auto', cursor: readOnly ? 'default' : (props.cursor ?? 'grab'),
        boxSizing: 'border-box', fontFamily: HAND_DRAWN_FONT_FAMILY, opacity: element.style.opacity ?? 1,
        outline: isSelected && !isBoundText && !isEditing ? '1.5px dashed rgba(16, 185, 129, 0.85)' : undefined, outlineOffset: '5px',
      }}
    >
      {element.type !== 'text' && (
        <svg width={element.width} height={element.height} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none', filter: isTextTarget ? 'drop-shadow(0 0 8px rgba(97, 85, 245, 0.7))' : undefined }}>
          <path d={sketch.fillPath} fill={isTextTarget && fillVal === 'transparent' ? '#6155f5' : fillVal} fillOpacity={fillOpacity} stroke="none" />
          {sketch.hachurePath && fillVal !== 'transparent' && (
            <path d={sketch.hachurePath} fill="none" stroke={hachureStroke} strokeWidth={1.2} strokeOpacity={element.type === 'container' && !element.collapsed ? 0.14 : 0.42} strokeLinecap="round" />
          )}
          {deckPath && (
            <path d={deckPath} data-testid={`collapsed-deck-${element.id}`} fill="none" stroke={strokeColor} strokeWidth={element.style.strokeWidth} strokeOpacity={0.85} strokeLinecap="round" />
          )}
          <path d={sketch.strokePath} fill="none" stroke={isTextTarget ? '#818cf8' : strokeColor} strokeWidth={element.style.strokeWidth} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dashArray} />
        </svg>
      )}

      <div style={{ position: 'relative', zIndex: 1, height: '100%' }}>
        {element.type === 'container' && renderContainerHeader(element, store, readOnly, strokeColor)}
        {element.type === 'card' && renderCardContent(element, isEditing, finishEditing, saveText)}
        {(element.type === 'rect' || element.type === 'ellipse' || element.type === 'diamond') && (
          <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: element.style.textAlign || 'center', fontSize: `${element.style.fontSize || 18}px`, fontWeight: 600 }}>
            {isEditing ? (
              <textarea
                autoFocus aria-label="Edit shape label" defaultValue={element.label ?? ''} rows={computeWrappedLineCount(element.label ?? '', element)} wrap="soft"
                ref={(el) => { if (el) syncTextareaAndExpandElement(el, undefined, element); }}
                onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => handleMultilineKeyDown(e, store, element)}
                onChange={(e) => syncTextareaAndExpandElement(e.currentTarget, store, element)}
                onBlur={(e) => { saveText(e.target.value); finishEditing(); }}
                style={{ width: '100%', textAlign: element.style.textAlign || 'center', background: 'transparent', border: 'none', outline: 'none', color: 'inherit', fontFamily: HAND_DRAWN_FONT_FAMILY, fontSize: `${element.style.fontSize || 18}px`, lineHeight: 1.35, padding: 0, resize: 'none', ...WRAP_TEXT_STYLE }}
              />
            ) : (
              <span style={{ width: '100%', ...WRAP_TEXT_STYLE }}>{element.label}</span>
            )}
          </div>
        )}
        {element.type === 'text' && (
          <div
            style={{
              height: '100%', display: 'flex', alignItems: element.parentId ? 'center' : 'flex-start',
              justifyContent: element.style.textAlign === 'center' ? 'center' : element.style.textAlign === 'right' ? 'flex-end' : 'flex-start',
              textAlign: element.style.textAlign, fontSize: `${element.style.fontSize}px`, fontWeight: 600, color: strokeColor,
            }}
          >
            {isEditing ? (
              <textarea
                autoFocus aria-label="Edit text content" defaultValue={element.text} rows={computeWrappedLineCount(element.text, element)} wrap="soft"
                ref={(el) => { if (el) syncTextareaAndExpandElement(el, undefined, element); }}
                onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => handleMultilineKeyDown(e, store, element)}
                onChange={(e) => syncTextareaAndExpandElement(e.currentTarget, store, element)}
                onBlur={(e) => { saveText(e.target.value); finishEditing(); }}
                style={{ width: '100%', textAlign: element.style.textAlign, background: 'transparent', border: 'none', outline: 'none', color: 'inherit', fontFamily: HAND_DRAWN_FONT_FAMILY, fontSize: `${element.style.fontSize}px`, lineHeight: 1.35, padding: 0, resize: 'none', ...WRAP_TEXT_STYLE }}
              />
            ) : (
              <span style={{ width: '100%', ...WRAP_TEXT_STYLE }}>{element.text}</span>
            )}
          </div>
        )}
      </div>

      {isLinkTarget && activeTargetSide && !readOnly && (
        <div
          data-testid={`connect-side-${activeTargetSide}-${element.id}`}
          style={{
            position: 'absolute', ...SIDE_HIGHLIGHT_STYLES[activeTargetSide], borderRadius: '999px',
            background: '#22c55e', boxShadow: '0 0 12px rgba(34, 197, 94, 0.9)', pointerEvents: 'none', zIndex: 10,
          }}
        />
      )}

      {canResize &&
        RESIZE_HANDLES.map((h) => (
          <button key={h.handle} type="button" data-testid={`resize-handle-${h.handle}-${element.id}`} title={`Resize (${h.handle.toUpperCase()})`} aria-label={`Resize ${h.handle} of ${element.id}`} onPointerDown={(e) => onStartResize(e, element, h.handle)} style={{ position: 'absolute', ...h.style, width: 11, height: 11, padding: 0, borderRadius: '2px', border: `1.5px solid ${theme === 'dark' ? '#0f172a' : '#ffffff'}`, background: '#10b981', cursor: h.cursor, zIndex: 11 }} />
        ))}
    </div>
  );
}
