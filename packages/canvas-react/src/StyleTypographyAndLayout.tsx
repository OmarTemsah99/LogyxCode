import {
  buildDuplicatedElements, computeAlignElementsOps, computeDistributeElementsOps,
  computeLayerOrderOps, createCenteredTextForShape, HAND_DRAWN_FONT_FAMILY,
  isShapeSupportingBoundText, type AlignMode, type CanvasElement, type DistributeMode,
  type ElementStyle, type LayerOrderAction, type SceneStore, type TextAlign,
} from '@logyx/canvas-core';
import { Tooltip } from 'radix-ui';
import React, { useState } from 'react';

export interface CanvasTooltipProps {
  readonly content: string;
  readonly isDark: boolean;
  readonly side?: 'top' | 'bottom' | 'left' | 'right';
  readonly sideOffset?: number;
  readonly disabled?: boolean;
  readonly children: React.ReactElement;
}

export function CanvasTooltip({
  content, isDark, side = 'bottom', sideOffset = 6, disabled = false, children,
}: CanvasTooltipProps): React.ReactElement {
  const [open, setOpen] = useState(false);
  const childProps = children.props as {
    onMouseEnter?: React.MouseEventHandler;
    onMouseLeave?: React.MouseEventHandler;
    onFocus?: React.FocusEventHandler;
    onBlur?: React.FocusEventHandler;
    onPointerDown?: React.PointerEventHandler;
  };
  const wrappedChild = React.cloneElement(
    children as React.ReactElement<Record<string, unknown>>,
    {
      onMouseEnter: (e: React.MouseEvent) => {
        if (!disabled) setOpen(true);
        childProps.onMouseEnter?.(e);
      },
      onMouseLeave: (e: React.MouseEvent) => {
        setOpen(false);
        childProps.onMouseLeave?.(e);
      },
      onFocus: (e: React.FocusEvent) => {
        if (!disabled) setOpen(true);
        childProps.onFocus?.(e);
      },
      onBlur: (e: React.FocusEvent) => {
        setOpen(false);
        childProps.onBlur?.(e);
      },
      onPointerDown: (e: React.PointerEvent) => {
        setOpen(false);
        childProps.onPointerDown?.(e);
      },
    },
  );

  return (
    <Tooltip.Root open={open && !disabled}>
      <Tooltip.Trigger asChild>{wrappedChild}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side={side}
          sideOffset={sideOffset}
          collisionPadding={8}
          style={{
            padding: '4px 8px', borderRadius: '6px',
            border: isDark ? '1px solid rgba(97, 85, 245, 0.28)' : '1px solid rgba(15, 14, 19, 0.14)',
            background: isDark ? 'rgba(28, 27, 33, 0.96)' : 'rgba(246, 246, 250, 0.98)',
            color: isDark ? '#ececf2' : '#1a1a22', fontSize: 11, fontFamily: HAND_DRAWN_FONT_FAMILY,
            whiteSpace: 'nowrap', boxShadow: '0 4px 14px rgba(14, 14, 20, 0.35)', pointerEvents: 'none', zIndex: 9999,
          }}
        >
          {content}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export interface TooltipIconButtonProps {
  readonly label: string;
  readonly tooltip?: string;
  readonly active?: boolean;
  readonly disabled?: boolean;
  readonly destructive?: boolean;
  readonly isDark: boolean;
  readonly borderColor: string;
  readonly onClick: () => void;
  readonly children: React.ReactNode;
}

export function TooltipIconButton({
  label, tooltip, active = false, disabled = false, destructive = false,
  isDark, borderColor, onClick, children,
}: TooltipIconButtonProps): React.ReactElement {
  const [hovered, setHovered] = useState(false);
  const tipText = tooltip ?? label;
  const activeBg = isDark ? 'rgba(97, 85, 245, 0.28)' : 'rgba(97, 85, 245, 0.16)';
  const activeBorder = '#6155f5';
  const idleBg = isDark ? 'rgba(17, 17, 19, 0.65)' : 'rgba(242, 242, 242, 0.9)';
  const hoverBg = destructive ? 'rgba(239, 68, 68, 0.2)' : isDark ? 'rgba(97, 85, 245, 0.18)' : 'rgba(97, 85, 245, 0.08)';

  return (
    <Tooltip.Provider delayDuration={0}>
      <div
        style={{ flex: 1, display: 'flex' }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <Tooltip.Root open={hovered && !disabled}>
          <Tooltip.Trigger asChild>
            <button
              type="button"
              aria-label={label}
              aria-pressed={active}
              disabled={disabled}
              onMouseEnter={() => setHovered(true)}
              onMouseLeave={() => setHovered(false)}
              onClick={onClick}
              style={{
                flex: 1, width: '100%', minHeight: 32, display: 'flex', alignItems: 'center', justifyContent: 'center',
                padding: '5px 6px', borderRadius: '6px',
                border: active ? `1.5px solid ${activeBorder}` : `1px solid ${borderColor}`,
                background: active ? activeBg : hovered ? hoverBg : idleBg,
                color: destructive && hovered ? '#ef4444' : 'inherit',
                fontSize: 12, fontFamily: HAND_DRAWN_FONT_FAMILY,
                cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.4 : 1,
                transition: 'background 120ms ease, border-color 120ms ease',
              }}
            >
              {children}
            </button>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content
              side="top"
              sideOffset={6}
              collisionPadding={8}
              style={{
                padding: '4px 8px', borderRadius: '6px',
                border: isDark ? '1px solid rgba(97, 85, 245, 0.28)' : '1px solid rgba(15, 14, 19, 0.14)',
                background: isDark ? 'rgba(28, 27, 33, 0.96)' : 'rgba(246, 246, 250, 0.98)',
                color: isDark ? '#f2f2f2' : '#0f0e13', fontSize: 11, fontFamily: HAND_DRAWN_FONT_FAMILY,
                whiteSpace: 'nowrap', boxShadow: '0 4px 14px rgba(14, 14, 20, 0.35)', pointerEvents: 'none', zIndex: 9999,
              }}
            >
              {tipText}
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </div>
    </Tooltip.Provider>
  );
}

const FONT_SIZE_PRESETS: readonly { readonly label: string; readonly tip: string; readonly value: number }[] = [
  { label: 'S', tip: 'Small (14px)', value: 14 },
  { label: 'M', tip: 'Medium (18px)', value: 18 },
  { label: 'L', tip: 'Large (24px)', value: 24 },
  { label: 'XL', tip: 'Extra large (32px)', value: 32 },
];

const TEXT_ALIGN_OPTIONS: readonly { readonly value: TextAlign; readonly label: string }[] = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' },
  { value: 'justify', label: 'Justify' },
];

const LAYER_ACTIONS: readonly { readonly action: LayerOrderAction; readonly label: string; readonly path: string }[] = [
  { action: 'back', label: 'Send to Back', path: 'M12 5v12m0 0-4-4m4 4 4-4M5 20h14' },
  { action: 'backward', label: 'Send Backward', path: 'M12 5v14m0 0-4-4m4 4 4-4' },
  { action: 'forward', label: 'Bring Forward', path: 'M12 19V5m0 0-4 4m4-4 4 4' },
  { action: 'front', label: 'Bring to Front', path: 'M12 19V7m0 0-4 4m4-4 4 4M5 4h14' },
];

function renderAlignOrDistributeSvg(kind: AlignMode | DistributeMode): React.ReactElement {
  return (
    <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === 'left' && <><line x1="4" y1="4" x2="4" y2="20" /><rect x="8" y="6" width="12" height="4" rx="1" /><rect x="8" y="14" width="7" height="4" rx="1" /></>}
      {kind === 'center-x' && <><line x1="12" y1="3" x2="12" y2="21" /><rect x="5" y="6" width="14" height="4" rx="1" /><rect x="8" y="14" width="8" height="4" rx="1" /></>}
      {kind === 'right' && <><line x1="20" y1="4" x2="20" y2="20" /><rect x="4" y="6" width="12" height="4" rx="1" /><rect x="9" y="14" width="7" height="4" rx="1" /></>}
      {kind === 'horizontal' && <><line x1="4" y1="4" x2="4" y2="20" /><line x1="20" y1="4" x2="20" y2="20" /><rect x="9" y="7" width="6" height="10" rx="1.5" /></>}
      {kind === 'top' && <><line x1="4" y1="4" x2="20" y2="4" /><rect x="6" y="8" width="4" height="12" rx="1" /><rect x="14" y="8" width="4" height="7" rx="1" /></>}
      {kind === 'center-y' && <><line x1="3" y1="12" x2="21" y2="12" /><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="8" width="4" height="8" rx="1" /></>}
      {kind === 'bottom' && <><line x1="4" y1="20" x2="20" y2="20" /><rect x="6" y="4" width="4" height="12" rx="1" /><rect x="14" y="9" width="4" height="7" rx="1" /></>}
      {kind === 'vertical' && <><line x1="4" y1="4" x2="20" y2="4" /><line x1="4" y1="20" x2="20" y2="20" /><rect x="7" y="9" width="10" height="6" rx="1.5" /></>}
    </svg>
  );
}

export interface StyleTypographyAndLayoutProps {
  readonly store: SceneStore;
  readonly selectedElements: readonly CanvasElement[];
  readonly currentFontSize: number;
  readonly currentTextAlign: TextAlign;
  readonly currentOpacity: number;
  readonly isDark: boolean;
  readonly borderColor: string;
  readonly onApplyStylePatch: (patch: Partial<ElementStyle>, label: string) => void;
}

export function StyleTypographyAndLayout({
  store, selectedElements, currentFontSize, currentTextAlign, currentOpacity, isDark, borderColor, onApplyStylePatch,
}: StyleTypographyAndLayoutProps): React.ReactElement {
  const selectedIds = selectedElements.map((el) => el.id);
  const primary = selectedElements[0] ?? null;

  const handleAlign = (mode: AlignMode): void => {
    const ops = computeAlignElementsOps(store.getState().elements, selectedIds, mode);
    if (ops.length > 0) store.upsertElements(ops.map((o) => o.after), { label: `Align ${mode}` });
  };
  const handleDistribute = (mode: DistributeMode): void => {
    const ops = computeDistributeElementsOps(store.getState().elements, selectedIds, mode);
    if (ops.length > 0) store.upsertElements(ops.map((o) => o.after), { label: `Distribute ${mode}` });
  };
  const handleLayer = (action: LayerOrderAction): void => {
    const ops = computeLayerOrderOps(store.getState().elements, selectedIds, action);
    if (ops.length > 0) store.upsertElements(ops.map((o) => o.after), { label: `Layer ${action}` });
  };

  return (
    <>
      <div>
        <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>Text Size</div>
        <div style={{ display: 'flex', gap: 5 }}>
          {FONT_SIZE_PRESETS.map((p) => (
            <TooltipIconButton key={p.label} label={`Text size ${p.label}`} tooltip={p.tip} active={currentFontSize === p.value} isDark={isDark} borderColor={borderColor} onClick={() => onApplyStylePatch({ fontSize: p.value }, `Set text size ${p.label}`)}>
              {p.label}
            </TooltipIconButton>
          ))}
        </div>
      </div>

      <div>
        <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>Text Align</div>
        <div style={{ display: 'flex', gap: 5 }}>
          {TEXT_ALIGN_OPTIONS.map((opt) => {
            const x1 = opt.value === 'right' ? 9 : opt.value === 'center' ? 6 : 4;
            const x2 = opt.value === 'left' ? 15 : opt.value === 'right' ? 20 : 18;
            return (
              <TooltipIconButton key={opt.value} label={`Text align ${opt.label}`} tooltip={`Text align: ${opt.label}`} active={currentTextAlign === opt.value} isDark={isDark} borderColor={borderColor} onClick={() => onApplyStylePatch({ textAlign: opt.value }, `Set text align ${opt.label}`)}>
                <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
                  <line x1="4" y1="6" x2="20" y2="6" /><line x1={x1} y1="12" x2={x2} y2="12" /><line x1="4" y1="18" x2="20" y2="18" />
                </svg>
              </TooltipIconButton>
            );
          })}
        </div>
      </div>

      <div>
        <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.85, marginBottom: 2 }}>Opacity</div>
        <input
          type="range"
          aria-label="Element opacity"
          min={10}
          max={100}
          step={10}
          value={Math.round(currentOpacity * 100)}
          onChange={(e) => onApplyStylePatch({ opacity: Number(e.target.value) / 100 }, 'Set opacity')}
          style={{ width: '100%', accentColor: '#6155f5', cursor: 'pointer' }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, opacity: 0.75, marginTop: -2 }}>
          <span>10%</span>
          <span>{Math.round(currentOpacity * 100)}%</span>
        </div>
      </div>

      {selectedElements.length > 0 && (
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>Layers</div>
          <div style={{ display: 'flex', gap: 5 }}>
            {LAYER_ACTIONS.map((item) => (
              <TooltipIconButton key={item.action} label={item.label} isDark={isDark} borderColor={borderColor} onClick={() => handleLayer(item.action)}>
                <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={item.path} />
                </svg>
              </TooltipIconButton>
            ))}
          </div>
        </div>
      )}

      {selectedElements.length >= 2 && (
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>Align</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
            <TooltipIconButton label="Align Left" isDark={isDark} borderColor={borderColor} onClick={() => handleAlign('left')}>{renderAlignOrDistributeSvg('left')}</TooltipIconButton>
            <TooltipIconButton label="Align Center Horizontally" isDark={isDark} borderColor={borderColor} onClick={() => handleAlign('center-x')}>{renderAlignOrDistributeSvg('center-x')}</TooltipIconButton>
            <TooltipIconButton label="Align Right" isDark={isDark} borderColor={borderColor} onClick={() => handleAlign('right')}>{renderAlignOrDistributeSvg('right')}</TooltipIconButton>
            <TooltipIconButton label="Distribute Horizontally" disabled={selectedElements.length < 3} isDark={isDark} borderColor={borderColor} onClick={() => handleDistribute('horizontal')}>{renderAlignOrDistributeSvg('horizontal')}</TooltipIconButton>
            <TooltipIconButton label="Align Top" isDark={isDark} borderColor={borderColor} onClick={() => handleAlign('top')}>{renderAlignOrDistributeSvg('top')}</TooltipIconButton>
            <TooltipIconButton label="Align Center Vertically" isDark={isDark} borderColor={borderColor} onClick={() => handleAlign('center-y')}>{renderAlignOrDistributeSvg('center-y')}</TooltipIconButton>
            <TooltipIconButton label="Align Bottom" isDark={isDark} borderColor={borderColor} onClick={() => handleAlign('bottom')}>{renderAlignOrDistributeSvg('bottom')}</TooltipIconButton>
            <TooltipIconButton label="Distribute Vertically" disabled={selectedElements.length < 3} isDark={isDark} borderColor={borderColor} onClick={() => handleDistribute('vertical')}>{renderAlignOrDistributeSvg('vertical')}</TooltipIconButton>
          </div>
        </div>
      )}

      {selectedElements.length > 0 && (
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>Actions</div>
          <div style={{ display: 'flex', gap: 5 }}>
            <TooltipIconButton
              label="Duplicate selection"
              tooltip="Duplicate (Ctrl+D)"
              isDark={isDark}
              borderColor={borderColor}
              onClick={() => {
                const clones = buildDuplicatedElements(store.getState().elements, selectedIds);
                if (clones.length > 0) {
                  store.upsertElements(clones, { label: 'Duplicate elements' });
                  store.setSelection(clones.map((c) => c.id));
                }
              }}
            >
              <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            </TooltipIconButton>
            <TooltipIconButton label="Delete selection" tooltip="Delete (Del)" destructive isDark={isDark} borderColor={borderColor} onClick={() => store.deleteElements(selectedIds)}>
              <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6h14Z" />
              </svg>
            </TooltipIconButton>
            {primary && isShapeSupportingBoundText(primary) && (
              <TooltipIconButton
                label="Center text in shape"
                tooltip="Add centered text inside shape"
                isDark={isDark}
                borderColor={borderColor}
                onClick={() => {
                  const created = createCenteredTextForShape(primary, 'Centered text');
                  store.upsertElements([created], { label: 'Add centered text' });
                  store.setSelection([created.id]);
                }}
              >
                <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="2" strokeDasharray="3 3" /><path d="M8 9h8M12 9v7" />
                </svg>
              </TooltipIconButton>
            )}
          </div>
        </div>
      )}
    </>
  );
}

