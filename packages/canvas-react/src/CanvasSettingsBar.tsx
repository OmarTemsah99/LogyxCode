import { HAND_DRAWN_FONT_FAMILY, type Camera, type CanvasTheme } from '@logyx/canvas-core';
import React from 'react';

export type GridMode = 'dots' | 'lines' | 'none';

export interface CanvasBgPreset {
  readonly label: string;
  readonly value: string;
  readonly theme: CanvasTheme;
}

export const CANVAS_BG_PRESETS: readonly CanvasBgPreset[] = [
  { label: 'Obsidian', value: '#0b0f19', theme: 'dark' },
  { label: 'Slate', value: '#0f172a', theme: 'dark' },
  { label: 'Charcoal', value: '#18181b', theme: 'dark' },
  { label: 'Parchment', value: '#fdf8f0', theme: 'light' },
  { label: 'White', value: '#ffffff', theme: 'light' },
];

export interface CanvasSettingsBarProps {
  readonly theme: CanvasTheme;
  readonly onChangeTheme: (theme: CanvasTheme) => void;
  readonly backgroundColor: string;
  readonly onChangeBackgroundColor: (color: string) => void;
  readonly gridMode: GridMode;
  readonly onChangeGridMode: (mode: GridMode) => void;
  readonly snapToGrid: boolean;
  readonly onToggleSnapToGrid: () => void;
}

export function computeCanvasBackgroundStyle(
  backgroundColor: string,
  gridMode: GridMode,
  camera: Camera,
  gridSize = 20,
  theme: CanvasTheme = 'dark',
): React.CSSProperties {
  const scaled = Math.max(6, Math.round(gridSize * camera.zoom));
  const pos = `${Math.round(camera.scrollX)}px ${Math.round(camera.scrollY)}px`;
  const size = `${scaled}px ${scaled}px`;
  const textColor = theme === 'dark' ? '#f8fafc' : '#0f172a';
  const dotColor = theme === 'dark' ? 'rgba(148, 163, 184, 0.32)' : 'rgba(15, 23, 42, 0.22)';
  const lineColor = theme === 'dark' ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.1)';

  if (gridMode === 'dots') {
    return {
      backgroundColor,
      color: textColor,
      backgroundImage: `radial-gradient(${dotColor} 1.25px, transparent 1.25px)`,
      backgroundSize: size,
      backgroundPosition: pos,
    };
  }
  if (gridMode === 'lines') {
    return {
      backgroundColor,
      color: textColor,
      backgroundImage: `linear-gradient(to right, ${lineColor} 1px, transparent 1px), linear-gradient(to bottom, ${lineColor} 1px, transparent 1px)`,
      backgroundSize: size,
      backgroundPosition: pos,
    };
  }
  return {
    backgroundColor,
    color: textColor,
    backgroundImage: 'none',
  };
}

function normalizeHex(color: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#0b0f19';
}

