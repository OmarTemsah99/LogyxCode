import type { ToolType } from '@logyx/canvas-core';
import React, { useEffect } from 'react';

export interface ToolDefinition {
  readonly type: ToolType;
  readonly label: string;
  readonly shortcutKey: string;
  readonly numberBadge?: string;
}

export const EXCALIDRAW_TOOLS: readonly ToolDefinition[] = [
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

const KEY_TO_TOOL: Readonly<Record<string, ToolType>> = {
  h: 'hand',
  v: 'select',
  '1': 'select',
  r: 'rect',
  '2': 'rect',
  d: 'diamond',
  '3': 'diamond',
  o: 'ellipse',
  '4': 'ellipse',
  a: 'arrow',
  '5': 'arrow',
  l: 'line',
  '6': 'line',
  p: 'draw',
  '7': 'draw',
  t: 'text',
  '8': 'text',
  f: 'card',
  '9': 'card',
  b: 'container',
  '0': 'container',
  e: 'eraser',
};

const TOOL_SVG_PATHS: Readonly<Record<ToolType, readonly string[]>> = {
  hand: [
    'M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v0M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v6M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8',
    'M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15',
  ],
  select: ['m4 4 7.07 17 2.51-7.39L21 11.07z'],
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
};

function renderToolIcon(type: ToolType): React.ReactElement {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {TOOL_SVG_PATHS[type].map((d, idx) => (
        <path
          key={idx}
          d={d}
          strokeDasharray={type === 'container' && idx === 0 ? '4 3' : undefined}
        />
      ))}
    </svg>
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
}

function useToolboxShortcuts({
  onSelectTool,
  onToggleToolLock,
  onUndo,
  onRedo,
  onDeleteSelected,
}: Omit<ToolboxIslandProps, 'activeTool' | 'toolLocked'>): void {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) onRedo?.();
        else onUndo?.();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        onRedo?.();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        onDeleteSelected?.();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const lower = e.key.toLowerCase();
      if (lower === 'q') {
        e.preventDefault();
        onToggleToolLock();
        return;
      }
      const mapped = KEY_TO_TOOL[lower];
      if (mapped) {
        e.preventDefault();
        onSelectTool(mapped);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onSelectTool, onToggleToolLock, onUndo, onRedo, onDeleteSelected]);
}

export function ToolboxIsland(props: ToolboxIslandProps): React.ReactElement {
  const { activeTool, onSelectTool, toolLocked, onToggleToolLock } = props;
  useToolboxShortcuts(props);

  return (
    <div
      role="toolbar"
      aria-label="Canvas drawing tools"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        padding: '5px 8px',
        borderRadius: '12px',
        border: '1px solid rgba(148, 163, 184, 0.25)',
        background: 'rgba(15, 23, 42, 0.88)',
        color: '#f8fafc',
        boxShadow: '0 8px 30px rgba(0, 0, 0, 0.28)',
        backdropFilter: 'blur(12px)',
      }}
    >
      <button
        type="button"
        title="Keep selected tool active after drawing (Q)"
        aria-label="Lock selected tool (Q)"
        aria-pressed={toolLocked}
        onClick={onToggleToolLock}
        style={{
          position: 'relative',
          width: 36,
          height: 36,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: '8px',
          border: 'none',
          background: toolLocked ? 'rgba(97, 85, 245, 0.32)' : 'transparent',
          color: toolLocked ? '#a5b4fc' : '#cbd5e1',
          cursor: 'pointer',
        }}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
        <span style={{ position: 'absolute', right: 3, bottom: 2, fontSize: 9, opacity: 0.65 }}>Q</span>
      </button>

      <div style={{ width: 1, height: 22, background: 'rgba(148, 163, 184, 0.25)', margin: '0 2px' }} />

      {EXCALIDRAW_TOOLS.map((tool) => {
        const isActive = activeTool === tool.type;
        const badge = tool.numberBadge ?? tool.shortcutKey;
        return (
          <button
            key={tool.type}
            type="button"
            title={`${tool.label} — ${tool.shortcutKey}${tool.numberBadge ? ` or ${tool.numberBadge}` : ''}`}
            aria-label={tool.label}
            aria-pressed={isActive}
            onClick={() => onSelectTool(tool.type)}
            style={{
              position: 'relative',
              width: 36,
              height: 36,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '8px',
              border: 'none',
              background: isActive ? '#6155f5' : 'transparent',
              color: isActive ? '#ffffff' : '#e2e8f0',
              cursor: 'pointer',
            }}
          >
            {renderToolIcon(tool.type)}
            <span
              style={{
                position: 'absolute',
                right: 3,
                bottom: 2,
                fontSize: 9,
                lineHeight: 1,
                opacity: isActive ? 0.9 : 0.6,
                fontFamily: 'monospace',
              }}
            >
              {badge}
            </span>
          </button>
        );
      })}
    </div>
  );
}
