import {
  buildDuplicatedElements, buildPastedElements, bumpElementVersion, collectClipboardElements,
  computeAlignElementsOps, computeDistributeElementsOps, computeLayerOrderOps, createCardElement,
  createCenteredTextForShape, createContainerElement, createTextElement, HAND_DRAWN_FONT_FAMILY,
  isShapeSupportingBoundText, zoomStoreToFit, type AlignMode, type CanvasElement, type CanvasTheme,
  type DistributeMode, type LayerOrderAction, type Point, type SceneStore, type Size,
} from '@logyx/canvas-core';
import { Popover } from 'radix-ui';
import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface CanvasMenuActionItem {
  readonly id: string;
  readonly label: string;
  readonly shortcut?: string;
  readonly destructive?: boolean;
  readonly disabled?: boolean;
  readonly onSelect: () => void;
}

export interface CanvasClipboardApi {
  readonly clipboard: readonly CanvasElement[];
  readonly spacePressed: boolean;
  readonly copySelection: () => void;
  readonly pasteClipboard: (targetWorldPoint?: Point) => void;
  readonly duplicateSelection: () => void;
}

const ARROW_DELTAS: Readonly<Record<string, Point>> = {
  ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
};

function resolveCurrentViewport(getViewport?: () => Size): Size {
  if (getViewport) return getViewport();
  if (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerHeight > 0) {
    return { width: window.innerWidth, height: window.innerHeight };
  }
  return { width: 1280, height: 800 };
}

export function buildCanvasAriaAnnouncement(
  activeTool: string,
  selectedElements: readonly CanvasElement[],
  visibleCount: number,
): string {
  if (selectedElements.length === 0) {
    return `Tool ${activeTool}. ${visibleCount} visible items.`;
  }
  if (selectedElements.length === 1) {
    const el = selectedElements[0]!;
    const name =
      el.type === 'card'
        ? el.title
        : el.type === 'container'
          ? `${el.label} (${el.collapsed ? 'collapsed' : 'expanded'})`
          : el.type === 'text'
            ? el.text
            : el.type;
    return `Selected ${el.type}: ${name}`;
  }
  return `Selected ${selectedElements.length} items.`;
}

export function useCanvasClipboardShortcuts(
  store: SceneStore,
  readOnly: boolean,
  onEscape?: () => void,
  getViewport?: () => Size,
  onStartEdit?: (elementId: string) => void,
): CanvasClipboardApi {
  const [clipboard, setClipboard] = useState<readonly CanvasElement[]>([]);
  const [spacePressed, setSpacePressed] = useState(false);
  const clipboardRef = useRef<readonly CanvasElement[]>([]);
  const pasteStepRef = useRef<number>(0);

  const copySelection = useCallback((): void => {
    const { elements, selectedIds } = store.getState();
    const copied = collectClipboardElements(elements, Array.from(selectedIds));
    if (copied.length > 0) { clipboardRef.current = copied; pasteStepRef.current = 0; setClipboard(copied); }
  }, [store]);

  const pasteClipboard = useCallback((targetWorldPoint?: Point): void => {
    const currentClipboard = clipboardRef.current;
    if (currentClipboard.length === 0) return;
    pasteStepRef.current += 1;
    const step = pasteStepRef.current;
    const clones = buildPastedElements(
      store.getState().elements, currentClipboard,
      targetWorldPoint ? { targetWorldPoint } : { offset: { x: 24 * step, y: 24 * step } },
    );
    if (clones.length > 0) { store.upsertElements(clones, { label: 'Paste elements' }); store.setSelection(clones.map((c) => c.id)); }
  }, [store]);

  const duplicateSelection = useCallback((): void => {
    const { elements, selectedIds } = store.getState();
    const clones = buildDuplicatedElements(elements, Array.from(selectedIds));
    if (clones.length > 0) { store.upsertElements(clones, { label: 'Duplicate elements' }); store.setSelection(clones.map((c) => c.id)); }
  }, [store]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.key === 'Escape') { store.setSelection([]); onEscape?.(); return; }
      if (e.code === 'Space' && !e.repeat) { setSpacePressed(true); return; }
      if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const { visibleElements, selectedIds } = store.getState();
        if (visibleElements.length > 0) {
          e.preventDefault();
          const currentId = Array.from(selectedIds)[0];
          const idx = visibleElements.findIndex((el) => el.id === currentId);
          const nextIdx = e.shiftKey
            ? (idx <= 0 ? visibleElements.length - 1 : idx - 1)
            : (idx < 0 || idx >= visibleElements.length - 1 ? 0 : idx + 1);
          const nextEl = visibleElements[nextIdx];
          if (nextEl) store.setSelection([nextEl.id]);
        }
        return;
      }
      if (!readOnly && e.key === 'Enter' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        const { selectedIds } = store.getState();
        if (selectedIds.size === 1) {
          const onlyId = Array.from(selectedIds)[0]!;
          e.preventDefault();
          onStartEdit?.(onlyId);
          return;
        }
      }
      if (e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && (e.code === 'Digit1' || e.key === '!')) {
        e.preventDefault();
        zoomStoreToFit(store, resolveCurrentViewport(getViewport), 'all');
        return;
      }
      if (e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && (e.code === 'Digit2' || e.key === '@')) {
        e.preventDefault();
        zoomStoreToFit(store, resolveCurrentViewport(getViewport), 'selection');
        return;
      }
      const arrowDir = ARROW_DELTAS[e.key];
      if (!readOnly && arrowDir && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const { elements, selectedIds } = store.getState();
        const movableIds = Array.from(new Set(
          Array.from(selectedIds)
            .map((id) => { const item = elements.get(id); return item?.type === 'text' && item.parentId ? item.parentId : id; })
            .filter((id) => !elements.get(id)?.locked),
        ));
        if (movableIds.length > 0) {
          e.preventDefault();
          const step = e.shiftKey ? 10 : 1;
          store.moveElements(movableIds, { x: arrowDir.x * step, y: arrowDir.y * step }, { adoptContainers: true });
        }
        return;
      }
      if (readOnly || !(e.metaKey || e.ctrlKey) || e.altKey) return;
      const lower = e.key.toLowerCase();
      if (lower === 'c') { e.preventDefault(); copySelection(); }
      else if (lower === 'v') { e.preventDefault(); pasteClipboard(); }
      else if (lower === 'd') { e.preventDefault(); duplicateSelection(); }
      else if (lower === 'a') { e.preventDefault(); store.setSelection(store.getState().visibleElements.map((el) => el.id)); }
    };
    const handleKeyUp = (e: KeyboardEvent): void => { if (e.code === 'Space') setSpacePressed(false); };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => { window.removeEventListener('keydown', handleKeyDown); window.removeEventListener('keyup', handleKeyUp); };
  }, [readOnly, store, copySelection, pasteClipboard, duplicateSelection, onEscape, getViewport, onStartEdit]);

  return { clipboard, spacePressed, copySelection, pasteClipboard, duplicateSelection };
}

