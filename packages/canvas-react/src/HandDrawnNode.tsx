import {
  getStrokeDasharray, getSubtreeSummary, HAND_DRAWN_FONT_FAMILY, resolveThemeStrokeColor,
  sketchCollapsedDeckPath, sketchDiamondPath, sketchEllipsePath, sketchRectPath,
  type AnchorSide, type CanvasElement, type CanvasTheme, type CardElement, type ContainerElement, type Point, type SceneStore,
} from '@logyx/canvas-core';
import { Tooltip } from 'radix-ui';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CanvasTooltip } from './StyleTypographyAndLayout.js';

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
  readonly onEditingChange?: (elementId: string, isEditing: boolean) => void;
  readonly nodeRef?: (node: HTMLDivElement | null) => void;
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
  { handle: 'nw', cursor: 'nwse-resize', style: { top: -12, left: -12 } },
  { handle: 'ne', cursor: 'nesw-resize', style: { top: -12, right: -12 } },
  { handle: 'se', cursor: 'nwse-resize', style: { bottom: -12, right: -12 } },
  { handle: 'sw', cursor: 'nesw-resize', style: { bottom: -12, left: -12 } },
];

export function getPortWorldPoint(element: CanvasElement, side: AnchorSide): Point {
  if (side === 'top') return { x: element.x + element.width / 2, y: element.y };
  if (side === 'right') return { x: element.x + element.width, y: element.y + element.height / 2 };
  if (side === 'bottom') return { x: element.x + element.width / 2, y: element.y + element.height };
  return { x: element.x, y: element.y + element.height / 2 };
}

function updateNodeTextLive(store: SceneStore, element: CanvasElement, nextTitle?: string, nextBody?: string): void {
  const current = store.getState().elements.get(element.id) ?? element;
  if (current.type === 'card') {
    store.upsertElements([{ ...current, title: nextTitle ?? current.title, text: nextBody ?? current.text }], { recordHistory: false });
  } else if (current.type === 'container' && nextTitle !== undefined) {
    store.upsertElements([{ ...current, label: nextTitle }], { recordHistory: false });
  } else if (current.type === 'text' && nextTitle !== undefined) {
    store.upsertElements([{ ...current, text: nextTitle }], { recordHistory: false });
  } else if ((current.type === 'rect' || current.type === 'diamond' || current.type === 'ellipse') && nextTitle !== undefined) {
    store.upsertElements([{ ...current, label: nextTitle }], { recordHistory: false });
  }
}

function hasNodeTextOrBoundsChanged(before: CanvasElement, after: CanvasElement): boolean {
  if (before.width !== after.width || before.height !== after.height) return true;
  if (before.type === 'card' && after.type === 'card') {
    return before.title !== after.title || before.text !== after.text;
  }
  if (before.type === 'container' && after.type === 'container') {
    return before.label !== after.label;
  }
  if (before.type === 'text' && after.type === 'text') {
    return before.text !== after.text;
  }
  if (
    (before.type === 'rect' || before.type === 'diamond' || before.type === 'ellipse') &&
    after.type === before.type
  ) {
    return (before.label ?? '') !== (after.label ?? '');
  }
  return false;
}

function getEditLabel(type: CanvasElement['type']): string {
  if (type === 'card') return 'Edit Fokera';
  if (type === 'container') return 'Rename Bubble';
  if (type === 'text') return 'Edit Text';
  return 'Edit Shape Label';
}

function finalizeNodeTextEdit(
  store: SceneStore,
  elementId: string,
  initialEl: CanvasElement | null,
  wasAutoEdit: boolean,
): void {
  if (!initialEl) return;
  const finalEl = store.getState().elements.get(elementId);
  if (!finalEl || finalEl.isDeleted) return;
  if (finalEl.type === 'text' && finalEl.text.trim().length === 0) {
    store.deleteElements([finalEl.id]);
    return;
  }
  if (!hasNodeTextOrBoundsChanged(initialEl, finalEl)) return;
  store.upsertElements([finalEl], {
    recordHistory: true,
    label: getEditLabel(finalEl.type),
    beforeMap: new Map([[elementId, initialEl]]),
    coalesceCreationId: wasAutoEdit ? elementId : undefined,
  });
}

