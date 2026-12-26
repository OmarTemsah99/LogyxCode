import { beforeAll, describe, expect, it } from '@jest/globals';
import {
  createArrowElement,
  createCardElement,
  createContainerElement,
  SceneStore,
  type ArrowElement,
  type ToolType,
} from '@logyx/canvas-core';
import { fireEvent, render, screen } from '@testing-library/react';
import React, { useMemo, useState } from 'react';
import { CanvasView } from '../CanvasView.js';
import { ToolboxIsland } from '../ToolboxIsland.js';
import { useSceneState } from '../useSceneStore.js';

beforeAll(() => {
  if (typeof window !== 'undefined') {
    window.PointerEvent = MouseEvent as unknown as typeof PointerEvent;
  }
});

function TestHarness(): React.ReactElement {
  const store = useMemo(
    () =>
      new SceneStore([
        createContainerElement({
          id: 'parent-bubble',
          x: 40,
          y: 40,
          width: 500,
          height: 400,
          label: 'Main Bubble',
        }),
        createCardElement({
          id: 'child-card',
          x: 80,
          y: 100,
          width: 240,
          height: 150,
          parentId: 'parent-bubble',
          title: 'Nested Fokera',
          text: 'Inside main bubble',
        }),
        createCardElement({
          id: 'target-card',
          x: 640,
          y: 100,
          width: 240,
          height: 150,
          title: 'Target Fokera',
          text: 'Outside bubble',
        }),
        createArrowElement({
          id: 'arrow-1',
          x: 320,
          y: 175,
          points: [
            { x: 0, y: 0 },
            { x: 320, y: 0 },
          ],
          startBinding: { elementId: 'child-card', focus: 0, gap: 4 },
          endBinding: { elementId: 'target-card', focus: 0, gap: 4 },
        }),
        createArrowElement({
          id: 'arrow-free',
          x: 100,
          y: 520,
          points: [
            { x: 0, y: 0 },
            { x: 180, y: 40 },
          ],
        }),
      ]),
    [],
  );
  const state = useSceneState(store);
  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [toolLocked, setToolLocked] = useState(false);

  return (
    <div>
      <div data-testid="visible-count">{state.visibleElements.length}</div>
      <div data-testid="active-tool">{activeTool}</div>
      <div data-testid="target-pos">
        {`${state.elements.get('target-card')?.x},${state.elements.get('target-card')?.y}`}
      </div>
      <div data-testid="target-size">
        {`${state.elements.get('target-card')?.width}x${state.elements.get('target-card')?.height}`}
      </div>
      <div data-testid="target-stroke">
        {state.elements.get('target-card')?.style.stroke}
      </div>
      <div data-testid="target-fill">
        {state.elements.get('target-card')?.style.fill}
      </div>
      <div data-testid="target-stroke-style">
        {state.elements.get('target-card')?.style.strokeStyle}
      </div>
      <div data-testid="free-arrow-pos">
        {`${state.elements.get('arrow-free')?.x},${state.elements.get('arrow-free')?.y}`}
      </div>
      <div data-testid="arrow-curve">
        {JSON.stringify(
          (state.elements.get('arrow-1') as ArrowElement | undefined)?.controlPoint ?? null,
        )}
      </div>
      <div data-testid="arrow-end-binding">
        {JSON.stringify(
          (state.elements.get('arrow-1') as ArrowElement | undefined)?.endBinding ?? null,
        )}
      </div>
      <ToolboxIsland
        activeTool={activeTool}
        onSelectTool={setActiveTool}
        toolLocked={toolLocked}
        onToggleToolLock={() => setToolLocked((v) => !v)}
        onUndo={() => store.stepHistory('undo')}
        onRedo={() => store.stepHistory('redo')}
        onDeleteSelected={() => store.deleteElements(Array.from(state.selectedIds))}
      />
      <CanvasView
        store={store}
        activeTool={activeTool}
        onToolChange={setActiveTool}
        toolLocked={toolLocked}
        collaborators={[
          {
            userId: 'collab-alice',
            name: 'Alice',
            color: '#f43f5e',
            cursor: { x: 300, y: 220 },
            selectedIds: ['target-card', 'arrow-1', 'non-existent'],
            updatedAt: Date.now(),
          },
        ]}
      />
    </div>
  );
}