export interface CanvasContextMenuProps {
  readonly x: number;
  readonly y: number;
  readonly worldPoint: Point;
  readonly targetElement: CanvasElement | null;
  readonly selectedElements: readonly CanvasElement[];
  readonly store: SceneStore;
  readonly theme: CanvasTheme;
  readonly snapToGrid: boolean;
  readonly onToggleSnapToGrid: () => void;
  readonly hasClipboard?: boolean;
  readonly onCopy?: () => void;
  readonly onPaste?: (targetWorldPoint?: Point) => void;
  readonly getViewport?: () => Size;
  readonly extraActions?: readonly CanvasMenuActionItem[];
  readonly onClose: () => void;
}

export function CanvasContextMenu({
  x, y, worldPoint, targetElement, selectedElements, store, theme,
  snapToGrid, onToggleSnapToGrid, hasClipboard = false, onCopy, onPaste, getViewport, extraActions, onClose,
}: CanvasContextMenuProps): React.ReactElement {
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const isDark = theme === 'dark';
  const borderColor = isDark ? 'rgba(97, 85, 245, 0.24)' : 'rgba(15, 14, 19, 0.12)';
  const hoverBg = isDark ? 'rgba(97, 85, 245, 0.16)' : 'rgba(97, 85, 245, 0.08)';
  const destructiveHoverBg = isDark ? 'rgba(239, 68, 68, 0.2)' : 'rgba(239, 68, 68, 0.12)';
  const selectedIds = selectedElements.map((el) => el.id);
  const primary = targetElement ?? selectedElements[0] ?? null;
  const runAndClose = (fn: () => void): void => { fn(); onClose(); };

  useEffect(() => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      previousFocusRef.current = document.activeElement;
    }
  }, []);

  const getMenuItems = (): HTMLButtonElement[] =>
    Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? []);

  const focusItemAt = (items: HTMLButtonElement[], index: number): void => {
    const target = items[index];
    if (!target) return;
    setFocusedIndex(index);
    target.focus();
  };

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    const items = getMenuItems();
    if (items.length === 0) return;
    const currentIdx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusItemAt(items, currentIdx < 0 ? 0 : (currentIdx + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusItemAt(items, currentIdx < 0 ? items.length - 1 : (currentIdx - 1 + items.length) % items.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      focusItemAt(items, 0);
    } else if (e.key === 'End') {
      e.preventDefault();
      focusItemAt(items, items.length - 1);
    }
  };

  let enabledIndex = 0;
  const renderMenuButton = (label: string, onClick: () => void, shortcut?: string, destructive = false, disabled = false): React.ReactElement => {
    const isHovered = hoveredItem === label && !disabled;
    const itemIdx = disabled ? -1 : enabledIndex++;
    return (
      <button
        key={label} type="button" role="menuitem" disabled={disabled}
        tabIndex={disabled ? -1 : itemIdx === focusedIndex ? 0 : -1}
        onFocus={() => { if (!disabled) setFocusedIndex(itemIdx); }}
        onMouseEnter={() => { setHoveredItem(label); if (!disabled) setFocusedIndex(itemIdx); }}
        onMouseLeave={() => setHoveredItem((prev) => (prev === label ? null : prev))}
        onClick={onClick}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '6px 10px', borderRadius: '4px', border: 'none',
          background: isHovered ? (destructive ? destructiveHoverBg : hoverBg) : 'transparent',
          color: destructive ? '#ef4444' : 'inherit', opacity: disabled ? 0.45 : 1, fontSize: 13, fontFamily: HAND_DRAWN_FONT_FAMILY, textAlign: 'left',
          cursor: disabled ? 'not-allowed' : 'pointer', transition: 'background 120ms ease',
        }}
      >
        <span>{label}</span>
        {shortcut && <span style={{ fontSize: 10, fontFamily: 'monospace', opacity: 0.6 }}>{shortcut}</span>}
      </button>
    );
  };

  const handleAddCenteredText = (): void => {
    if (!primary || !isShapeSupportingBoundText(primary)) return;
    const created = createCenteredTextForShape(primary, 'Centered text');
    store.upsertElements([created], { label: 'Add centered text' });
    store.setSelection([created.id]);
  };
  const handleDuplicate = (): void => {
    const clones = buildDuplicatedElements(store.getState().elements, selectedIds);
    if (clones.length > 0) { store.upsertElements(clones, { label: 'Duplicate elements' }); store.setSelection(clones.map((c) => c.id)); }
  };
  const handleLayer = (action: LayerOrderAction): void => {
    const ops = computeLayerOrderOps(store.getState().elements, selectedIds, action);
    if (ops.length > 0) store.upsertElements(ops.map((o) => o.after), { label: `Layer ${action}` });
  };
  const handleAlign = (mode: AlignMode): void => {
    const ops = computeAlignElementsOps(store.getState().elements, selectedIds, mode);
    if (ops.length > 0) store.upsertElements(ops.map((o) => o.after), { label: `Align ${mode}` });
  };
  const handleDistribute = (mode: DistributeMode): void => {
    const ops = computeDistributeElementsOps(store.getState().elements, selectedIds, mode);
    if (ops.length > 0) store.upsertElements(ops.map((o) => o.after), { label: `Distribute ${mode}` });
  };
  const handleToggleLock = (): void => {
    if (selectedElements.length === 0) return;
    const nextLocked = !selectedElements.every((el) => el.locked);
    store.upsertElements(selectedElements.map((el) => bumpElementVersion(el, { locked: nextLocked })), { label: nextLocked ? 'Lock elements' : 'Unlock elements' });
  };

  return (
    <Popover.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Popover.Anchor style={{ position: 'absolute', left: x, top: y, width: 1, height: 1, pointerEvents: 'none' }} />
      <Popover.Portal>
        <Popover.Content
          ref={menuRef}
          role="menu" aria-label="Thoughts Board Context Menu" side="bottom" align="start" sideOffset={4} avoidCollisions collisionPadding={12}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            focusItemAt(getMenuItems(), 0);
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            const prev = previousFocusRef.current;
            if (prev && prev.isConnected) prev.focus();
          }}
          onKeyDown={handleMenuKeyDown}
          onPointerDown={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}
          style={{
            zIndex: 9990, minWidth: 210, maxHeight: 'var(--radix-popover-content-available-height, calc(100vh - 24px))', overflowY: 'auto',
            padding: '6px', borderRadius: '10px', border: `1px solid ${borderColor}`,
            background: isDark ? 'rgba(28, 27, 33, 0.96)' : 'rgba(246, 246, 250, 0.98)', color: isDark ? '#f2f2f2' : '#0f0e13',
            boxShadow: isDark ? '0 10px 28px rgba(14, 14, 20, 0.42)' : '0 10px 28px rgba(14, 14, 20, 0.14)',
            backdropFilter: 'blur(12px)', display: 'flex', flexDirection: 'column', gap: 2, outline: 'none',
          }}
        >
          {selectedElements.length > 0 ? (
            <>
              {primary && isShapeSupportingBoundText(primary) && renderMenuButton('Add Centered Text', () => runAndClose(handleAddCenteredText))}
              {onCopy && renderMenuButton('Copy', () => runAndClose(onCopy), 'Ctrl+C')}
              {hasClipboard && onPaste && renderMenuButton('Paste', () => runAndClose(() => onPaste()), 'Ctrl+V')}
              {renderMenuButton('Duplicate', () => runAndClose(handleDuplicate), 'Ctrl+D')}
              {renderMenuButton('Zoom to Selection', () => runAndClose(() => zoomStoreToFit(store, resolveCurrentViewport(getViewport), 'selection')), 'Shift+2')}
              {renderMenuButton('Bring to Front', () => runAndClose(() => handleLayer('front')))}
              {renderMenuButton('Send to Back', () => runAndClose(() => handleLayer('back')))}
              {selectedElements.length >= 2 && (
                <>
                  <div style={{ height: 1, background: borderColor, margin: '3px 0' }} />
                  {renderMenuButton('Align Left', () => runAndClose(() => handleAlign('left')))}
                  {renderMenuButton('Align Center Horizontally', () => runAndClose(() => handleAlign('center-x')))}
                  {renderMenuButton('Align Right', () => runAndClose(() => handleAlign('right')))}
                  {renderMenuButton('Align Top', () => runAndClose(() => handleAlign('top')))}
                  {renderMenuButton('Align Center Vertically', () => runAndClose(() => handleAlign('center-y')))}
                  {renderMenuButton('Align Bottom', () => runAndClose(() => handleAlign('bottom')))}
                </>
              )}
              {selectedElements.length >= 3 && (
                <>
                  {renderMenuButton('Distribute Horizontally', () => runAndClose(() => handleDistribute('horizontal')))}
                  {renderMenuButton('Distribute Vertically', () => runAndClose(() => handleDistribute('vertical')))}
                </>
              )}
              {extraActions && extraActions.length > 0 && (
                <>
                  <div style={{ height: 1, background: borderColor, margin: '3px 0' }} />
                  {extraActions.map((act) => renderMenuButton(act.label, () => runAndClose(act.onSelect), act.shortcut, act.destructive, act.disabled))}
                </>
              )}
              <div style={{ height: 1, background: borderColor, margin: '3px 0' }} />
              {renderMenuButton(selectedElements.every((el) => el.locked) ? 'Unlock' : 'Lock', () => runAndClose(handleToggleLock))}
              {renderMenuButton('Delete', () => runAndClose(() => store.deleteElements(selectedIds)), 'Del', true)}
            </>
          ) : (
            <>
              {hasClipboard && onPaste && renderMenuButton('Paste', () => runAndClose(() => onPaste(worldPoint)), 'Ctrl+V')}
              {renderMenuButton('New Fokera Card Here', () => runAndClose(() => {
                const card = createCardElement({ x: Math.round(worldPoint.x), y: Math.round(worldPoint.y), title: 'Fokera Idea', text: 'Double-click to edit...' });
                store.upsertElements([card], { label: 'Create Fokera card' }); store.setSelection([card.id]);
              }))}
              {renderMenuButton('New Thought Bubble Here', () => runAndClose(() => {
                const bubble = createContainerElement({ x: Math.round(worldPoint.x), y: Math.round(worldPoint.y), label: 'Thought Bubble' });
                store.upsertElements([bubble], { label: 'Create Thought Bubble' }); store.setSelection([bubble.id]);
              }))}
              {renderMenuButton('Add Text Here', () => runAndClose(() => {
                const txt = createTextElement({ x: Math.round(worldPoint.x), y: Math.round(worldPoint.y), text: 'Hand-drawn note' });
                store.upsertElements([txt], { label: 'Create text' }); store.setSelection([txt.id]);
              }))}
              <div style={{ height: 1, background: borderColor, margin: '3px 0' }} />
              {renderMenuButton('Select All', () => runAndClose(() => store.setSelection(store.getState().visibleElements.map((el) => el.id))), 'Ctrl+A')}
              {renderMenuButton('Zoom to Fit All', () => runAndClose(() => zoomStoreToFit(store, resolveCurrentViewport(getViewport), 'all')), 'Shift+1')}
              {renderMenuButton('Reset Zoom (100%)', () => runAndClose(() => store.setCamera({ scrollX: 0, scrollY: 0, zoom: 1 })))}
              {renderMenuButton(snapToGrid ? 'Disable Snap to Grid' : 'Enable Snap to Grid', () => runAndClose(onToggleSnapToGrid))}
              {extraActions && extraActions.length > 0 && (
                <>
                  <div style={{ height: 1, background: borderColor, margin: '3px 0' }} />
                  {extraActions.map((act) => renderMenuButton(act.label, () => runAndClose(act.onSelect), act.shortcut, act.destructive, act.disabled))}
                </>
              )}
            </>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