function renderContainerHeader(element: ContainerElement, store: SceneStore, readOnly: boolean, strokeColor: string, editing: boolean, onDone: () => void, onSave: (title?: string) => void): React.ReactElement {
  const summary = getSubtreeSummary(store.getState().elements, element.id);
  const fontSize = element.style.fontSize || 18;
  const align = element.style.textAlign || 'left';
  const bStyle = element.style.strokeStyle || 'solid';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: element.collapsed ? '10px' : '6px', height: '100%', justifyContent: element.collapsed ? 'center' : 'flex-start' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', fontWeight: 700, fontSize: `${fontSize}px` }}>
        <span style={{ display: 'flex', alignItems: 'center', justifyContent: align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start', textAlign: align, gap: '7px', minWidth: 0, flex: 1 }}>
          <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={strokeColor} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
            {element.collapsed ? <path d="m12 2 10 5-10 5L2 7l10-5Zm10 10-10 5-10-5m20 5-10 5-10-5" /> : <rect x="3" y="4" width="18" height="16" rx="3" strokeDasharray={bStyle === 'solid' ? undefined : '4 3'} />}
          </svg>
          {editing && !readOnly ? (
            <input autoFocus aria-label="Edit bubble title" defaultValue={element.label} onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.currentTarget.blur(); } }} onChange={(e) => onSave(e.target.value)} onBlur={(e) => { onSave(e.target.value); onDone(); }} style={{ width: '100%', fontWeight: 700, fontSize: `${fontSize}px`, textAlign: align, background: 'transparent', border: 'none', borderBottom: `1.5px ${bStyle} ${strokeColor}`, outline: 'none', color: 'inherit', fontFamily: HAND_DRAWN_FONT_FAMILY, padding: 0 }} />
          ) : <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: element.collapsed ? 'nowrap' : 'normal' }}>{element.label}</span>}
        </span>
        {!readOnly && (
          <button
            type="button" aria-label={element.collapsed ? `Expand ${element.label}` : `Collapse ${element.label}`}
            onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); store.toggleContainerCollapse(element.id); }}
            style={{
              display: 'inline-flex', alignItems: 'center', flexShrink: 0, whiteSpace: 'nowrap', fontSize: '14px', fontWeight: 700, lineHeight: 1.2, padding: '4px 10px',
              borderRadius: '6px', border: `1.5px ${bStyle} ${strokeColor}`, background: element.collapsed ? 'rgba(97, 85, 245, 0.24)' : 'rgba(97, 85, 245, 0.14)', color: 'inherit', cursor: 'pointer', fontFamily: HAND_DRAWN_FONT_FAMILY,
            }}
          >
            {element.collapsed ? '+ Expand' : '− Collapse'}
          </button>
        )}
      </div>
      {(element.collapsed || summary.totalDescendantCount > 0) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', opacity: 0.92 }}>
          <span style={{ padding: '2px 9px', borderRadius: '999px', border: `1px ${bStyle} ${strokeColor}`, background: 'rgba(97, 85, 245, 0.14)', whiteSpace: 'nowrap' }}>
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
  const w = element?.width ?? 160;
  const usableW = element?.type === 'diamond' ? w * 0.58 - 16 : element?.type === 'ellipse' ? w * 0.74 - 16 : w - (element?.type === 'text' ? 12 : 28);
  const charsPerLine = Math.max(1, Math.floor(Math.max(28, usableW) / (fontSize * 0.56)));
  return Math.max(1, (text || '').split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / charsPerLine)), 0));
}

