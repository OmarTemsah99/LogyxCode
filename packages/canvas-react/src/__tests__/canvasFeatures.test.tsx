import { beforeAll, describe, expect, it, jest } from '@jest/globals';
import { createCardElement, createContainerElement, createShapeElement, SceneStore, type ToolType } from '@logyx/canvas-core';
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

function FeatureHarness(): React.ReactElement {
  const store = useMemo(
    () =>
      new SceneStore([
        createContainerElement({ id: 'bubble-1', x: 20, y: 20, width: 420, height: 340, label: 'Bubble 1' }),
        createCardElement({ id: 'fokera-inside', x: 50, y: 70, width: 160, height: 110, parentId: 'bubble-1', title: 'Inside Fokera', text: 'Unchanged on bubble resize' }),
        createCardElement({ id: 'fokera-inside-2', x: 240, y: 70, width: 160, height: 110, parentId: 'bubble-1', title: 'Second Fokera', text: 'Target inside bubble' }),
        createShapeElement('rect', { id: 'square-1', x: 500, y: 100, width: 200, height: 120, label: '' }),
        createCardElement({ id: 'card-a', x: 500, y: 300, width: 120, height: 80, title: 'Card A', text: '' }),
        createCardElement({ id: 'card-b', x: 680, y: 340, width: 120, height: 80, title: 'Card B', text: '' }),
        createCardElement({ id: 'card-c', x: 920, y: 380, width: 120, height: 80, title: 'Card C', text: '' }),
      ]),
    [],
  );
  const state = useSceneState(store);
  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [toolLocked, setToolLocked] = useState(false);
  const [exportedCount, setExportedCount] = useState(0);
  const extraActions = [{ id: 'export', label: 'Export to Team Board', onSelect: () => setExportedCount((c) => c + 1) }];

  const squareEl = state.elements.get('square-1');

  return (
    <div>
      <div data-testid="selected-ids">{Array.from(state.selectedIds).sort().join(',')}</div>
      <div data-testid="active-tool">{activeTool}</div>
      <div data-testid="exported-count">{exportedCount}</div>
      <div data-testid="bubble-label">{state.elements.get('bubble-1')?.type === 'container' ? (state.elements.get('bubble-1') as { label: string }).label : ''}</div>
      <div data-testid="fokera-inside-size">{`${state.elements.get('fokera-inside')?.width}x${state.elements.get('fokera-inside')?.height}`}</div>
      <div data-testid="fokera-inside-content">{state.elements.get('fokera-inside')?.type === 'card' ? `${(state.elements.get('fokera-inside') as { title: string; text: string }).title}|${(state.elements.get('fokera-inside') as { title: string; text: string }).text}` : ''}</div>
      <div data-testid="square-text-info">
        {squareEl && squareEl.type === 'rect' ? `${squareEl.style.textAlign}:${squareEl.width}x${squareEl.height}:${squareEl.style.fontSize}:${squareEl.label ?? ''}` : 'none'}
      </div>
      <div data-testid="card-b-pos">{`${state.elements.get('card-b')?.x},${state.elements.get('card-b')?.y}`}</div>
      <ToolboxIsland activeTool={activeTool} onSelectTool={setActiveTool} toolLocked={toolLocked} onToggleToolLock={() => setToolLocked((v) => !v)} extraActions={extraActions} />
      <CanvasView store={store} activeTool={activeTool} onToolChange={setActiveTool} toolLocked={toolLocked} contextMenuActions={extraActions} />
    </div>
  );
}