export function CanvasSettingsBar({
  theme,
  onChangeTheme,
  backgroundColor,
  onChangeBackgroundColor,
  gridMode,
  onChangeGridMode,
  snapToGrid,
  onToggleSnapToGrid,
}: CanvasSettingsBarProps): React.ReactElement {
  const isDark = theme === 'dark';
  const surfaceBg = isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.94)';
  const surfaceColor = isDark ? '#f8fafc' : '#0f172a';
  const borderColor = isDark ? 'rgba(148, 163, 184, 0.25)' : 'rgba(15, 23, 42, 0.14)';

  const handleToggleTheme = (): void => {
    const nextTheme: CanvasTheme = isDark ? 'light' : 'dark';
    onChangeTheme(nextTheme);
    onChangeBackgroundColor(nextTheme === 'dark' ? '#0b0f19' : '#ffffff');
  };

  return (
    <div
      role="region"
      aria-label="Canvas background and grid settings"
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        position: 'absolute', right: 16, top: 16, zIndex: 35,
        display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px',
        borderRadius: '12px', border: `1px solid ${borderColor}`,
        background: surfaceBg, color: surfaceColor,
        boxShadow: isDark ? '0 8px 24px rgba(0, 0, 0, 0.28)' : '0 8px 24px rgba(15, 23, 42, 0.1)',
        backdropFilter: 'blur(12px)', fontFamily: HAND_DRAWN_FONT_FAMILY, pointerEvents: 'auto',
      }}
    >
      <button
        type="button"
        aria-label="Toggle canvas theme"
        title={isDark ? 'Switch to Light theme (black strokes)' : 'Switch to Dark theme (white strokes)'}
        onClick={handleToggleTheme}
        style={{
          display: 'flex', alignItems: 'center', gap: 5, padding: '3px 8px', borderRadius: '6px',
          border: `1px solid ${borderColor}`,
          background: isDark ? 'rgba(30, 41, 59, 0.7)' : 'rgba(241, 245, 249, 0.9)',
          color: surfaceColor, fontSize: 12, fontFamily: HAND_DRAWN_FONT_FAMILY, cursor: 'pointer',
        }}
      >
        <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {isDark ? (
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          ) : (
            <>
              <circle cx="12" cy="12" r="5" />
              <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
            </>
          )}
        </svg>
        <span>{isDark ? 'Dark' : 'Light'}</span>
      </button>

      <span style={{ width: 1, height: 20, background: borderColor }} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
        {CANVAS_BG_PRESETS.map((preset) => {
          const active = backgroundColor.toLowerCase() === preset.value.toLowerCase();
          return (
            <button
              key={preset.label}
              type="button"
              aria-label={`Canvas background ${preset.label}`}
              title={`Background: ${preset.label}`}
              onClick={() => {
                onChangeBackgroundColor(preset.value);
                onChangeTheme(preset.theme);
              }}
              style={{
                width: 20, height: 20, borderRadius: '5px',
                border: active ? '2px solid #10b981' : `1px solid ${borderColor}`,
                background: preset.value, cursor: 'pointer',
              }}
            />
          );
        })}
        <input
          type="color"
          aria-label="Canvas background picker"
          value={normalizeHex(backgroundColor)}
          onChange={(e) => onChangeBackgroundColor(e.target.value)}
          style={{ width: 22, height: 22, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
        />
        <input
          type="text"
          aria-label="Canvas background hex"
          value={backgroundColor}
          onChange={(e) => onChangeBackgroundColor(e.target.value)}
          style={{
            width: 68, fontSize: 11, fontFamily: 'monospace', padding: '2px 5px', borderRadius: '5px',
            border: `1px solid ${borderColor}`,
            background: isDark ? 'rgba(15, 23, 42, 0.65)' : 'rgba(241, 245, 249, 0.9)',
            color: surfaceColor,
          }}
        />
      </div>

      <span style={{ width: 1, height: 20, background: borderColor }} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        {(['dots', 'lines', 'none'] as const).map((mode) => {
          const active = gridMode === mode;
          return (
            <button
              key={mode}
              type="button"
              aria-label={`Grid ${mode}`}
              aria-pressed={active}
              title={`Grid: ${mode}`}
              onClick={() => onChangeGridMode(mode)}
              style={{
                padding: '3px 7px', borderRadius: '6px',
                border: active ? '1.5px solid #10b981' : `1px solid ${borderColor}`,
                background: active ? 'rgba(16, 185, 129, 0.2)' : 'transparent',
                color: surfaceColor, fontSize: 12, fontFamily: HAND_DRAWN_FONT_FAMILY, cursor: 'pointer', textTransform: 'capitalize',
              }}
            >
              {mode}
            </button>
          );
        })}
      </div>

      <span style={{ width: 1, height: 20, background: borderColor }} />

      <button
        type="button"
        aria-label="Toggle snap to grid"
        aria-pressed={snapToGrid}
        title="Snap elements and endpoints to 20px grid"
        onClick={onToggleSnapToGrid}
        style={{
          display: 'flex', alignItems: 'center', gap: 5, padding: '3px 8px', borderRadius: '6px',
          border: snapToGrid ? '1.5px solid #10b981' : `1px solid ${borderColor}`,
          background: snapToGrid ? 'rgba(16, 185, 129, 0.22)' : 'transparent',
          color: surfaceColor, fontSize: 12, fontFamily: HAND_DRAWN_FONT_FAMILY, cursor: 'pointer',
        }}
      >
        <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z" />
        </svg>
        <span>Snap</span>
      </button>
    </div>
  );
}
