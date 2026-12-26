import {
  bumpElementVersion,
  DARK_THEME_STROKE,
  HAND_DRAWN_FONT_FAMILY,
  LIGHT_THEME_STROKE,
  resolveThemeStrokeColor,
  type CanvasElement,
  type CanvasTheme,
  type ElementStyle,
  type SceneStore,
  type StrokeStyle,
  type ToolType,
} from '@logyx/canvas-core';
import { Tooltip } from 'radix-ui';
import React from 'react';
import { StyleLinearControls } from './StyleLinearControls.js';
import { CanvasTooltip, StyleTypographyAndLayout, TooltipIconButton } from './StyleTypographyAndLayout.js';

export interface ColorOption {
  readonly label: string;
  readonly stroke: string;
  readonly fill: string;
}

export const CANVAS_PALETTE: readonly ColorOption[] = [
  { label: 'Chalk', stroke: '#f8fafc', fill: '#f8fafc' },
  { label: 'Ink', stroke: '#1e293b', fill: '#1e293b' },
  { label: 'Emerald', stroke: '#10b981', fill: '#10b981' },
  { label: 'Crimson', stroke: '#ef4444', fill: '#ef4444' },
  { label: 'Amber', stroke: '#f59e0b', fill: '#f59e0b' },
  { label: 'Cyan', stroke: '#06b6d4', fill: '#06b6d4' },
  { label: 'Indigo', stroke: '#6155f5', fill: '#6155f5' },
];

export interface StyleIslandProps {
  readonly store: SceneStore;
  readonly selectedElements: readonly CanvasElement[];
  readonly activeStyle: Partial<ElementStyle>;
  readonly onChangeActiveStyle: (patch: Partial<ElementStyle>) => void;
  readonly activeTool?: ToolType;
  readonly theme?: CanvasTheme;
  readonly embedded?: boolean;
}

function normalizeHexForPicker(color: string, fallback: string): string {
  const trimmed = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-fA-F]{8}$/.test(trimmed)) return trimmed.slice(0, 7);
  return fallback;
}

const STROKE_WIDTH_OPTIONS = [
  { label: 'Thin', tip: 'Thin', value: 1.5, strokeW: 1.6 },
  { label: 'Medium', tip: 'Medium', value: 2.5, strokeW: 2.8 },
  { label: 'Bold', tip: 'Bold', value: 4, strokeW: 4.2 },
] as const;

const STROKE_STYLES: readonly { readonly value: StrokeStyle; readonly label: string; readonly dash?: string }[] = [
  { value: 'solid', label: 'Solid' },
  { value: 'dashed', label: 'Dashed', dash: '4 4' },
  { value: 'dotted', label: 'Dotted', dash: '1.5 3.5' },
];

const EDGE_OPTIONS = [
  { label: 'Sharp', value: 0, rounded: false },
  { label: 'Round', value: 16, rounded: true },
] as const;

