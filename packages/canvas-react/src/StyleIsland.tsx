import {
  bumpElementVersion,
  computeLayerOrderOps,
  DARK_THEME_STROKE,
  HAND_DRAWN_FONT_FAMILY,
  LIGHT_THEME_STROKE,
  resolveThemeStrokeColor,
  type CanvasElement,
  type CanvasTheme,
  type ElementStyle,
  type LayerOrderAction,
  type SceneStore,
  type StrokeStyle,
} from '@logyx/canvas-core';
import React, { useState } from 'react';

export interface ColorOption {
  readonly label: string;
  readonly stroke: string;
  readonly fill: string;
}

export const EXCALIDRAW_PALETTE: readonly ColorOption[] = [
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
  readonly theme?: CanvasTheme;
}

function normalizeHexForPicker(color: string, fallback: string): string {
  const trimmed = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-fA-F]{8}$/.test(trimmed)) return trimmed.slice(0, 7);
  return fallback;
}

const STROKE_STYLES: readonly { readonly value: StrokeStyle; readonly label: string; readonly dash?: string }[] = [
  { value: 'solid', label: 'Solid' },
  { value: 'dashed', label: 'Dashed', dash: '6 4' },
  { value: 'dotted', label: 'Dotted', dash: '2 4' },
];

const LAYER_ACTIONS: readonly { readonly action: LayerOrderAction; readonly label: string }[] = [
  { action: 'back', label: 'Send to Back' },
  { action: 'backward', label: 'Send Backward' },
  { action: 'forward', label: 'Bring Forward' },
  { action: 'front', label: 'Bring to Front' },
];

function renderLayerIcon(action: LayerOrderAction): React.ReactElement {
  if (action === 'back' || action === 'backward') {
    return (
      <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={action === 'back' ? 'M12 5v14m0 0-5-5m5 5 5-5M5 21h14' : 'M12 5v14m0 0-5-5m5 5 5-5'} />
      </svg>
    );
  }
  return (
    <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={action === 'front' ? 'M12 19V5m0 0-5 5m5-5 5 5M5 3h14' : 'M12 19V5m0 0-5 5m5-5 5 5'} />
    </svg>
  );
}