function syncTextareaAndExpandElement(el: HTMLTextAreaElement, store?: SceneStore, element?: CanvasElement): void {
  const current = (store && element ? store.getState().elements.get(element.id) : undefined) ?? element;
  const fontSize = current?.style.fontSize || 18;
  const totalLines = computeWrappedLineCount(el.value, current);
  el.rows = totalLines;
  const lineBlockH = Math.ceil(totalLines * fontSize * 1.38);
  el.style.flex = 'none';
  el.style.height = 'auto';
  const measuredH = Math.max(el.scrollHeight || 0, lineBlockH);
  el.style.height = `${measuredH}px`;
  if (!store || !current) return;
  const pad = current.type === 'card' ? 68 : current.type === 'text' ? 12 : 28;
  const reqH = current.type === 'diamond' ? Math.ceil(measuredH * 1.85 + 44) : current.type === 'ellipse' ? Math.ceil(measuredH * 1.45 + 36) : measuredH + pad;
  const reqW = current.type === 'diamond' && totalLines > 1 ? Math.ceil(measuredH * 1.35 + 88) : current.type === 'ellipse' && totalLines > 2 ? Math.ceil(measuredH * 1.15 + 72) : current.width;
  const nextH = Math.max(current.height, reqH), nextW = Math.max(current.width, reqW);
  if (current.type === 'rect' || current.type === 'ellipse' || current.type === 'diamond') {
    store.upsertElements([{ ...current, width: nextW, height: nextH, label: el.value }], { recordHistory: false });
  } else if (current.type === 'text') {
    store.upsertElements([{ ...current, height: nextH, text: el.value }], { recordHistory: false });
  } else if (nextH > current.height) {
    store.upsertElements([{ ...current, height: nextH }], { recordHistory: false });
  }
}

function handleMultilineKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>, store?: SceneStore, element?: CanvasElement): void {
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.blur();
    return;
  }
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

function renderCardContent(element: CardElement, store: SceneStore, editing: boolean, focusField: 'title' | 'body', onSelectField: (f: 'title' | 'body') => void, onDone: () => void, onSave: (title?: string, body?: string) => void): React.ReactElement {
  const baseFont = element.style.fontSize || 18;
  const align = element.style.textAlign || 'left';
  if (!editing) {
    return (
      <div style={{ textAlign: align, height: '100%', display: 'flex', flexDirection: 'column' }}>
        <div onDoubleClick={() => onSelectField('title')} style={{ fontWeight: 700, fontSize: `${Math.round(baseFont * 1.05)}px`, marginBottom: '4px', borderBottom: '1px dashed rgba(148, 163, 184, 0.35)', paddingBottom: '3px', ...WRAP_TEXT_STYLE }}>{element.title}</div>
        <div onDoubleClick={() => onSelectField('body')} style={{ flex: 1, fontSize: `${Math.max(12, baseFont - 2)}px`, opacity: 0.88, ...WRAP_TEXT_STYLE }}>{element.text || 'Double-click to write Fokera note...'}</div>
      </div>
    );
  }
  return (
    <div onPointerDown={(e) => e.stopPropagation()} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onDone(); }} style={{ display: 'flex', flexDirection: 'column', gap: '6px', height: '100%' }}>
      <textarea
        autoFocus={focusField !== 'body'} aria-label="Edit card title" defaultValue={element.title} rows={computeWrappedLineCount(element.title, element)} wrap="soft"
        onKeyDown={(e) => handleMultilineKeyDown(e, store, element)} onChange={(e) => { onSave(e.target.value, undefined); syncTextareaAndExpandElement(e.currentTarget, store, element); }} onBlur={(e) => onSave(e.target.value, undefined)}
        style={{ fontWeight: 700, fontSize: `${baseFont}px`, textAlign: align, background: 'transparent', border: 'none', borderBottom: '1px dashed rgba(148, 163, 184, 0.35)', paddingBottom: '3px', outline: 'none', color: 'inherit', fontFamily: HAND_DRAWN_FONT_FAMILY, resize: 'none', ...WRAP_TEXT_STYLE }}
      />
      <textarea
        autoFocus={focusField === 'body'} aria-label="Edit card body" defaultValue={element.text} rows={Math.max(3, computeWrappedLineCount(element.text, element))} wrap="soft"
        onKeyDown={(e) => handleMultilineKeyDown(e, store, element)} onChange={(e) => { onSave(undefined, e.target.value); syncTextareaAndExpandElement(e.currentTarget, store, element); }} onBlur={(e) => onSave(undefined, e.target.value)}
        style={{ flex: 1, fontSize: `${Math.max(12, baseFont - 2)}px`, textAlign: align, background: 'transparent', border: 'none', outline: 'none', color: 'inherit', fontFamily: HAND_DRAWN_FONT_FAMILY, resize: 'none', ...WRAP_TEXT_STYLE }}
      />
    </div>
  );
}

