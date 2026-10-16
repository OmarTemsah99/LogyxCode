import {
  bumpElementVersion,
  HAND_DRAWN_FONT_FAMILY,
  type CanvasElement,
  type ElementStyle,
  type SceneStore,
} from '@logyx/canvas-core';
import React from 'react';

export interface ColorOption {
  readonly label: string;
  readonly stroke: string;
  readonly fill: string;
}

export const EXCALIDRAW_PALETTE: readonly ColorOption[] = [
  { label: 'Indigo', stroke: '#6155f5', fill: 'rgba(97, 85, 245, 0.14)' },
  { label: 'Crimson', stroke: '#ef4444', fill: 'rgba(239, 68, 68, 0.14)' },
  { label: 'Emerald', stroke: '#10b981', fill: 'rgba(16, 185, 129, 0.14)' },
  { label: 'Amber', stroke: '#f59e0b', fill: 'rgba(245, 158, 11, 0.14)' },
  { label: 'Cyan', stroke: '#06b6d4', fill: 'rgba(6, 182, 212, 0.14)' },
  { label: 'Violet', stroke: '#a855f7', fill: 'rgba(168, 85, 247, 0.14)' },
  { label: 'Chalk', stroke: '#e2e8f0', fill: 'rgba(226, 232, 240, 0.12)' },
];

export interface StyleIslandProps {
  readonly store: SceneStore;
  readonly selectedElements: readonly CanvasElement[];
  readonly activeStyle: Partial<ElementStyle>;
  readonly onChangeActiveStyle: (patch: Partial<ElementStyle>) => void;
}

export function StyleIsland({
  store,
  selectedElements,
  activeStyle,
  onChangeActiveStyle,
}: StyleIslandProps): React.ReactElement {
  const firstSelected = selectedElements[0];
  const currentStroke = firstSelected?.style.stroke ?? activeStyle.stroke ?? '#6155f5';
  const currentFill = firstSelected?.style.fill ?? activeStyle.fill ?? 'rgba(97, 85, 245, 0.14)';
  const currentWidth = firstSelected?.style.strokeWidth ?? activeStyle.strokeWidth ?? 2;

  const applyStylePatch = (patch: Partial<ElementStyle>, label: string): void => {
    onChangeActiveStyle(patch);
    if (selectedElements.length === 0) return;
    const updated = selectedElements.map((el) =>
      bumpElementVersion(el, { style: { ...el.style, ...patch } }),
    );
    store.upsertElements(updated, { label });
  };

  return (
    <div
      role="region"
      aria-label="Element color and style controls"
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        position: 'absolute',
        left: 16,
        top: 76,
        zIndex: 25,
        width: 196,
        padding: '10px 12px',
        borderRadius: '12px',
        border: '1px solid rgba(148, 163, 184, 0.25)',
        background: 'rgba(15, 23, 42, 0.9)',
        color: '#f8fafc',
        boxShadow: '0 8px 28px rgba(0, 0, 0, 0.28)',
        backdropFilter: 'blur(12px)',
        fontFamily: HAND_DRAWN_FONT_FAMILY,
        pointerEvents: 'auto',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div>
        <div style={{ fontSize: 13, fontWeight: 700, opacity: 0.8, marginBottom: 5 }}>
          Stroke Color
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {EXCALIDRAW_PALETTE.map((swatch) => {
            const active = currentStroke.toLowerCase() === swatch.stroke.toLowerCase();
            return (
              <button
                key={swatch.label}
                type="button"
                aria-label={`Stroke ${swatch.label}`}
                title={`Stroke: ${swatch.label}`}
                onClick={() => applyStylePatch({ stroke: swatch.stroke }, `Set stroke ${swatch.label}`)}
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: '6px',
                  border: active ? '2px solid #ffffff' : '1px solid rgba(255,255,255,0.25)',
                  background: swatch.stroke,
                  cursor: 'pointer',
                  transform: active ? 'scale(1.12)' : undefined,
                }}
              />
            );
          })}
        </div>
      </div>

      <div>
        <div style={{ fontSize: 13, fontWeight: 700, opacity: 0.8, marginBottom: 5 }}>
          Background / Hachure
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <button
            type="button"
            aria-label="Fill Transparent"
            title="Fill: Transparent"
            onClick={() => applyStylePatch({ fill: 'transparent' }, 'Set fill transparent')}
            style={{
              width: 22,
              height: 22,
              borderRadius: '6px',
              border: currentFill === 'transparent' ? '2px solid #ffffff' : '1px dashed #94a3b8',
              background: 'transparent',
              color: '#cbd5e1',
              fontSize: 10,
              cursor: 'pointer',
            }}
          >
            ∅
          </button>
          {EXCALIDRAW_PALETTE.slice(0, 6).map((swatch) => {
            const active = currentFill === swatch.fill;
            return (
              <button
                key={swatch.label}
                type="button"
                aria-label={`Fill ${swatch.label}`}
                title={`Fill: ${swatch.label}`}
                onClick={() => applyStylePatch({ fill: swatch.fill }, `Set fill ${swatch.label}`)}
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: '6px',
                  border: active ? '2px solid #ffffff' : '1px solid rgba(255,255,255,0.25)',
                  background: swatch.stroke,
                  opacity: 0.55,
                  cursor: 'pointer',
                }}
              />
            );
          })}
        </div>
      </div>

      <div>
        <div style={{ fontSize: 13, fontWeight: 700, opacity: 0.8, marginBottom: 5 }}>
          Stroke Width
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {[
            { label: 'Thin', value: 1.5 },
            { label: 'Medium', value: 2.5 },
            { label: 'Bold', value: 4 },
          ].map((w) => (
            <button
              key={w.label}
              type="button"
              aria-label={`Stroke width ${w.label}`}
              onClick={() => applyStylePatch({ strokeWidth: w.value }, `Set stroke width ${w.label}`)}
              style={{
                flex: 1,
                padding: '3px 6px',
                borderRadius: '6px',
                border: currentWidth === w.value ? '1.5px solid #a5b4fc' : '1px solid rgba(148,163,184,0.25)',
                background: currentWidth === w.value ? 'rgba(97, 85, 245, 0.32)' : 'transparent',
                color: '#f8fafc',
                fontSize: 13,
                fontFamily: HAND_DRAWN_FONT_FAMILY,
                cursor: 'pointer',
              }}
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
