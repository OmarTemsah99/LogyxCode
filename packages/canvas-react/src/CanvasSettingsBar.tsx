import { HAND_DRAWN_FONT_FAMILY, type Camera, type CanvasTheme } from '@logyx/canvas-core';
import { Popover, Tooltip } from 'radix-ui';
import React, { useEffect, useRef, useState } from 'react';
import { CanvasTooltip } from './StyleTypographyAndLayout.js';

const UI_FONT_FAMILY = HAND_DRAWN_FONT_FAMILY;
const MONO_FONT_FAMILY = 'var(--font-fira-code), ui-monospace, SFMono-Regular, monospace';

export type GridMode = 'dots' | 'lines' | 'none';

export interface CanvasBgPreset {
  readonly label: string;
  readonly value: string;
  readonly theme: CanvasTheme;
}

export const CANVAS_BG_PRESETS: readonly CanvasBgPreset[] = [
  { label: 'Logyx Dark', value: '#141418', theme: 'dark' },
  { label: 'Carbon', value: '#1c1c23', theme: 'dark' },
  { label: 'Obsidian', value: '#121521', theme: 'dark' },
  { label: 'Parchment', value: '#f7f3eb', theme: 'light' },
  { label: 'Logyx Light', value: '#f4f4f7', theme: 'light' },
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
  gridSize = 25,
  theme: CanvasTheme = 'dark',
): React.CSSProperties {
  const scaled = Math.max(6, Math.round(gridSize * camera.zoom));
  const pos = `${Math.round(camera.scrollX)}px ${Math.round(camera.scrollY)}px`;
  const size = `${scaled}px ${scaled}px`;
  const textColor = theme === 'dark' ? '#ececf2' : '#1a1a22';
  const dotColor = theme === 'dark' ? 'rgba(97, 85, 245, 0.28)' : 'rgba(97, 85, 245, 0.22)';
  const lineColor = theme === 'dark' ? 'rgba(97, 85, 245, 0.12)' : 'rgba(97, 85, 245, 0.09)';

  if (gridMode === 'dots') {
    return {
      backgroundColor, color: textColor,
      backgroundImage: `radial-gradient(circle, ${dotColor} 1.15px, transparent 1.15px)`,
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
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#141418';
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
      <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.01em', opacity: 0.85, marginBottom: 5 }}>Canvas Background</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
        {CANVAS_BG_PRESETS.map((preset) => {
          const active = backgroundColor.toLowerCase() === preset.value.toLowerCase();
          return (
            <CanvasTooltip key={preset.label} content={`Background: ${preset.label}`} isDark={isDark}>
              <button
                type="button" aria-label={`Canvas background ${preset.label}`}
                onClick={() => { onChangeBackgroundColor(preset.value); onChangeTheme(preset.theme); }}
                style={{
                  width: 22, height: 22, borderRadius: '6px',
                  border: active ? '2px solid #6155f5' : `1px solid ${borderColor}`,
                  boxShadow: active ? '0 0 0 2px rgba(97, 85, 245, 0.25)' : undefined,
                  background: preset.value, cursor: 'pointer',
                }}
              />
            </CanvasTooltip>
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
            flex: 1, fontSize: 12, fontFamily: MONO_FONT_FAMILY, padding: '4px 8px', borderRadius: '7px',
            border: `1px solid ${borderColor}`,
            background: isDark ? 'rgba(17, 17, 19, 0.75)' : 'rgba(242, 242, 242, 0.9)',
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
  const [isCompact, setIsCompact] = useState<boolean>(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setIsOpen(autoExpand);
  }, [autoExpand]);

  useEffect(() => {
    const updateLayout = (): void => {
      const parentWidth = rootRef.current?.parentElement?.clientWidth;
      const width =
        parentWidth && parentWidth > 0
          ? parentWidth
          : typeof window !== 'undefined'
            ? window.innerWidth
            : 1280;
      setIsCompact(width < 1080);
    };
    updateLayout();
    const parent = rootRef.current?.parentElement;
    if (typeof ResizeObserver !== 'undefined' && parent) {
      const observer = new ResizeObserver(updateLayout);
      observer.observe(parent);
      return () => observer.disconnect();
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', updateLayout);
      return () => window.removeEventListener('resize', updateLayout);
    }
    return undefined;
  }, []);

  const isDark = theme === 'dark';
  const surfaceBg = isDark ? 'rgba(28, 27, 33, 0.92)' : 'rgba(250, 250, 252, 0.95)';
  const surfaceColor = isDark ? '#ececf2' : '#1a1a22';
  const borderColor = isDark ? 'rgba(97, 85, 245, 0.24)' : 'rgba(26, 26, 34, 0.14)';

  const handleToggleTheme = (): void => {
    const nextTheme: CanvasTheme = isDark ? 'light' : 'dark';
    onChangeTheme(nextTheme);
    onChangeBackgroundColor(nextTheme === 'dark' ? '#141418' : '#f4f4f7');
  };

  return (
    <Tooltip.Provider delayDuration={0}>
      <div
        ref={rootRef}
      role="region"
      aria-label="Canvas background and grid settings"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      style={{
        position: 'absolute', left: 16, top: isCompact ? 68 : 16, zIndex: 35,
        fontFamily: UI_FONT_FAMILY, pointerEvents: 'auto',
      }}
    >
      <style>{'.logyx-canvas-sidebar-scroll,[role="menu"]{scrollbar-width:thin;scrollbar-color:rgba(97,85,245,0.35) transparent}.logyx-canvas-sidebar-scroll::-webkit-scrollbar,[role="menu"]::-webkit-scrollbar{width:4px;height:4px}.logyx-canvas-sidebar-scroll::-webkit-scrollbar-track,[role="menu"]::-webkit-scrollbar-track{background:transparent}.logyx-canvas-sidebar-scroll::-webkit-scrollbar-thumb,[role="menu"]::-webkit-scrollbar-thumb{border-radius:999px;background:rgba(97,85,245,0.35)}'}</style>
      <Popover.Root open={isOpen} onOpenChange={setIsOpen} modal={false}>
        <Popover.Trigger asChild>
          <button
            type="button"
            aria-label="Toggle canvas settings menu"
            aria-expanded={isOpen}
            style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '8px 13px',
              borderRadius: '10px', border: isOpen ? '1.5px solid #6155f5' : `1px solid ${borderColor}`,
              background: surfaceBg, color: surfaceColor,
              boxShadow: isDark ? '0 8px 24px rgba(14, 14, 20, 0.38)' : '0 4px 16px rgba(26, 26, 34, 0.08)',
              backdropFilter: 'blur(12px)', fontSize: 12.5, fontWeight: 600,
              fontFamily: UI_FONT_FAMILY, cursor: 'pointer', transition: 'border-color 150ms ease, box-shadow 150ms ease',
            }}
          >
            <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="#6155f5" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="4" y1="6" x2="20" y2="6" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="18" x2="20" y2="18" />
              <circle cx="8" cy="6" r="2" fill="#6155f5" /><circle cx="16" cy="12" r="2" fill="#6155f5" /><circle cx="10" cy="18" r="2" fill="#6155f5" />
            </svg>
            <span>Canvas & Style</span>
            <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ opacity: 0.7, transform: isOpen ? 'rotate(180deg)' : undefined, transition: 'transform 150ms ease' }}>
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>
        </Popover.Trigger>

        <Popover.Content
          align="start"
          sideOffset={8}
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
            width: 272, maxHeight: 'min(calc(100dvh - 120px), calc(var(--radix-popover-content-available-height, 100dvh) - 16px))', overflowY: 'auto',
            scrollbarWidth: 'thin', scrollbarColor: isDark ? 'rgba(97, 85, 245, 0.35) transparent' : 'rgba(26, 26, 34, 0.22) transparent',
            padding: '14px', borderRadius: '10px', border: `1px solid ${borderColor}`,
            background: surfaceBg, color: surfaceColor,
            boxShadow: isDark ? '0 12px 32px rgba(14, 14, 20, 0.48)' : '0 8px 24px rgba(26, 26, 34, 0.1)',
            backdropFilter: 'blur(12px)', display: 'flex', flexDirection: 'column', gap: '12px', outline: 'none',
            fontFamily: UI_FONT_FAMILY,
          }}
        >
          {children}
          {children && <div style={{ height: 1, background: borderColor, opacity: 0.8 }} />}

          {renderCanvasBackgroundControls(isDark, borderColor, surfaceColor, backgroundColor, onChangeBackgroundColor, onChangeTheme)}

          <div>
            <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.01em', opacity: 0.85, marginBottom: 5 }}>Grid</div>
            <div style={{ display: 'flex', gap: 5 }}>
              {(['dots', 'lines', 'none'] as const).map((mode) => {
                const active = gridMode === mode;
                return (
                  <CanvasTooltip key={mode} content={`Grid: ${mode}`} isDark={isDark}>
                    <button
                      type="button" aria-label={`Grid ${mode}`} aria-pressed={active}
                      onClick={() => onChangeGridMode(mode)}
                      style={{
                        flex: 1, padding: '5px 8px', borderRadius: '7px',
                        border: active ? '1.5px solid #6155f5' : `1px solid ${borderColor}`,
                        background: active ? 'rgba(97, 85, 245, 0.2)' : 'transparent',
                        color: surfaceColor, fontSize: 12, fontWeight: active ? 600 : 500, fontFamily: UI_FONT_FAMILY, cursor: 'pointer', textTransform: 'capitalize',
                      }}
                    >
                      {mode}
                    </button>
                  </CanvasTooltip>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            <CanvasTooltip content={isDark ? 'Switch to Light theme (dark strokes)' : 'Switch to Dark theme (light strokes)'} isDark={isDark}>
              <button
                type="button" aria-label="Toggle canvas theme"
                onClick={handleToggleTheme}
                style={{
                  flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '5px 8px', borderRadius: '7px',
                  border: `1px solid ${borderColor}`,
                  background: isDark ? 'rgba(17, 17, 19, 0.7)' : 'rgba(242, 242, 242, 0.9)',
                  color: surfaceColor, fontSize: 12, fontWeight: 500, fontFamily: UI_FONT_FAMILY, cursor: 'pointer',
                }}
              >
                <span>{isDark ? 'Dark' : 'Light'}</span>
              </button>
            </CanvasTooltip>
            <CanvasTooltip content="Snap elements and endpoints to 20px grid" isDark={isDark}>
              <button
                type="button" aria-label="Toggle snap to grid" aria-pressed={snapToGrid}
                onClick={onToggleSnapToGrid}
                style={{
                  flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '5px 8px', borderRadius: '7px',
                  border: snapToGrid ? '1.5px solid #6155f5' : `1px solid ${borderColor}`,
                  background: snapToGrid ? 'rgba(97, 85, 245, 0.22)' : 'transparent',
                  color: surfaceColor, fontSize: 12, fontWeight: snapToGrid ? 600 : 500, fontFamily: UI_FONT_FAMILY, cursor: 'pointer',
                }}
              >
                <span>Snap</span>
              </button>
            </CanvasTooltip>
          </div>
        </Popover.Content>
      </Popover.Root>
      </div>
    </Tooltip.Provider>
  );
}
