import { HAND_DRAWN_FONT_FAMILY, type Camera, type CanvasTheme } from '@logyx/canvas-core';
import { Popover } from 'radix-ui';
import React, { useEffect, useState } from 'react';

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
  readonly autoExpand?: boolean;
  readonly children?: React.ReactNode;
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
      backgroundColor, color: textColor,
      backgroundImage: `radial-gradient(${dotColor} 1.25px, transparent 1.25px)`,
      backgroundSize: size, backgroundPosition: pos,
    };
  }
  if (gridMode === 'lines') {
    return {
      backgroundColor, color: textColor,
      backgroundImage: `linear-gradient(to right, ${lineColor} 1px, transparent 1px), linear-gradient(to bottom, ${lineColor} 1px, transparent 1px)`,
      backgroundSize: size, backgroundPosition: pos,
    };
  }
  return { backgroundColor, color: textColor, backgroundImage: 'none' };
}

function normalizeHex(color: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#0b0f19';
}

function renderCanvasBackgroundControls(
  isDark: boolean,
  borderColor: string,
  surfaceColor: string,
  backgroundColor: string,
  onChangeBackgroundColor: (color: string) => void,
  onChangeTheme: (theme: CanvasTheme) => void,
): React.ReactElement {
  return (
    <div>
      <div style={{ fontSize: 13, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>Canvas Background</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
        {CANVAS_BG_PRESETS.map((preset) => {
          const active = backgroundColor.toLowerCase() === preset.value.toLowerCase();
          return (
            <button
              key={preset.label} type="button" aria-label={`Canvas background ${preset.label}`} title={`Background: ${preset.label}`}
              onClick={() => { onChangeBackgroundColor(preset.value); onChangeTheme(preset.theme); }}
              style={{
                width: 22, height: 22, borderRadius: '6px',
                border: active ? '2px solid #10b981' : `1px solid ${borderColor}`,
                background: preset.value, cursor: 'pointer',
              }}
            />
          );
        })}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <input
          type="color" aria-label="Canvas background picker" value={normalizeHex(backgroundColor)}
          onChange={(e) => onChangeBackgroundColor(e.target.value)}
          style={{ width: 26, height: 24, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
        />
        <input
          type="text" aria-label="Canvas background hex" value={backgroundColor}
          onChange={(e) => onChangeBackgroundColor(e.target.value)}
          style={{
            flex: 1, fontSize: 12, fontFamily: 'monospace', padding: '3px 6px', borderRadius: '6px',
            border: `1px solid ${borderColor}`,
            background: isDark ? 'rgba(15, 23, 42, 0.65)' : 'rgba(241, 245, 249, 0.9)',
            color: surfaceColor,
          }}
        />
      </div>
    </div>
  );
}

export function CanvasSettingsBar({
  theme, onChangeTheme, backgroundColor, onChangeBackgroundColor,
  gridMode, onChangeGridMode, snapToGrid, onToggleSnapToGrid, autoExpand = false, children,
}: CanvasSettingsBarProps): React.ReactElement {
  const [isOpen, setIsOpen] = useState<boolean>(autoExpand);
  useEffect(() => {
    setIsOpen(autoExpand);
  }, [autoExpand]);

  const isDark = theme === 'dark';
  const surfaceBg = isDark ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.96)';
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
      onWheel={(e) => e.stopPropagation()}
      style={{
        position: 'absolute', left: 16, top: 16, zIndex: 35,
        fontFamily: HAND_DRAWN_FONT_FAMILY, pointerEvents: 'auto',
      }}
    >
      <style>{'.logyx-canvas-sidebar-scroll,[role="menu"]{scrollbar-width:thin;scrollbar-color:rgba(148,163,184,0.35) transparent}.logyx-canvas-sidebar-scroll::-webkit-scrollbar,[role="menu"]::-webkit-scrollbar{width:4px;height:4px}.logyx-canvas-sidebar-scroll::-webkit-scrollbar-track,[role="menu"]::-webkit-scrollbar-track{background:transparent}.logyx-canvas-sidebar-scroll::-webkit-scrollbar-thumb,[role="menu"]::-webkit-scrollbar-thumb{border-radius:999px;background:rgba(148,163,184,0.35)}'}</style>
      <Popover.Root open={isOpen} onOpenChange={setIsOpen} modal={false}>
        <Popover.Trigger asChild>
          <button
            type="button"
            aria-label="Toggle canvas settings menu"
            aria-expanded={isOpen}
            style={{
              display: 'flex', alignItems: 'center', gap: 7, padding: '7px 11px',
              borderRadius: '6px', border: isOpen ? '1.5px solid #10b981' : `1px solid ${borderColor}`,
              background: surfaceBg, color: surfaceColor,
              boxShadow: isDark ? '0 4px 16px rgba(0, 0, 0, 0.24)' : '0 4px 16px rgba(15, 23, 42, 0.08)',
              backdropFilter: 'blur(12px)', fontSize: 13, fontWeight: 700,
              fontFamily: HAND_DRAWN_FONT_FAMILY, cursor: 'pointer',
            }}
          >
            <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="4" y1="6" x2="20" y2="6" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="18" x2="20" y2="18" />
              <circle cx="8" cy="6" r="2" fill="currentColor" /><circle cx="16" cy="12" r="2" fill="currentColor" /><circle cx="10" cy="18" r="2" fill="currentColor" />
            </svg>
            <span>Canvas & Style</span>
            <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: isOpen ? 'rotate(180deg)' : undefined, transition: 'transform 150ms ease' }}>
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>
        </Popover.Trigger>

        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={{ top: 16, bottom: 64, left: 16, right: 16 }}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onEscapeKeyDown={() => setIsOpen(false)}
          onInteractOutside={(e) => {
            if (autoExpand) e.preventDefault();
            else setIsOpen(false);
          }}
          className="logyx-canvas-sidebar-scroll"
          style={{
            width: 268, maxHeight: 'min(calc(100vh - 210px), calc(var(--radix-popover-content-available-height, 100vh) - 16px))', overflowY: 'auto',
            scrollbarWidth: 'thin', scrollbarColor: isDark ? 'rgba(148, 163, 184, 0.32) transparent' : 'rgba(15, 23, 42, 0.22) transparent',
            padding: '12px 14px', borderRadius: '6px', border: `1px solid ${borderColor}`,
            background: surfaceBg, color: surfaceColor,
            boxShadow: isDark ? '0 8px 24px rgba(0, 0, 0, 0.3)' : '0 8px 24px rgba(15, 23, 42, 0.1)',
            backdropFilter: 'blur(12px)', display: 'flex', flexDirection: 'column', gap: '10px', outline: 'none',
          }}
        >
          {children}
          {children && <div style={{ height: 1, background: borderColor, opacity: 0.8 }} />}

          {renderCanvasBackgroundControls(isDark, borderColor, surfaceColor, backgroundColor, onChangeBackgroundColor, onChangeTheme)}

          <div>
            <div style={{ fontSize: 13, fontWeight: 700, opacity: 0.85, marginBottom: 4 }}>Grid</div>
            <div style={{ display: 'flex', gap: 5 }}>
              {(['dots', 'lines', 'none'] as const).map((mode) => {
                const active = gridMode === mode;
                return (
                  <button
                    key={mode} type="button" aria-label={`Grid ${mode}`} aria-pressed={active} title={`Grid: ${mode}`}
                    onClick={() => onChangeGridMode(mode)}
                    style={{
                      flex: 1, padding: '3px 6px', borderRadius: '6px',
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
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button" aria-label="Toggle canvas theme" title={isDark ? 'Switch to Light theme (black strokes)' : 'Switch to Dark theme (white strokes)'}
              onClick={handleToggleTheme}
              style={{
                flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '4px 8px', borderRadius: '6px',
                border: `1px solid ${borderColor}`,
                background: isDark ? 'rgba(30, 41, 59, 0.7)' : 'rgba(241, 245, 249, 0.9)',
                color: surfaceColor, fontSize: 12, fontFamily: HAND_DRAWN_FONT_FAMILY, cursor: 'pointer',
              }}
            >
              <span>{isDark ? 'Dark' : 'Light'}</span>
            </button>
            <button
              type="button" aria-label="Toggle snap to grid" aria-pressed={snapToGrid} title="Snap elements and endpoints to 20px grid"
              onClick={onToggleSnapToGrid}
              style={{
                flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '4px 8px', borderRadius: '6px',
                border: snapToGrid ? '1.5px solid #10b981' : `1px solid ${borderColor}`,
                background: snapToGrid ? 'rgba(16, 185, 129, 0.22)' : 'transparent',
                color: surfaceColor, fontSize: 12, fontFamily: HAND_DRAWN_FONT_FAMILY, cursor: 'pointer',
              }}
            >
              <span>Snap</span>
            </button>
          </div>
        </Popover.Content>
      </Popover.Root>
    </div>
  );
}
