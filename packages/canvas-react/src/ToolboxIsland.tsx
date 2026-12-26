import { HAND_DRAWN_FONT_FAMILY, type CanvasTheme, type ToolType } from '@logyx/canvas-core';
import { Popover, Tooltip } from 'radix-ui';
import React, { useEffect, useState } from 'react';
import type { CanvasMenuActionItem } from './CanvasContextMenu.js';

const UI_FONT_FAMILY = HAND_DRAWN_FONT_FAMILY;
const MONO_FONT_FAMILY = 'var(--font-fira-code), ui-monospace, SFMono-Regular, monospace';

export interface ToolDefinition {
  readonly type: ToolType;
  readonly label: string;
  readonly shortcutKey: string;
  readonly numberBadge?: string;
}

export const CANVAS_TOOLS: readonly ToolDefinition[] = [
  { type: 'hand', label: 'Hand (panning tool)', shortcutKey: 'H' },
  { type: 'select', label: 'Selection', shortcutKey: 'V', numberBadge: '1' },
  { type: 'rect', label: 'Rectangle', shortcutKey: 'R', numberBadge: '2' },
  { type: 'diamond', label: 'Diamond', shortcutKey: 'D', numberBadge: '3' },
  { type: 'ellipse', label: 'Ellipse', shortcutKey: 'O', numberBadge: '4' },
  { type: 'arrow', label: 'Arrow / Red String Link', shortcutKey: 'A', numberBadge: '5' },
  { type: 'line', label: 'Line', shortcutKey: 'L', numberBadge: '6' },
  { type: 'draw', label: 'Draw (freehand)', shortcutKey: 'P', numberBadge: '7' },
  { type: 'text', label: 'Text', shortcutKey: 'T', numberBadge: '8' },
  { type: 'card', label: 'Fokera Card', shortcutKey: 'F', numberBadge: '9' },
  { type: 'container', label: 'Thought Bubble', shortcutKey: 'B', numberBadge: '0' },
  { type: 'eraser', label: 'Eraser', shortcutKey: 'E' },
];

const EXTRA_MENU_TOOLS: readonly { readonly type: ToolType; readonly label: string; readonly shortcut?: string }[] = [
  { type: 'laser', label: 'Laser pointer', shortcut: 'K' },
  { type: 'lasso', label: 'Lasso selection' },
];

const KEY_TO_TOOL: Readonly<Record<string, ToolType>> = {
  h: 'hand', v: 'select', '1': 'select', r: 'rect', '2': 'rect',
  d: 'diamond', '3': 'diamond', o: 'ellipse', '4': 'ellipse',
  a: 'arrow', '5': 'arrow', l: 'line', '6': 'line',
  p: 'draw', '7': 'draw', t: 'text', '8': 'text',
  f: 'card', '9': 'card', b: 'container', '0': 'container',
  e: 'eraser', k: 'laser',
};

const TOOL_SVG_PATHS: Readonly<Record<ToolType, readonly string[]>> = {
  hand: ['M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v0M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v6M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8', 'M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15'],
  select: ['m4 4 7.07 17 2.51-7.39L21 11.07z'],
  lasso: ['M7 22a5 5 0 0 1-2-4', 'M3.3 14A6.8 6.8 0 0 1 2 10c0-4.4 4.5-8 10-8s10 3.6 10 8-4.5 8-10 8a12 12 0 0 1-5-1'],
  rect: ['M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z'],
  diamond: ['M12 2 22 12 12 22 2 12Z'],
  ellipse: ['M12 5a9 7 0 1 0 0 14 9 7 0 1 0 0-14Z'],
  arrow: ['M5 19 19 5M12 5h7v7'],
  line: ['M5 19 19 5'],
  draw: ['M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'],
  text: ['M4 7V4h16v3', 'M9 20h6', 'M12 4v16'],
  card: ['M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z', 'M8 9h8', 'M8 14h5'],
  container: ['M6 4h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z', 'M7 8h6'],
  eraser: ['m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21', 'M22 21H7'],
  laser: ['m15 4-9.5 9.5a2.1 2.1 0 0 0 3 3L18 7', 'M18 2v2', 'M22 6h-2', 'M15 2l1 2'],
};