function renderStrokeControls(
  currentWidth: number,
  currentStrokeStyle: StrokeStyle,
  borderColor: string,
  onApplyPatch: (patch: Partial<ElementStyle>, label: string) => void,
): React.ReactElement {
  return (
    <>
      <div>
        <div style={{ fontSize: 13, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>Stroke Width</div>
        <div style={{ display: 'flex', gap: 5 }}>
          {[
            { label: 'Thin', value: 1.5 },
            { label: 'Medium', value: 2.5 },
            { label: 'Bold', value: 4 },
          ].map((w) => (
            <button
              key={w.label}
              type="button"
              aria-label={`Stroke width ${w.label}`}
              onClick={() => onApplyPatch({ strokeWidth: w.value }, `Set stroke width ${w.label}`)}
              style={{
                flex: 1, padding: '3px 5px', borderRadius: '6px',
                border: currentWidth === w.value ? '1.5px solid #10b981' : `1px solid ${borderColor}`,
                background: currentWidth === w.value ? 'rgba(16, 185, 129, 0.2)' : 'transparent',
                color: 'inherit', fontSize: 12, fontFamily: HAND_DRAWN_FONT_FAMILY, cursor: 'pointer',
              }}
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div style={{ fontSize: 13, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>Stroke Style</div>
        <div style={{ display: 'flex', gap: 5 }}>
          {STROKE_STYLES.map((st) => {
            const active = currentStrokeStyle === st.value;
            return (
              <button
                key={st.value}
                type="button"
                aria-label={`Stroke style ${st.label}`}
                title={`Stroke style: ${st.label}`}
                onClick={() => onApplyPatch({ strokeStyle: st.value }, `Set stroke style ${st.label}`)}
                style={{
                  flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, padding: '4px 5px', borderRadius: '6px',
                  border: active ? '1.5px solid #10b981' : `1px solid ${borderColor}`,
                  background: active ? 'rgba(16, 185, 129, 0.2)' : 'transparent',
                  color: 'inherit', fontSize: 11, fontFamily: HAND_DRAWN_FONT_FAMILY, cursor: 'pointer',
                }}
              >
                <svg width={28} height={8} viewBox="0 0 28 8" aria-hidden="true">
                  <line x1="2" y1="4" x2="26" y2="4" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeDasharray={st.dash} />
                </svg>
                <span>{st.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}

function renderLayerOrderControls(
  isDark: boolean,
  borderColor: string,
  hoveredLayer: LayerOrderAction | null,
  onHoverLayer: (action: LayerOrderAction | null) => void,
  onReorder: (action: LayerOrderAction) => void,
): React.ReactElement {
  return (
    <div>
      <div style={{ fontSize: 13, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>Layer Order</div>
      <div style={{ display: 'flex', gap: 5 }}>
        {LAYER_ACTIONS.map((item) => {
          const isHovered = hoveredLayer === item.action;
          return (
            <div key={item.action} style={{ position: 'relative', flex: 1, display: 'flex' }} onMouseEnter={() => onHoverLayer(item.action)} onMouseLeave={() => onHoverLayer(null)}>
              <button
                type="button"
                aria-label={item.label}
                onClick={() => onReorder(item.action)}
                style={{
                  width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '6px', borderRadius: '6px',
                  border: isHovered ? '1px solid #10b981' : `1px solid ${borderColor}`,
                  background: isHovered ? 'rgba(16, 185, 129, 0.2)' : isDark ? 'rgba(30, 41, 59, 0.55)' : 'rgba(241, 245, 249, 0.9)',
                  color: 'inherit', cursor: 'pointer', transition: 'background 120ms ease, border-color 120ms ease',
                }}
              >
                {renderLayerIcon(item.action)}
              </button>
              {isHovered && (
                <div
                  role="tooltip"
                  style={{
                    position: 'absolute', bottom: 'calc(100% + 7px)', left: '50%', transform: 'translateX(-50%)', padding: '4px 8px', borderRadius: '6px',
                    border: isDark ? '1px solid rgba(148, 163, 184, 0.28)' : '1px solid rgba(15, 23, 42, 0.14)',
                    background: isDark ? 'rgba(15, 23, 42, 0.96)' : 'rgba(255, 255, 255, 0.98)',
                    color: isDark ? '#f8fafc' : '#0f172a', fontSize: 11, fontFamily: 'system-ui, sans-serif',
                    whiteSpace: 'nowrap', boxShadow: '0 4px 14px rgba(0, 0, 0, 0.25)', pointerEvents: 'none', zIndex: 45,
                  }}
                >
                  {item.label}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}


export function StyleIsland({
  store,
  selectedElements,
  activeStyle,
  onChangeActiveStyle,
  theme = 'dark',
}: StyleIslandProps): React.ReactElement {
  const [hoveredLayer, setHoveredLayer] = useState<LayerOrderAction | null>(null);
  const isDark = theme === 'dark';
  const defaultThemeStroke = isDark ? DARK_THEME_STROKE : LIGHT_THEME_STROKE;
  const firstSelected = selectedElements[0];
  const rawStroke = firstSelected?.style.stroke ?? activeStyle.stroke ?? defaultThemeStroke;
  const currentStroke = resolveThemeStrokeColor(rawStroke, theme);
  const currentFill = firstSelected?.style.fill ?? activeStyle.fill ?? 'transparent';
  const currentWidth = firstSelected?.style.strokeWidth ?? activeStyle.strokeWidth ?? 2;
  const currentStrokeStyle = firstSelected?.style.strokeStyle ?? activeStyle.strokeStyle ?? 'solid';
  const borderColor = isDark ? 'rgba(148, 163, 184, 0.25)' : 'rgba(15, 23, 42, 0.14)';
  const inputBg = isDark ? 'rgba(15, 23, 42, 0.65)' : 'rgba(241, 245, 249, 0.9)';

  const applyStylePatch = (patch: Partial<ElementStyle>, label: string): void => {
    onChangeActiveStyle(patch);
    if (selectedElements.length === 0) return;
    store.upsertElements(
      selectedElements.map((el) => bumpElementVersion(el, { style: { ...el.style, ...patch } })),
      { label },
    );
  };

  const handleReorder = (action: LayerOrderAction): void => {
    const ops = computeLayerOrderOps(store.getState().elements, selectedElements.map((el) => el.id), action);
    if (ops.length > 0) store.upsertElements(ops.map((o) => o.after), { label: `Layer ${action}` });
  };

  return (
    <div
      role="region"
      aria-label="Element color and style controls"
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        position: 'absolute', left: 16, top: 76, zIndex: 35, width: 214, padding: '10px 12px', borderRadius: '12px',
        border: `1px solid ${borderColor}`, background: isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.94)',
        color: isDark ? '#f8fafc' : '#0f172a', boxShadow: isDark ? '0 8px 28px rgba(0, 0, 0, 0.28)' : '0 8px 28px rgba(15, 23, 42, 0.1)',
        backdropFilter: 'blur(12px)', fontFamily: HAND_DRAWN_FONT_FAMILY, pointerEvents: 'auto', display: 'flex', flexDirection: 'column', gap: '9px',
      }}
    >
      <div>
        <div style={{ fontSize: 13, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>Stroke Color</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
          {EXCALIDRAW_PALETTE.map((swatch) => {
            const active = currentStroke.toLowerCase() === swatch.stroke.toLowerCase();
            return (
              <button key={swatch.label} type="button" aria-label={`Stroke ${swatch.label}`} title={`Stroke: ${swatch.label}`} onClick={() => applyStylePatch({ stroke: swatch.stroke }, `Set stroke ${swatch.label}`)} style={{ width: 22, height: 22, borderRadius: '6px', border: active ? '2px solid #10b981' : `1px solid ${borderColor}`, background: swatch.stroke, cursor: 'pointer', transform: active ? 'scale(1.12)' : undefined }} />
            );
          })}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input type="color" aria-label="Stroke color picker" value={normalizeHexForPicker(currentStroke, defaultThemeStroke)} onChange={(e) => applyStylePatch({ stroke: e.target.value }, 'Set custom stroke color')} style={{ width: 26, height: 24, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }} />
          <input type="text" aria-label="Custom stroke hex" value={currentStroke} placeholder={defaultThemeStroke} onChange={(e) => applyStylePatch({ stroke: e.target.value }, 'Set custom stroke hex')} style={{ flex: 1, fontSize: 12, fontFamily: 'monospace', padding: '3px 6px', borderRadius: '6px', border: `1px solid ${borderColor}`, background: inputBg, color: 'inherit' }} />
        </div>
      </div>

      <div>
        <div style={{ fontSize: 13, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>Background / Fill</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
          <button type="button" aria-label="Fill Transparent" title="Fill: Transparent" onClick={() => applyStylePatch({ fill: 'transparent' }, 'Set fill transparent')} style={{ width: 22, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '6px', border: currentFill === 'transparent' ? '2px solid #10b981' : '1px dashed #94a3b8', background: 'transparent', color: 'inherit', cursor: 'pointer' }}>
            <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <line x1="6" y1="18" x2="18" y2="6" />
            </svg>
          </button>
          {EXCALIDRAW_PALETTE.slice(1).map((swatch) => {
            const active = currentFill.toLowerCase() === swatch.fill.toLowerCase();
            return (
              <button key={swatch.label} type="button" aria-label={`Fill ${swatch.label}`} title={`Fill: ${swatch.label}`} onClick={() => applyStylePatch({ fill: swatch.fill }, `Set fill ${swatch.label}`)} style={{ width: 22, height: 22, borderRadius: '6px', border: active ? '2px solid #10b981' : `1px solid ${borderColor}`, background: swatch.fill, opacity: 0.65, cursor: 'pointer', transform: active ? 'scale(1.12)' : undefined }} />
            );
          })}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input type="color" aria-label="Fill color picker" value={normalizeHexForPicker(currentFill, '#10b981')} onChange={(e) => applyStylePatch({ fill: e.target.value }, 'Set custom fill color')} style={{ width: 26, height: 24, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }} />
          <input type="text" aria-label="Custom fill hex" value={currentFill} placeholder="#10b981" onChange={(e) => applyStylePatch({ fill: e.target.value }, 'Set custom fill hex')} style={{ flex: 1, fontSize: 12, fontFamily: 'monospace', padding: '3px 6px', borderRadius: '6px', border: `1px solid ${borderColor}`, background: inputBg, color: 'inherit' }} />
        </div>
      </div>

      {renderStrokeControls(currentWidth, currentStrokeStyle, borderColor, applyStylePatch)}
      {selectedElements.length > 0 && renderLayerOrderControls(isDark, borderColor, hoveredLayer, setHoveredLayer, handleReorder)}
    </div>
  );
}