function HandDrawnNodeInner(props: HandDrawnNodeProps): React.ReactElement | null {
  const { element, store, isSelected, isLinkTarget, isTextTarget = false, autoEdit = false, onEditDone, onEditingChange, activeTargetSide, theme = 'dark', readOnly, onPointerDown, onStartResize } = props;
  const [editing, setEditing] = useState(false);
  const [cardField, setCardField] = useState<'title' | 'body'>('title');
  const isEditing = editing || autoEdit;
  const editInitialRef = useRef<CanvasElement | null>(null);
  const wasAutoEditRef = useRef(false);
  const prevEditingRef = useRef(false);
  const latestStoreRef = useRef(store);
  latestStoreRef.current = store;
  const onEditingChangeRef = useRef(onEditingChange);
  onEditingChangeRef.current = onEditingChange;

  useEffect(() => {
    onEditingChangeRef.current?.(element.id, isEditing);
    return () => {
      if (isEditing) {
        onEditingChangeRef.current?.(element.id, false);
      }
    };
  }, [element.id, isEditing]);

  // Capture the pre-edit snapshot synchronously when entering edit mode so
  // even immediate onChange calls inside the same commit cycle know the baseline.
  if (isEditing && !prevEditingRef.current) {
    editInitialRef.current = store.getState().elements.get(element.id) ?? element;
    wasAutoEditRef.current = autoEdit;
  }
  prevEditingRef.current = isEditing;

  const commitPendingEdit = useCallback((): void => {
    const initialEl = editInitialRef.current;
    const wasAuto = wasAutoEditRef.current;
    editInitialRef.current = null;
    wasAutoEditRef.current = false;
    prevEditingRef.current = false;
    if (initialEl) {
      finalizeNodeTextEdit(latestStoreRef.current, element.id, initialEl, wasAuto);
    }
  }, [element.id]);

  useEffect(() => {
    return () => {
      if (editInitialRef.current) {
        const initialEl = editInitialRef.current;
        const wasAuto = wasAutoEditRef.current;
        editInitialRef.current = null;
        wasAutoEditRef.current = false;
        finalizeNodeTextEdit(latestStoreRef.current, element.id, initialEl, wasAuto);
      }
    };
  }, [element.id]);

  const finishEditing = (): void => {
    commitPendingEdit();
    setEditing(false);
    setCardField('title');
    onEditDone?.();
  };
  const zIndex = props.zIndex ?? (element.type === 'container' ? (isSelected ? 2 : 1) : (isSelected ? 20 : 10));

  const sketch = useMemo(() => {
    const r = 1.4;
    if (element.type === 'diamond') return sketchDiamondPath(element.width, element.height, element.seed, r);
    if (element.type === 'ellipse') return sketchEllipsePath(element.width, element.height, element.seed, r);
    const roundness = (element.type === 'rect' || element.type === 'card' || element.type === 'container') && (element.style.roundness ?? 0) >= 14 ? element.style.roundness : 0;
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
  const saveText = (title?: string, body?: string): void => updateNodeTextLive(store, element, title, body);
  const canResize = isSelected && !readOnly && !isBoundText && !(element.type === 'container' && element.collapsed);
  const dashArray = getStrokeDasharray(element.style.strokeStyle, element.style.strokeWidth);
  const nodePadding =
    element.type === 'text' ? '4px 6px' : element.type === 'container' && element.collapsed ? '16px 20px' : '12px 14px';

  return (
    <div
      ref={props.nodeRef}
      data-element-id={element.id} data-element-type={element.type} data-text-hover={isTextTarget ? 'true' : undefined}
      onPointerDown={(e) => onPointerDown(e, element)}
      onDoubleClick={(e) => { if (!readOnly) { e.stopPropagation(); setEditing(true); } }}
      style={{
        position: 'absolute', left: 0, top: 0,
        transform: `translate3d(${element.x}px, ${element.y}px, 0)`,
        width: element.width, height: element.height, zIndex,
        padding: nodePadding, pointerEvents: 'auto', cursor: readOnly ? 'default' : (props.cursor ?? 'grab'),
        boxSizing: 'border-box', fontFamily: HAND_DRAWN_FONT_FAMILY, opacity: element.style.opacity ?? 1,
        outline: isSelected && !isBoundText && !isEditing ? '1.5px dashed rgba(97, 85, 245, 0.9)' : undefined, outlineOffset: '5px',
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
        {element.type === 'container' && renderContainerHeader(element, store, readOnly, strokeColor, isEditing, finishEditing, saveText)}
        {element.type === 'card' && renderCardContent(element, store, isEditing, cardField, setCardField, finishEditing, saveText)}
        {(element.type === 'rect' || element.type === 'ellipse' || element.type === 'diamond') && (
          <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: element.style.textAlign || 'center', fontSize: `${element.style.fontSize || 18}px`, fontWeight: 600 }}>
            {isEditing ? (
              <textarea
                autoFocus aria-label="Edit shape label" defaultValue={element.label ?? ''} rows={computeWrappedLineCount(element.label ?? '', element)} wrap="soft"
                ref={(el) => { if (el) syncTextareaAndExpandElement(el, undefined, element); }}
                onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => handleMultilineKeyDown(e, store, element)}
                onChange={(e) => syncTextareaAndExpandElement(e.currentTarget, store, element)} onBlur={(e) => { saveText(e.target.value); finishEditing(); }}
                style={{ width: element.type === 'diamond' ? '62%' : element.type === 'ellipse' ? '76%' : '100%', textAlign: element.style.textAlign || 'center', background: 'transparent', border: 'none', outline: 'none', color: 'inherit', fontFamily: HAND_DRAWN_FONT_FAMILY, fontSize: `${element.style.fontSize || 18}px`, lineHeight: 1.35, padding: 0, resize: 'none', ...WRAP_TEXT_STYLE }}
              />
            ) : <span style={{ width: element.type === 'diamond' ? '62%' : element.type === 'ellipse' ? '76%' : '100%', ...WRAP_TEXT_STYLE }}>{element.label}</span>}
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
            background: '#6155f5', boxShadow: '0 0 12px rgba(97, 85, 245, 0.9)', pointerEvents: 'none', zIndex: 10,
          }}
        />
      )}

      {canResize && (
        <Tooltip.Provider delayDuration={0}>
          {RESIZE_HANDLES.map((h) => (
            <CanvasTooltip key={h.handle} content={`Resize (${h.handle.toUpperCase()})`} isDark={theme === 'dark'}>
              <button
                type="button"
                data-testid={`resize-handle-${h.handle}-${element.id}`}
                aria-label={`Resize ${h.handle} of ${element.id}`}
                onPointerDown={(e) => onStartResize(e, element, h.handle)}
                style={{
                  position: 'absolute',
                  ...h.style,
                  width: 24,
                  height: 24,
                  padding: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: 'none',
                  background: 'transparent',
                  cursor: h.cursor,
                  zIndex: 11,
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: 11,
                    height: 11,
                    borderRadius: '3px',
                    border: `1.5px solid ${theme === 'dark' ? '#141418' : '#f6f6fa'}`,
                    background: '#6155f5',
                    pointerEvents: 'none',
                  }}
                />
              </button>
            </CanvasTooltip>
          ))}
        </Tooltip.Provider>
      )}
    </div>
  );
}

export const HandDrawnNode = React.memo(HandDrawnNodeInner);