describe('@logyx/canvas-react hand-drawn style, 4-side bindings, 3 arrow handles, resize, hex color, and movable arrows', () => {
  it('should render stacked deck on collapsed bubble, move standalone arrows, and undo a multi-frame move in a single Ctrl+Z', () => {
    render(<TestHarness />);
    expect(screen.getByTestId('visible-count').textContent).toBe('5');
    expect(screen.getByRole('status').textContent).toContain('Tool select. 5 visible items.');

    // Tab cycles selection forward and Shift+Tab cycles backward
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(screen.getByRole('status').textContent).toContain('Selected container: Main Bubble (expanded)');
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(screen.getByRole('status').textContent).toContain('Selected arrow: arrow');
    fireEvent.keyDown(window, { key: 'Enter' });

    expect(screen.getByTestId('collaborator-cursor-collab-alice')).toBeDefined();
    expect(screen.getByTestId('collaborator-selection-collab-alice-target-card')).toBeDefined();

    // Collapse parent bubble -> renders stacked deck SVG path and single-line + Expand button
    fireEvent.click(screen.getByRole('button', { name: 'Collapse Main Bubble' }));
    expect(screen.getByTestId('visible-count').textContent).toBe('4');
    expect(screen.getByTestId('collapsed-deck-parent-bubble')).toBeDefined();
    const expandBtn = screen.getByRole('button', { name: 'Expand Main Bubble' });
    expect((expandBtn as HTMLElement).style.whiteSpace).toBe('nowrap');

    // Expand back
    fireEvent.click(expandBtn);
    expect(screen.getByTestId('visible-count').textContent).toBe('5');

    // Move standalone arrow by dragging its body
    const canvas = screen.getByRole('application', { name: 'Thoughts Board Canvas' });
    const freeArrowGroup = canvas.querySelector('[data-arrow-id="arrow-free"] path')!;
    fireEvent.pointerDown(freeArrowGroup, { clientX: 150, clientY: 530 });
    fireEvent.pointerMove(canvas, { clientX: 250, clientY: 580 });
    fireEvent.pointerUp(canvas);
    expect(screen.getByTestId('free-arrow-pos').textContent).toBe('200,570');

    // Multi-frame drag on target-card (4 pointerMove events)
    const targetNode = screen.getByText('Target Fokera').closest('[data-element-id="target-card"]')!;
    fireEvent.pointerDown(targetNode, { clientX: 700, clientY: 150 });
    fireEvent.pointerMove(canvas, { clientX: 720, clientY: 160 });
    fireEvent.pointerMove(canvas, { clientX: 750, clientY: 180 });
    fireEvent.pointerMove(canvas, { clientX: 790, clientY: 200 });
    fireEvent.pointerMove(canvas, { clientX: 820, clientY: 220 });
    fireEvent.pointerUp(canvas);
    expect(screen.getByTestId('target-pos').textContent).toBe('760,170');

    // Single Ctrl+Z undoes the entire 4-step drag back to 640,100
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(screen.getByTestId('target-pos').textContent).toBe('640,100');
  });

  it('should support stroke & fill hex color input, 4-corner resize, 3 arrow handles, and connecting to any chosen side (top/right/bottom/left)', () => {
    render(<TestHarness />);
    const canvas = screen.getByRole('application', { name: 'Thoughts Board Canvas' });

    const targetNode = screen.getByText('Target Fokera').closest('[data-element-id="target-card"]')!;
    fireEvent.pointerDown(targetNode, { clientX: 700, clientY: 150 });
    fireEvent.pointerUp(canvas);

    // Hover Rectangle button in ToolboxIsland -> renders instant tooltip with shortcut kbd badges
    const rectBtn = screen.getByRole('button', { name: 'Rectangle' });
    fireEvent.mouseEnter(rectBtn.parentElement!);
    expect(screen.getByRole('tooltip').textContent).toContain('Rectangle');
    fireEvent.mouseLeave(rectBtn.parentElement!);

    // Resize via SE handle
    const seHandle = screen.getByTestId('resize-handle-se-target-card');
    fireEvent.pointerDown(seHandle, { clientX: 880, clientY: 250 });
    fireEvent.pointerMove(canvas, { clientX: 940, clientY: 300 });
    fireEvent.pointerUp(canvas);
    expect(screen.getByTestId('target-size').textContent).toBe('300x200');

    // Change stroke & fill color via Custom Hex inputs in StyleIsland
    const hexInput = screen.getByLabelText('Custom stroke hex');
    fireEvent.change(hexInput, { target: { value: '#ff6600' } });
    expect(screen.getByTestId('target-stroke').textContent).toBe('#ff6600');

    const fillPicker = screen.getByLabelText('Fill color picker');
    fireEvent.change(fillPicker, { target: { value: '#ef4444' } });
    expect(screen.getByTestId('target-fill').textContent).toBe('#ef4444');
    expect((fillPicker as HTMLInputElement).value).toBe('#ef4444');

    // Drag end handle of arrow-1 specifically onto the BOTTOM side of parent-bubble (290, 440)
    const endHandle = screen.getByTestId('arrow-end-handle-arrow-1');
    fireEvent.pointerDown(endHandle, { clientX: 640, clientY: 200 });
    fireEvent.pointerMove(canvas, { clientX: 290, clientY: 438 });
    fireEvent.pointerUp(canvas);
    expect(screen.getByTestId('arrow-end-binding').textContent).toContain('"elementId":"parent-bubble"');
    expect(screen.getByTestId('arrow-end-binding').textContent).toContain('"side":"bottom"');
  });

  it('should keep Freehand Draw active across multiple strokes (like writing T) and support dashed lines, z-order tooltips, canvas bg, and snap-to-grid', () => {
    render(<TestHarness />);
    const canvas = screen.getByRole('application', { name: 'Thoughts Board Canvas' });

    // Select Freehand Draw tool ('P' / '7')
    fireEvent.click(screen.getByRole('button', { name: 'Draw (freehand)' }));
    expect(screen.getByTestId('active-tool').textContent).toBe('draw');

    // Stroke 1: vertical bar of 'T'
    fireEvent.pointerDown(canvas, { clientX: 400, clientY: 500 });
    fireEvent.pointerMove(canvas, { clientX: 400, clientY: 560 });
    fireEvent.pointerUp(canvas);
    expect(screen.getByTestId('active-tool').textContent).toBe('draw');
    expect(screen.getByTestId('visible-count').textContent).toBe('6');

    // Stroke 2: horizontal bar of 'T' without re-selecting the tool
    fireEvent.pointerDown(canvas, { clientX: 370, clientY: 500 });
    fireEvent.pointerMove(canvas, { clientX: 430, clientY: 500 });
    fireEvent.pointerUp(canvas);
    expect(screen.getByTestId('active-tool').textContent).toBe('draw');
    expect(screen.getByTestId('visible-count').textContent).toBe('7');

    // Switch back to Select tool, select target-card, set Dashed stroke style and hover/click Send to Back
    fireEvent.click(screen.getByRole('button', { name: 'Selection' }));

    const targetNode = screen.getByText('Target Fokera').closest('[data-element-id="target-card"]')!;
    fireEvent.pointerDown(targetNode, { clientX: 700, clientY: 150 });
    fireEvent.pointerUp(canvas);

    fireEvent.click(screen.getByRole('button', { name: 'Stroke style Dashed' }));
    expect(screen.getByTestId('target-stroke-style').textContent).toBe('dashed');

    const sendBackBtn = screen.getByRole('button', { name: 'Send to Back' });
    fireEvent.mouseEnter(sendBackBtn.parentElement!);
    expect(screen.getByRole('tooltip').textContent).toBe('Send to Back');
    fireEvent.click(sendBackBtn);
    fireEvent.mouseLeave(sendBackBtn.parentElement!);

    // Canvas background, grid mode, theme toggle, and snap-to-grid controls
    expect(canvas.getAttribute('data-canvas-theme')).toBe('dark');
    const arrowPath = canvas.querySelector('[data-arrow-id="arrow-1"] path[stroke="#f8fafc"]');
    expect(arrowPath).not.toBeNull();
    const bubbleStroke = canvas.querySelector('[data-element-id="parent-bubble"] path[stroke="#10b981"]');
    expect(bubbleStroke).not.toBeNull();

    // Toggle theme from Dark -> Light: arrows & elements switch from white (#f8fafc) to black (#1e293b), while green bubble stays #10b981
    fireEvent.click(screen.getByRole('button', { name: 'Toggle canvas theme' }));
    expect(canvas.getAttribute('data-canvas-theme')).toBe('light');
    expect(canvas.querySelector('[data-arrow-id="arrow-1"] path[stroke="#1e293b"]')).not.toBeNull();
    expect(canvas.querySelector('[data-element-id="parent-bubble"] path[stroke="#10b981"]')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Canvas background Parchment' }));
    expect((canvas as HTMLElement).style.backgroundColor).toBe('rgb(247, 243, 235)');
    fireEvent.click(screen.getByRole('button', { name: 'Grid lines' }));
    fireEvent.click(screen.getByRole('button', { name: 'Toggle snap to grid' }));

    // Move target-card with Snap to Grid active (13px raw delta -> snaps to 20px grid)
    fireEvent.pointerDown(targetNode, { clientX: 703, clientY: 148 });
    fireEvent.pointerMove(canvas, { clientX: 722, clientY: 169 });
    fireEvent.pointerUp(canvas);
    expect(screen.getByTestId('target-pos').textContent).toBe('660,120');
  });

  it('coalesces keystrokes during node text edit into one undo step and renders collaborator cursor chat bubble', () => {
    const store = new SceneStore([
      createCardElement({
        id: 'card-edit',
        x: 40,
        y: 40,
        title: 'Original',
        text: 'Body',
      }),
    ]);

    function ChatAndUndoHarness(): React.ReactElement {
      const [tool, setTool] = useState<ToolType>('select');
      const [chatOpen, setChatOpen] = useState(false);
      const state = useSceneState(store);
      const card = state.elements.get('card-edit') as { title?: string } | undefined;
      return (
        <div>
          <div data-testid="card-title">{card?.title}</div>
          <div data-testid="can-undo">{String(state.canUndo)}</div>
          <ToolboxIsland
            activeTool={tool}
            onSelectTool={setTool}
            toolLocked={false}
            onToggleToolLock={() => undefined}
            cursorChatActive={chatOpen}
            onToggleCursorChat={() => setChatOpen((v) => !v)}
            onUndo={() => store.stepHistory('undo')}
          />
          <CanvasView
            store={store}
            activeTool={tool}
            onToolChange={setTool}
            cursorChatOpen={chatOpen}
            onCursorChatOpenChange={setChatOpen}
            onCursorChatChange={() => undefined}
            collaborators={[
              {
                userId: 'bob',
                name: 'Bob',
                color: '#8b5cf6',
                cursor: { x: 100, y: 120 },
                selectedIds: [],
                chatMessage: 'Checking this idea',
                updatedAt: Date.now(),
              },
            ]}
          />
        </div>
      );
    }

    const { container } = render(<ChatAndUndoHarness />);
    expect(screen.getByTestId('collaborator-chat-bob').textContent).toContain('Checking this idea');

    // Double-click to edit existing card title, type multiple keystrokes, blur -> ONE undo step
    const cardEl = container.querySelector('[data-element-id="card-edit"]')!;
    fireEvent.doubleClick(cardEl);
    const titleInput = screen.getByLabelText('Edit card title') as HTMLTextAreaElement;
    fireEvent.change(titleInput, { target: { value: 'Updated 1' } });
    fireEvent.change(titleInput, { target: { value: 'Updated 12' } });
    fireEvent.change(titleInput, { target: { value: 'Updated 123' } });
    expect(screen.getByTestId('can-undo').textContent).toBe('false');
    fireEvent.blur(titleInput);
    expect(screen.getByTestId('can-undo').textContent).toBe('true');
    expect(screen.getByTestId('card-title').textContent).toBe('Updated 123');

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(screen.getByTestId('card-title').textContent).toBe('Original');
    expect(screen.getByTestId('can-undo').textContent).toBe('false');
  });
});