function renderToolIcon(type: ToolType): React.ReactElement {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {TOOL_SVG_PATHS[type].map((d, idx) => <path key={idx} d={d} strokeDasharray={type === 'container' && idx === 0 ? '4 3' : undefined} />)}
    </svg>
  );
}

function renderTooltipContent(label: string, keys: readonly string[], isDark: boolean): React.ReactElement {
  return (
    <Tooltip.Portal>
      <Tooltip.Content
        side="bottom" sideOffset={8} collisionPadding={8}
        style={{
          display: 'flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: '8px',
          border: isDark ? '1px solid rgba(97, 85, 245, 0.28)' : '1px solid rgba(26, 26, 34, 0.14)',
          background: isDark ? 'rgba(28, 27, 33, 0.96)' : 'rgba(250, 250, 252, 0.98)', color: isDark ? '#ececf2' : '#1a1a22',
          fontSize: 12, fontFamily: UI_FONT_FAMILY, whiteSpace: 'nowrap',
          boxShadow: isDark ? '0 8px 24px rgba(14, 14, 20, 0.4)' : '0 6px 20px rgba(26, 26, 34, 0.12)', pointerEvents: 'none', zIndex: 9999,
        }}
      >
        <span>{label}</span>
        {keys.length > 0 && (
          <span style={{ display: 'flex', gap: 3 }}>
            {keys.map((k) => <kbd key={k} style={{ padding: '1px 5px', borderRadius: '4px', border: isDark ? '1px solid rgba(97, 85, 245, 0.32)' : '1px solid rgba(15, 14, 19, 0.2)', background: isDark ? 'rgba(17, 17, 19, 0.85)' : 'rgba(242, 242, 242, 0.95)', color: isDark ? '#d8d8d8' : '#334155', fontSize: 10, fontFamily: MONO_FONT_FAMILY }}>{k}</kbd>)}
          </span>
        )}
      </Tooltip.Content>
    </Tooltip.Portal>
  );
}

export interface ToolboxIslandProps {
  readonly activeTool: ToolType;
  readonly onSelectTool: (tool: ToolType) => void;
  readonly toolLocked: boolean;
  readonly onToggleToolLock: () => void;
  readonly onUndo?: () => void;
  readonly onRedo?: () => void;
  readonly onDeleteSelected?: () => void;
  readonly cursorChatActive?: boolean;
  readonly onToggleCursorChat?: () => void;
  readonly extraActions?: readonly CanvasMenuActionItem[];
  readonly theme?: CanvasTheme;
}

function useToolboxShortcuts({ activeTool, toolLocked, onSelectTool, onToggleToolLock, onUndo, onRedo, onDeleteSelected }: Omit<ToolboxIslandProps, 'theme' | 'extraActions'>): void {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.key === 'Escape') {
        if (toolLocked) onToggleToolLock();
        if (activeTool !== 'select') onSelectTool('select');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) onRedo?.(); else onUndo?.();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); onRedo?.(); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { onDeleteSelected?.(); return; }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const lower = e.key.toLowerCase();
      if (lower === 'q') { e.preventDefault(); onToggleToolLock(); return; }
      const mapped = KEY_TO_TOOL[lower];
      if (mapped) { e.preventDefault(); onSelectTool(mapped); }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTool, toolLocked, onSelectTool, onToggleToolLock, onUndo, onRedo, onDeleteSelected]);
}