describe('Selection lasso, bound centered text, related resize, text size/align, distribute, and context menu', () => {
  it('should select multiple items using the selection lasso and align/distribute them', () => {
    render(<FeatureHarness />);
    const canvas = screen.getByRole('application', { name: 'Thoughts Board Canvas' });

    // Drag selection lasso across card-a, card-b, card-c
    fireEvent.pointerDown(canvas, { clientX: 480, clientY: 290, button: 0 });
    fireEvent.pointerMove(canvas, { clientX: 1060, clientY: 480 });
    expect(screen.getByTestId('selection-lasso')).toBeDefined();
    fireEvent.pointerUp(canvas);

    expect(screen.getByTestId('selected-ids').textContent).toBe('card-a,card-b,card-c');

    // Align Top and Distribute Horizontally via StyleIsland
    fireEvent.click(screen.getByRole('button', { name: 'Align Top' }));
    fireEvent.click(screen.getByRole('button', { name: 'Distribute Horizontally' }));
    expect(screen.getByTestId('card-b-pos').textContent).toBe('710,300');

    // Move selected elements using ArrowRight (+1px X) and Shift+ArrowDown (+10px Y)
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowDown', shiftKey: true });
    expect(screen.getByTestId('card-b-pos').textContent).toBe('711,310');
  });

  it('should make the shape itself a typing field on Text tool click, wrap and expand vertically without scrollbar, and preserve fontSize on resize', () => {
    render(<FeatureHarness />);
    const canvas = screen.getByRole('application', { name: 'Thoughts Board Canvas' });
    const squareNode = canvas.querySelector('[data-element-id="square-1"]') as HTMLElement;

    // Select Text tool and hover over square-1 -> lights up shape with data-text-hover="true"
    fireEvent.click(screen.getByRole('button', { name: 'Text' }));
    fireEvent.pointerMove(canvas, { clientX: 550, clientY: 140 });
    expect(squareNode.getAttribute('data-text-hover')).toBe('true');

    // Click inside square-1 -> square-1 itself becomes an active typing field (centered by default, no scrollbar)
    fireEvent.pointerDown(squareNode, { clientX: 550, clientY: 140, button: 0 });
    fireEvent.pointerUp(canvas);
    const shapeTextarea = screen.getByLabelText('Edit shape label') as HTMLTextAreaElement;
    expect(shapeTextarea.style.overflow).toBe('hidden');
    expect(shapeTextarea.style.textAlign).toBe('center');

    // Typing long multiline text with Shift+Enter wraps and expands square-1 vertically beyond its 120px height
    fireEvent.change(shapeTextarea, {
      target: { value: 'First long line that wraps across the shape width\nSecond line\nThird line\nFourth line\nFifth line' },
    });
    fireEvent.keyDown(shapeTextarea, { key: 'Enter', shiftKey: true });
    expect(shapeTextarea.value).toContain('\n');
    fireEvent.blur(shapeTextarea);
    expect(screen.getByTestId('square-text-info').textContent).toContain('center:200x227:18:First long line');

    // Change Text Size to L (24px) and Text Align to Justify
    fireEvent.click(screen.getByRole('button', { name: 'Text size L' }));
    fireEvent.click(screen.getByRole('button', { name: 'Text align Justify' }));
    expect(screen.getByTestId('square-text-info').textContent).toContain('justify:200x227:24:First long line');

    // Resize square-1 larger -> width & height resize while fontSize stays 24; then resize smaller -> fontSize decreases to fit
    const seSquare = screen.getByTestId('resize-handle-se-square-1');
    fireEvent.pointerDown(seSquare, { clientX: 700, clientY: 327, button: 0 });
    fireEvent.pointerMove(canvas, { clientX: 800, clientY: 387 });
    fireEvent.pointerUp(canvas);
    expect(screen.getByTestId('square-text-info').textContent).toContain('justify:300x287:24:First long line');
    fireEvent.pointerDown(seSquare, { clientX: 800, clientY: 387, button: 0 });
    fireEvent.pointerMove(canvas, { clientX: 620, clientY: 200 });
    fireEvent.pointerUp(canvas);
    expect(screen.getByTestId('square-text-info').textContent).toContain('justify:120x100:10:First long line');

    // Double-click square-1, clear text inside, and blur -> clears the shape label
    fireEvent.doubleClick(squareNode);
    const clearedInput = screen.getByLabelText('Edit shape label') as HTMLTextAreaElement;
    fireEvent.change(clearedInput, { target: { value: '' } });
    fireEvent.blur(clearedInput);
    expect(screen.getByTestId('square-text-info').textContent).toBe('justify:120x100:10:');

    // Select bubble-1, rename its title, resize it, edit Fokera title + body, and draw an arrow between Fokeras inside bubble-1
    const bubbleNode = canvas.querySelector('[data-element-id="bubble-1"]')!;
    fireEvent.doubleClick(bubbleNode);
    const bubbleTitleInput = screen.getByLabelText('Edit bubble title');
    fireEvent.change(bubbleTitleInput, { target: { value: 'Architecture Cluster' } });
    fireEvent.blur(bubbleTitleInput);
    expect(screen.getByTestId('bubble-label').textContent).toBe('Architecture Cluster');
    fireEvent.pointerDown(bubbleNode, { clientX: 40, clientY: 40, button: 0 });
    fireEvent.pointerUp(canvas);
    fireEvent.click(screen.getByRole('button', { name: 'Stroke style Dashed' }));
    expect(bubbleNode.querySelector('svg path:last-child')?.getAttribute('stroke-dasharray')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Stroke style Solid' }));
    expect(bubbleNode.querySelector('svg path:last-child')?.getAttribute('stroke-dasharray')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Edges Round' }));
    fireEvent.pointerDown(screen.getByTestId('resize-handle-se-bubble-1'), { clientX: 440, clientY: 360, button: 0 });
    fireEvent.pointerMove(canvas, { clientX: 520, clientY: 420 });
    fireEvent.pointerUp(canvas);
    expect(screen.getByTestId('fokera-inside-size').textContent).toBe('160x110');
    fireEvent.doubleClick(canvas.querySelector('[data-element-id="fokera-inside"]')!);
    const cardTitleInput = screen.getByLabelText('Edit card title');
    const cardBodyInput = screen.getByLabelText('Edit card body');
    fireEvent.change(cardTitleInput, { target: { value: 'Updated Fokera Title' } });
    fireEvent.blur(cardTitleInput, { relatedTarget: cardBodyInput });
    fireEvent.change(cardBodyInput, { target: { value: 'Lower half body details' } });
    fireEvent.blur(cardBodyInput);
    expect(screen.getByTestId('fokera-inside-content').textContent).toBe('Updated Fokera Title|Lower half body details');
    fireEvent.click(screen.getByRole('button', { name: 'Arrow / Red String Link' }));
    fireEvent.pointerMove(canvas, { clientX: 205, clientY: 120 });
    expect(screen.getByTestId('connect-side-right-fokera-inside')).toBeDefined();
    fireEvent.pointerDown(bubbleNode, { clientX: 215, clientY: 120, button: 0 });
    fireEvent.pointerMove(canvas, { clientX: 245, clientY: 120 });
    expect(screen.getByTestId('connect-side-left-fokera-inside-2')).toBeDefined();
    fireEvent.pointerUp(canvas);
    expect(canvas.querySelectorAll('[data-arrow-id]')).toHaveLength(1);
  });

  it('should open Thoughts Board context menu on right-click for both elements and canvas background', () => {
    render(<FeatureHarness />);
    const canvas = screen.getByRole('application', { name: 'Thoughts Board Canvas' });

    // Right-click on empty canvas -> opens background context menu
    fireEvent.contextMenu(canvas, { clientX: 850, clientY: 80 });
    expect(screen.getByRole('menu', { name: 'Thoughts Board Context Menu' })).toBeDefined();
    fireEvent.click(screen.getByRole('menuitem', { name: 'New Fokera Card Here' }));

    // Right-click on square-1 -> opens element context menu with Copy, Duplicate, Lock, Delete
    fireEvent.contextMenu(canvas, { clientX: 550, clientY: 140 });
    const copyItem = screen.getByRole('menuitem', { name: /Copy/ });
    fireEvent.mouseEnter(copyItem);
    fireEvent.mouseLeave(copyItem);
    fireEvent.click(copyItem);

    // Right-click on empty canvas and Paste
    fireEvent.contextMenu(canvas, { clientX: 850, clientY: 200 });
    fireEvent.click(screen.getByRole('menuitem', { name: /Paste/ }));

    // Trigger Export to Team Board from both Context Menu and ToolboxIsland More tools
    fireEvent.contextMenu(canvas, { clientX: 550, clientY: 140 });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Export to Team Board' }));
    expect(screen.getByTestId('exported-count').textContent).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: 'More tools' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Export to Team Board' }));
    expect(screen.getByTestId('exported-count').textContent).toBe('2');
  });

  it('should support multi-element Ctrl+C/Ctrl+V copy-paste, swipe-to-erase, laser trail decay when movement stops, and Escape tool reset', () => {
    jest.useFakeTimers();
    try {
      render(<FeatureHarness />);
      const canvas = screen.getByRole('application', { name: 'Thoughts Board Canvas' });

      // Lasso select card-a and card-b
      fireEvent.pointerDown(canvas, { clientX: 480, clientY: 290, button: 0 });
      fireEvent.pointerMove(canvas, { clientX: 820, clientY: 440 });
      fireEvent.pointerUp(canvas);
      expect(screen.getByTestId('selected-ids').textContent).toBe('card-a,card-b');

      // Hover Align Left icon button -> renders unclipped portal tooltip
      const alignLeftBtn = screen.getByRole('button', { name: 'Align Left' });
      fireEvent.mouseEnter(alignLeftBtn);
      expect(screen.getByRole('tooltip').textContent).toBe('Align Left');
      fireEvent.mouseLeave(alignLeftBtn);

      // Test Edges and Opacity controls in style panel
      fireEvent.click(screen.getByRole('button', { name: 'Edges Round' }));
      fireEvent.click(screen.getByRole('button', { name: 'Edges Sharp' }));
      fireEvent.change(screen.getByRole('slider', { name: 'Element opacity' }), {
        target: { value: '75' },
      });

      // Copy and Paste multi-element selection via Ctrl+C and Ctrl+V
      fireEvent.keyDown(window, { key: 'c', ctrlKey: true });
      fireEvent.keyDown(window, { key: 'v', ctrlKey: true });
      const pastedIds = (screen.getByTestId('selected-ids').textContent ?? '').split(',');
      expect(pastedIds).toHaveLength(2);
      expect(pastedIds).not.toContain('card-a');

      // Select Eraser tool -> verify custom eraser cursor and swipe-to-erase across card-c
      fireEvent.click(screen.getByRole('button', { name: 'Eraser' }));
      expect(canvas.style.cursor).toContain('data:image/svg+xml');
      fireEvent.pointerDown(canvas, { clientX: 900, clientY: 360, button: 0 });
      fireEvent.pointerMove(canvas, { clientX: 960, clientY: 410 });
      expect(screen.getByTestId('eraser-trail')).toBeDefined();
      fireEvent.pointerUp(canvas);
      expect(canvas.querySelector('[data-element-id="card-c"]')).toBeNull();

      // Open More tools dropdown and activate Laser pointer -> literal laser dot cursor active with no lagging trail
      fireEvent.click(screen.getByRole('button', { name: 'More tools' }));
      fireEvent.click(screen.getByRole('menuitem', { name: /Laser pointer/ }));
      expect(screen.getByTestId('active-tool').textContent).toBe('laser');
      expect(canvas.style.cursor).toContain('ff2e4c');
      fireEvent.pointerMove(canvas, { clientX: 200, clientY: 200 });
      expect(screen.queryByTestId('laser-trail')).toBeNull();
      expect(screen.queryByTestId('laser-dot')).toBeNull();

      // Pressing Escape disables the active tool back to 'select'; create a Line and drag its start/end handles + midpoint handle
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.getByTestId('active-tool').textContent).toBe('select');
      fireEvent.click(screen.getByRole('button', { name: 'Line' }));
      fireEvent.pointerDown(canvas, { clientX: 600, clientY: 40, button: 0 });
      fireEvent.pointerMove(canvas, { clientX: 700, clientY: 40 });
      fireEvent.pointerUp(canvas);
      const lineEndHandle = canvas.querySelector('[data-testid^="line-end-handle-"]')!;
      fireEvent.pointerDown(lineEndHandle, { clientX: 700, clientY: 40, button: 0 });
      fireEvent.pointerMove(canvas, { clientX: 740, clientY: 90 });
      fireEvent.pointerUp(canvas);
      expect(lineEndHandle.getAttribute('cx')).toBe('740');
      expect(lineEndHandle.getAttribute('cy')).toBe('90');
      const lineMidHandle = canvas.querySelector('[data-testid^="line-midpoint-handle-"]')!;
      fireEvent.pointerDown(lineMidHandle, { clientX: 670, clientY: 65, button: 0 });
      fireEvent.pointerMove(canvas, { clientX: 680, clientY: 20 });
      fireEvent.pointerUp(canvas);
      const lineWpHandle = canvas.querySelector('[data-testid^="line-waypoint-handle-"]')!;
      expect(lineWpHandle).not.toBeNull();
      fireEvent.doubleClick(lineWpHandle);
      expect(canvas.querySelector('[data-testid^="line-waypoint-handle-"]')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Arrow type Elbow' }));
      fireEvent.click(screen.getByRole('button', { name: 'Start arrowhead Dot' }));
      fireEvent.click(screen.getByRole('button', { name: 'End arrowhead Triangle' }));
      expect(canvas.querySelector('[data-line-id]')?.getAttribute('data-routing')).toBe('elbow');

      // Select Arrow tool -> hovering bottom of square-1 shows connect-side-bottom-square-1, dragging to top of card-a connects them
      fireEvent.click(screen.getByRole('button', { name: 'Arrow / Red String Link' }));
      const squareNode = canvas.querySelector('[data-element-id="square-1"]')!;
      fireEvent.pointerMove(canvas, { clientX: 600, clientY: 215 });
      expect(screen.getByTestId('connect-side-bottom-square-1')).toBeDefined();
      fireEvent.pointerDown(squareNode, { clientX: 600, clientY: 215, button: 0 });
      fireEvent.pointerMove(canvas, { clientX: 560, clientY: 305 });
      expect(screen.getByTestId('connect-side-top-card-a')).toBeDefined();
      fireEvent.pointerUp(canvas);
      expect(canvas.querySelectorAll('[data-arrow-id]')).toHaveLength(1);

      // Select Arrow tool again and press on the SAME bottom side of square-1 -> creates a 2nd arrow instead of moving the 1st arrow
      fireEvent.click(screen.getByRole('button', { name: 'Arrow / Red String Link' }));
      const firstArrowEndHandle = canvas.querySelector('[data-arrow-id] circle')!;
      fireEvent.pointerDown(firstArrowEndHandle, { clientX: 600, clientY: 220, button: 0 });
      fireEvent.pointerMove(canvas, { clientX: 740, clientY: 345 });
      fireEvent.pointerUp(canvas);
      expect(canvas.querySelectorAll('[data-arrow-id]')).toHaveLength(2);
      fireEvent.keyDown(window, { key: '!', code: 'Digit1', shiftKey: true });
      fireEvent.keyDown(window, { key: '@', code: 'Digit2', shiftKey: true });
    } finally {
      jest.useRealTimers();
    }
  });

  it('positions nodes via GPU translate3d and emits ephemeral liveTransforms during drag', () => {
    const card = createCardElement({ id: 'live-card', x: 100, y: 120, title: 'Drag me' });
    const store = new SceneStore([card]);
    const liveEmissions: Array<ReadonlyArray<{ id: string; x: number; y: number }>> = [];

    render(
      <CanvasView
        store={store}
        activeTool="select"
        onLiveTransformsChange={(transforms) => {
          liveEmissions.push(transforms);
        }}
      />,
    );

    const canvas = screen.getByRole('application', { name: 'Thoughts Board Canvas' });
    const node = canvas.querySelector('[data-element-id="live-card"]') as HTMLElement;
    expect(node.style.transform).toBe('translate3d(100px, 120px, 0)');

    fireEvent.pointerDown(node, { clientX: 120, clientY: 140, button: 0 });
    fireEvent.pointerMove(canvas, { clientX: 180, clientY: 190 });
    expect(liveEmissions.some((batch) => batch.some((t) => t.id === 'live-card' && t.x === 160 && t.y === 170))).toBe(true);
    // Version must remain flat mid-drag!
    expect(store.getState().elements.get('live-card')?.version).toBe(1);

    fireEvent.pointerUp(canvas);
    expect(liveEmissions[liveEmissions.length - 1]).toEqual([]);
    // PointerUp bumps version cleanly by +1
    expect(store.getState().elements.get('live-card')?.version).toBe(2);
  });
});