function renderStrokeAndShapeControls(
  currentWidth: number, currentStrokeStyle: StrokeStyle, currentRoundness: number,
  showStroke: boolean, showEdges: boolean, isDark: boolean, borderColor: string,
  onApplyPatch: (patch: Partial<ElementStyle>, label: string) => void,
): React.ReactElement {
  return (
    <>
      {showStroke && (
        <>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>Stroke width</div>
            <div style={{ display: 'flex', gap: 5 }}>
              {STROKE_WIDTH_OPTIONS.map((w) => (
                <TooltipIconButton key={w.label} label={`Stroke width ${w.label}`} tooltip={w.tip} active={currentWidth === w.value} isDark={isDark} borderColor={borderColor} onClick={() => onApplyPatch({ strokeWidth: w.value }, `Set stroke width ${w.label}`)}>
                  <svg width={20} height={10} viewBox="0 0 20 10" aria-hidden="true"><line x1="3" y1="5" x2="17" y2="5" stroke="currentColor" strokeWidth={w.strokeW} strokeLinecap="round" /></svg>
                </TooltipIconButton>
              ))}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>Stroke style</div>
            <div style={{ display: 'flex', gap: 5 }}>
              {STROKE_STYLES.map((st) => (
                <TooltipIconButton key={st.value} label={`Stroke style ${st.label}`} tooltip={st.label} active={currentStrokeStyle === st.value} isDark={isDark} borderColor={borderColor} onClick={() => onApplyPatch({ strokeStyle: st.value }, `Set stroke style ${st.label}`)}>
                  <svg width={22} height={10} viewBox="0 0 22 10" aria-hidden="true"><line x1="2" y1="5" x2="20" y2="5" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeDasharray={st.dash} /></svg>
                </TooltipIconButton>
              ))}
            </div>
          </div>
        </>
      )}
      {showEdges && (
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>Edges</div>
          <div style={{ display: 'flex', gap: 5, width: '66%' }}>
            {EDGE_OPTIONS.map((ed) => {
              const active = ed.rounded ? currentRoundness >= 14 : currentRoundness < 14;
              return (
                <TooltipIconButton key={ed.label} label={`Edges ${ed.label}`} tooltip={ed.label} active={active} isDark={isDark} borderColor={borderColor} onClick={() => onApplyPatch({ roundness: ed.value }, `Set edges ${ed.label}`)}>
                  <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {ed.rounded ? <path d="M5 19V10a5 5 0 0 1 5-5h9" strokeDasharray="3 3" /> : <path d="M5 19V5h14" strokeDasharray="3 3" />}
                  </svg>
                </TooltipIconButton>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}

export function StyleIsland({
  store, selectedElements, activeStyle, onChangeActiveStyle, activeTool, theme = 'dark', embedded = false,
}: StyleIslandProps): React.ReactElement {
  const isDark = theme === 'dark';
  const defaultThemeStroke = isDark ? DARK_THEME_STROKE : LIGHT_THEME_STROKE;
  const firstSelected = selectedElements[0];
  const rawStroke = firstSelected?.style.stroke ?? activeStyle.stroke ?? defaultThemeStroke;
  const currentStroke = resolveThemeStrokeColor(rawStroke, theme);
  const currentFill = firstSelected?.style.fill ?? activeStyle.fill ?? 'transparent';
  const currentWidth = firstSelected?.style.strokeWidth ?? activeStyle.strokeWidth ?? 2;
  const currentStrokeStyle = firstSelected?.style.strokeStyle ?? activeStyle.strokeStyle ?? 'solid';
  const currentRoundness = firstSelected?.style.roundness ?? activeStyle.roundness ?? 0;
  const showFill = selectedElements.length === 0 || selectedElements.some((el) => el.type === 'rect' || el.type === 'diamond' || el.type === 'ellipse' || el.type === 'card' || el.type === 'container');
  const showStroke = selectedElements.length === 0 || selectedElements.some((el) => el.type !== 'text');
  const showEdges = selectedElements.some((el) => el.type === 'rect' || el.type === 'card' || el.type === 'container') || (selectedElements.length === 0 && (activeTool === 'rect' || activeTool === 'card' || activeTool === 'container'));
  const showLinear = selectedElements.some((el) => el.type === 'arrow' || el.type === 'line') || activeTool === 'arrow' || activeTool === 'line';
  const currentFontSize = firstSelected?.style.fontSize ?? activeStyle.fontSize ?? 18;
  const currentTextAlign = firstSelected?.style.textAlign ?? activeStyle.textAlign ?? 'left';
  const currentOpacity = firstSelected?.style.opacity ?? activeStyle.opacity ?? 1;
  const borderColor = isDark ? 'rgba(97, 85, 245, 0.24)' : 'rgba(15, 14, 19, 0.12)';
  const inputBg = isDark ? 'rgba(17, 17, 19, 0.75)' : 'rgba(242, 242, 242, 0.9)';

  const applyStylePatch = (patch: Partial<ElementStyle>, label: string): void => {
    onChangeActiveStyle(patch);
    if (selectedElements.length === 0) return;
    const selectedSet = new Set(selectedElements.map((el) => el.id));
    const targets = [...selectedElements];
    if (patch.fontSize !== undefined || patch.textAlign !== undefined) {
      for (const item of store.getState().visibleElements) {
        if (item.type === 'text' && item.parentId && selectedSet.has(item.parentId) && !selectedSet.has(item.id)) {
          targets.push(item);
        }
      }
    }
    store.upsertElements(
      targets.map((el) => {
        const nextStyle = { ...el.style, ...patch };
        if (el.type === 'arrow' || el.type === 'line') {
          return bumpElementVersion(el, {
            style: nextStyle,
            ...(patch.routing !== undefined ? { routing: patch.routing } : {}),
            ...(patch.routing === 'straight' ? { controlPoint: null } : {}),
            ...(patch.startArrowhead !== undefined ? { startArrowhead: patch.startArrowhead } : {}),
            ...(patch.endArrowhead !== undefined ? { endArrowhead: patch.endArrowhead } : {}),
          });
        }
        return bumpElementVersion(el, { style: nextStyle });
      }),
      { label },
    );
  };

  const containerStyle: React.CSSProperties = embedded
    ? { display: 'flex', flexDirection: 'column', gap: '10px' }
    : {
        position: 'absolute', left: 16, top: 64, zIndex: 35, width: 268, padding: '10px 14px', borderRadius: '10px',
        border: `1px solid ${borderColor}`, background: isDark ? 'rgba(28, 27, 33, 0.92)' : 'rgba(250, 250, 252, 0.95)',
        color: isDark ? '#ececf2' : '#1a1a22', boxShadow: isDark ? '0 8px 28px rgba(14, 14, 20, 0.38)' : '0 8px 28px rgba(26, 26, 34, 0.1)',
        backdropFilter: 'blur(12px)', fontFamily: HAND_DRAWN_FONT_FAMILY, pointerEvents: 'auto', display: 'flex', flexDirection: 'column', gap: '10px',
      };

  return (
    <Tooltip.Provider delayDuration={0}>
      <div
        role="region"
        aria-label="Element color and style controls"
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        style={containerStyle}
      >
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>Stroke</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 6 }}>
            {CANVAS_PALETTE.map((swatch) => {
              const active = currentStroke.toLowerCase() === swatch.stroke.toLowerCase();
              return (
                <CanvasTooltip key={swatch.label} content={`Stroke: ${swatch.label}`} isDark={isDark}>
                  <button type="button" aria-label={`Stroke ${swatch.label}`} onClick={() => applyStylePatch({ stroke: swatch.stroke }, `Set stroke ${swatch.label}`)} style={{ width: 22, height: 22, borderRadius: '5px', border: active ? '2px solid #6155f5' : `1px solid ${borderColor}`, background: swatch.stroke, cursor: 'pointer', transform: active ? 'scale(1.1)' : undefined }} />
                </CanvasTooltip>
              );
            })}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input type="color" aria-label="Stroke color picker" value={normalizeHexForPicker(currentStroke, defaultThemeStroke)} onChange={(e) => applyStylePatch({ stroke: e.target.value }, 'Set custom stroke color')} style={{ width: 26, height: 24, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }} />
            <input type="text" aria-label="Custom stroke hex" value={currentStroke} placeholder={defaultThemeStroke} onChange={(e) => applyStylePatch({ stroke: e.target.value }, 'Set custom stroke hex')} style={{ flex: 1, fontSize: 12, fontFamily: 'monospace', padding: '3px 6px', borderRadius: '6px', border: `1px solid ${borderColor}`, background: inputBg, color: 'inherit' }} />
          </div>
        </div>

        {showFill && <div>
          <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>Background</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 6 }}>
            <CanvasTooltip content="Fill: Transparent" isDark={isDark}>
              <button
                type="button"
                aria-label="Fill Transparent"
                onClick={() => applyStylePatch({ fill: 'transparent' }, 'Set fill transparent')}
                style={{
                  width: 22,
                  height: 22,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '5px',
                  border: currentFill === 'transparent' ? '2px solid #6155f5' : `1px solid ${borderColor}`,
                  backgroundImage: isDark
                    ? 'linear-gradient(45deg, #2d2d3a 25%, transparent 25%), linear-gradient(-45deg, #2d2d3a 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #2d2d3a 75%), linear-gradient(-45deg, transparent 75%, #2d2d3a 75%)'
                    : 'linear-gradient(45deg, #d5d5df 25%, transparent 25%), linear-gradient(-45deg, #d5d5df 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #d5d5df 75%), linear-gradient(-45deg, transparent 75%, #d5d5df 75%)',
                  backgroundSize: '8px 8px',
                  backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0',
                  backgroundColor: isDark ? '#1c1c23' : '#f4f4f7',
                  color: '#ef4444',
                  cursor: 'pointer',
                  overflow: 'hidden',
                }}
              >
                <svg width={14} height={14} viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true">
                  <line x1="2" y1="12" x2="12" y2="2" />
                </svg>
              </button>
            </CanvasTooltip>
            {CANVAS_PALETTE.slice(1).map((swatch) => {
              const active = currentFill.toLowerCase() === swatch.fill.toLowerCase();
              return (
                <CanvasTooltip key={swatch.label} content={`Fill: ${swatch.label}`} isDark={isDark}>
                  <button type="button" aria-label={`Fill ${swatch.label}`} onClick={() => applyStylePatch({ fill: swatch.fill }, `Set fill ${swatch.label}`)} style={{ width: 22, height: 22, borderRadius: '5px', border: active ? '2px solid #6155f5' : `1px solid ${borderColor}`, background: swatch.fill, opacity: 0.65, cursor: 'pointer', transform: active ? 'scale(1.1)' : undefined }} />
                </CanvasTooltip>
              );
            })}
          </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div
            style={{
              position: 'relative',
              width: 26,
              height: 24,
              borderRadius: '5px',
              border: `1px solid ${borderColor}`,
              overflow: 'hidden',
              flexShrink: 0,
              backgroundImage:
                currentFill === 'transparent'
                  ? isDark
                    ? 'linear-gradient(45deg, #2d2d3a 25%, transparent 25%), linear-gradient(-45deg, #2d2d3a 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #2d2d3a 75%), linear-gradient(-45deg, transparent 75%, #2d2d3a 75%)'
                    : 'linear-gradient(45deg, #d5d5df 25%, transparent 25%), linear-gradient(-45deg, #d5d5df 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #d5d5df 75%), linear-gradient(-45deg, transparent 75%, #d5d5df 75%)'
                  : undefined,
              backgroundSize: currentFill === 'transparent' ? '8px 8px' : undefined,
              backgroundPosition: currentFill === 'transparent' ? '0 0, 0 4px, 4px -4px, -4px 0' : undefined,
              backgroundColor: currentFill === 'transparent' ? (isDark ? '#1c1c23' : '#f4f4f7') : undefined,
            }}
          >
            {currentFill === 'transparent' && (
              <svg
                width={26}
                height={24}
                viewBox="0 0 26 24"
                fill="none"
                stroke="#ef4444"
                strokeWidth={1.8}
                strokeLinecap="round"
                aria-hidden="true"
                style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
              >
                <line x1="3" y1="21" x2="23" y2="3" />
              </svg>
            )}
            <input
              type="color"
              aria-label="Fill color picker"
              value={normalizeHexForPicker(currentFill, '#94a3b8')}
              onChange={(e) => applyStylePatch({ fill: e.target.value }, 'Set custom fill color')}
              style={{
                width: '100%',
                height: '100%',
                padding: 0,
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                opacity: currentFill === 'transparent' ? 0 : 1,
              }}
            />
          </div>
          <input type="text" aria-label="Custom fill hex" value={currentFill} placeholder="transparent" onChange={(e) => applyStylePatch({ fill: e.target.value }, 'Set custom fill hex')} style={{ flex: 1, fontSize: 12, fontFamily: 'monospace', padding: '3px 6px', borderRadius: '6px', border: `1px solid ${borderColor}`, background: inputBg, color: 'inherit' }} />
        </div>
      </div>}

      {renderStrokeAndShapeControls(currentWidth, currentStrokeStyle, currentRoundness, showStroke, showEdges, isDark, borderColor, applyStylePatch)}
      {showLinear && (
        <StyleLinearControls
          selectedElements={selectedElements}
          activeStyle={activeStyle}
          isDark={isDark}
          borderColor={borderColor}
          onApplyPatch={applyStylePatch}
        />
      )}
      <StyleTypographyAndLayout
        store={store}
        selectedElements={selectedElements}
        currentFontSize={currentFontSize}
        currentTextAlign={currentTextAlign}
        currentOpacity={currentOpacity}
        isDark={isDark}
        borderColor={borderColor}
        onApplyStylePatch={applyStylePatch}
      />
      </div>
    </Tooltip.Provider>
  );
}