export function ToolboxIsland(props: ToolboxIslandProps): React.ReactElement {
  const { activeTool, onSelectTool, toolLocked, onToggleToolLock, cursorChatActive = false, onToggleCursorChat, extraActions, theme = 'dark' } = props;
  const [hoveredId, setHoveredId] = useState<'lock' | 'chat' | 'more' | ToolType | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [hoveredMoreItem, setHoveredMoreItem] = useState<string | null>(null);
  const isDark = theme === 'dark';
  const borderColor = isDark ? 'rgba(97, 85, 245, 0.24)' : 'rgba(26, 26, 34, 0.14)';
  const hoverBg = isDark ? 'rgba(97, 85, 245, 0.14)' : 'rgba(97, 85, 245, 0.08)';
  const destructiveHoverBg = isDark ? 'rgba(239, 68, 68, 0.2)' : 'rgba(239, 68, 68, 0.12)';
  const idleIconColor = isDark ? '#d8d8d8' : '#1e293b';
  const activeBg = isDark ? '#6155f5' : '#6155f5';
  const isExtraToolActive = activeTool === 'laser' || activeTool === 'lasso';
  useToolboxShortcuts(props);

  return (
    <Tooltip.Provider delayDuration={0}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, maxWidth: '100%' }}>
        <style>{'.logyx-toolbox-scroll{scrollbar-width:none}.logyx-toolbox-scroll::-webkit-scrollbar{display:none}@media (max-width: 1180px){.logyx-toolbox-hint{display:none !important}}'}</style>
        <div
          role="toolbar" aria-label="Canvas drawing tools"
          className="logyx-toolbox-scroll"
          style={{
            position: 'relative', display: 'flex', alignItems: 'center', gap: '4px', padding: '5px 8px', borderRadius: '10px', maxWidth: '100%', overflowX: 'auto',
            border: `1px solid ${borderColor}`, background: isDark ? 'rgba(28, 27, 33, 0.92)' : 'rgba(250, 250, 252, 0.95)',
            color: isDark ? '#ececf2' : '#1a1a22', boxShadow: isDark ? '0 8px 30px rgba(14, 14, 20, 0.38)' : '0 8px 30px rgba(26, 26, 34, 0.1)',
            backdropFilter: 'blur(12px)', fontFamily: UI_FONT_FAMILY,
          }}
        >
          <div style={{ position: 'relative', flexShrink: 0 }} onMouseEnter={() => setHoveredId('lock')} onMouseLeave={() => setHoveredId((prev) => (prev === 'lock' ? null : prev))}>
            <Tooltip.Root open={hoveredId === 'lock'}>
              <Tooltip.Trigger asChild>
                <button
                  type="button" aria-label="Lock selected tool (Q)" aria-pressed={toolLocked} onClick={onToggleToolLock}
                  style={{
                    position: 'relative', width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center',
                    borderRadius: '7px', border: toolLocked ? '1px solid #6155f5' : '1px solid transparent',
                    background: toolLocked ? 'rgba(97, 85, 245, 0.24)' : hoveredId === 'lock' ? hoverBg : 'transparent',
                    color: toolLocked ? '#8b85f9' : idleIconColor, cursor: 'pointer', transition: 'background 120ms ease, color 120ms ease',
                  }}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  <span style={{ position: 'absolute', right: 3, bottom: 2, fontSize: 9, opacity: 0.65, fontFamily: MONO_FONT_FAMILY }}>Q</span>
                </button>
              </Tooltip.Trigger>
              {renderTooltipContent('Keep selected tool active', ['Q'], isDark)}
            </Tooltip.Root>
          </div>
          <div style={{ width: 1, height: 22, background: borderColor, margin: '0 2px', flexShrink: 0 }} />

          {CANVAS_TOOLS.map((tool) => {
            const isActive = activeTool === tool.type;
            const isHovered = hoveredId === tool.type;
            const badge = tool.numberBadge ?? tool.shortcutKey;
            const keys = tool.numberBadge ? [tool.shortcutKey, tool.numberBadge] : [tool.shortcutKey];
            return (
              <div key={tool.type} style={{ position: 'relative', flexShrink: 0 }} onMouseEnter={() => setHoveredId(tool.type)} onMouseLeave={() => setHoveredId((prev) => (prev === tool.type ? null : prev))}>
                <Tooltip.Root open={isHovered}>
                  <Tooltip.Trigger asChild>
                    <button
                      type="button" aria-label={tool.label} aria-pressed={isActive} onClick={() => onSelectTool(tool.type)}
                      style={{
                        position: 'relative', width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center',
                        borderRadius: '7px', border: isActive ? `1px solid ${activeBg}` : '1px solid transparent',
                        background: isActive ? activeBg : isHovered ? hoverBg : 'transparent',
                        color: isActive ? '#f6f6fa' : idleIconColor, cursor: 'pointer', transition: 'background 120ms ease, color 120ms ease',
                      }}
                    >
                      {renderToolIcon(tool.type)}
                      <span style={{ position: 'absolute', right: 3, bottom: 2, fontSize: 9, lineHeight: 1, opacity: isActive ? 0.92 : 0.62, fontFamily: MONO_FONT_FAMILY }}>{badge}</span>
                    </button>
                  </Tooltip.Trigger>
                  {renderTooltipContent(tool.label, keys, isDark)}
                </Tooltip.Root>
              </div>
            );
          })}
          <div style={{ width: 1, height: 22, background: borderColor, margin: '0 2px', flexShrink: 0 }} />

          {onToggleCursorChat && (
            <div style={{ position: 'relative', flexShrink: 0 }} onMouseEnter={() => setHoveredId('chat')} onMouseLeave={() => setHoveredId((prev) => (prev === 'chat' ? null : prev))}>
              <Tooltip.Root open={hoveredId === 'chat'}>
                <Tooltip.Trigger asChild>
                  <button
                    type="button" aria-label="Cursor Chat (/)" aria-pressed={cursorChatActive} onClick={onToggleCursorChat}
                    style={{
                      position: 'relative', width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center',
                      borderRadius: '7px', border: cursorChatActive ? `1px solid ${activeBg}` : '1px solid transparent',
                      background: cursorChatActive ? activeBg : hoveredId === 'chat' ? hoverBg : 'transparent',
                      color: cursorChatActive ? '#f6f6fa' : idleIconColor, cursor: 'pointer', transition: 'background 120ms ease, color 120ms ease',
                    }}
                  >
                    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                    </svg>
                    <span style={{ position: 'absolute', right: 3, bottom: 2, fontSize: 9, lineHeight: 1, opacity: cursorChatActive ? 0.92 : 0.62, fontFamily: MONO_FONT_FAMILY }}>/</span>
                  </button>
                </Tooltip.Trigger>
                {renderTooltipContent('Cursor Chat', ['/'], isDark)}
              </Tooltip.Root>
            </div>
          )}

          <Popover.Root open={moreOpen} onOpenChange={setMoreOpen}>
            <div style={{ position: 'relative', flexShrink: 0 }} onMouseEnter={() => setHoveredId('more')} onMouseLeave={() => setHoveredId((prev) => (prev === 'more' ? null : prev))}>
              <Tooltip.Root open={hoveredId === 'more' && !moreOpen}>
                <Tooltip.Trigger asChild>
                  <Popover.Trigger asChild>
                    <button
                      type="button" aria-label="More tools" aria-expanded={moreOpen}
                      style={{
                        width: 32, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center',
                        borderRadius: '7px', border: moreOpen || isExtraToolActive ? `1px solid ${activeBg}` : '1px solid transparent',
                        background: moreOpen || isExtraToolActive ? activeBg : hoveredId === 'more' ? hoverBg : 'transparent',
                        color: moreOpen || isExtraToolActive ? '#f6f6fa' : idleIconColor, cursor: 'pointer',
                      }}
                    >
                      <svg width={16} height={16} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <circle cx="12" cy="5" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="12" cy="19" r="1.8" />
                      </svg>
                    </button>
                  </Popover.Trigger>
                </Tooltip.Trigger>
                {renderTooltipContent('More tools', [], isDark)}
              </Tooltip.Root>
            </div>
            <Popover.Portal>
              <Popover.Content
                role="menu" aria-label="More canvas tools" align="start" sideOffset={8} avoidCollisions collisionPadding={12} onWheel={(e) => e.stopPropagation()}
                style={{
                  minWidth: 256, maxHeight: 'var(--radix-popover-content-available-height, calc(100vh - 24px))', overflowY: 'auto', padding: '6px', borderRadius: '10px',
                  border: `1px solid ${borderColor}`, background: isDark ? 'rgba(28, 27, 33, 0.96)' : 'rgba(250, 250, 252, 0.98)',
                  color: isDark ? '#ececf2' : '#1a1a22', boxShadow: '0 10px 28px rgba(14, 14, 20, 0.42)', zIndex: 9990,
                  backdropFilter: 'blur(12px)', display: 'flex', flexDirection: 'column', gap: 2, fontFamily: UI_FONT_FAMILY, outline: 'none',
                }}
              >
                {EXTRA_MENU_TOOLS.map((item) => {
                  const active = activeTool === item.type;
                  const hovered = hoveredMoreItem === item.type;
                  return (
                    <button
                      key={item.type} type="button" role="menuitem"
                      onMouseEnter={() => setHoveredMoreItem(item.type)} onMouseLeave={() => setHoveredMoreItem((prev) => (prev === item.type ? null : prev))}
                      onClick={() => { onSelectTool(item.type); setMoreOpen(false); }}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '7px 10px', borderRadius: '6px', border: 'none',
                        background: active ? activeBg : hovered ? hoverBg : 'transparent', color: active ? '#f6f6fa' : 'inherit', fontSize: 12.5, fontFamily: UI_FONT_FAMILY, cursor: 'pointer', whiteSpace: 'nowrap',
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>{renderToolIcon(item.type)}<span>{item.label}</span></span>
                      {item.shortcut && <span style={{ fontSize: 10, fontFamily: MONO_FONT_FAMILY, opacity: 0.65 }}>{item.shortcut}</span>}
                    </button>
                  );
                })}
                {extraActions && extraActions.length > 0 && (
                  <>
                    <div style={{ height: 1, background: borderColor, margin: '4px 0' }} />
                    {extraActions.map((act) => {
                      const hovered = hoveredMoreItem === act.id && !act.disabled;
                      return (
                        <button
                          key={act.id} type="button" role="menuitem" disabled={act.disabled}
                          onMouseEnter={() => setHoveredMoreItem(act.id)} onMouseLeave={() => setHoveredMoreItem((prev) => (prev === act.id ? null : prev))}
                          onClick={() => { act.onSelect(); setMoreOpen(false); }}
                          style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '7px 10px', borderRadius: '6px', border: 'none',
                            background: hovered ? (act.destructive ? destructiveHoverBg : hoverBg) : 'transparent', color: act.destructive ? '#ef4444' : 'inherit', opacity: act.disabled ? 0.45 : 1, fontSize: 12.5, fontFamily: UI_FONT_FAMILY, cursor: act.disabled ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap',
                          }}
                        >
                          <span>{act.label}</span>
                          {act.shortcut && <span style={{ fontSize: 10, fontFamily: MONO_FONT_FAMILY, opacity: 0.65 }}>{act.shortcut}</span>}
                        </button>
                      );
                    })}
                  </>
                )}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        </div>
        {(activeTool === 'select' || activeTool === 'hand') && (
          <div className="logyx-toolbox-hint" style={{ fontSize: 11, opacity: 0.55, fontFamily: UI_FONT_FAMILY, pointerEvents: 'none', display: 'flex', alignItems: 'center', gap: 4 }}>
            <span>To move canvas, hold</span>
            <kbd style={{ padding: '1px 5px', borderRadius: '4px', border: `1px solid ${borderColor}`, fontFamily: MONO_FONT_FAMILY, fontSize: 10 }}>Scroll wheel</kbd>
            <span>or</span>
            <kbd style={{ padding: '1px 5px', borderRadius: '4px', border: `1px solid ${borderColor}`, fontFamily: MONO_FONT_FAMILY, fontSize: 10 }}>Space</kbd>
            <span>while dragging, or use the hand tool</span>
          </div>
        )}
      </div>
    </Tooltip.Provider>
  );
}
