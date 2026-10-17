import { beforeAll, describe, expect, it } from '@jest/globals';
import {
  createCardElement,
  createContainerElement,
  createShapeElement,
  SceneStore,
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

function FeatureHarness(): React.ReactElement {
  const store = useMemo(
    () =>
      new SceneStore([
        createContainerElement({
          id: 'bubble-1',
          x: 20,
          y: 20,
          width: 400,
          height: 300,
          label: 'Bubble 1',
        }),
        createCardElement({
          id: 'fokera-inside',
          x: 50,
          y: 70,
          width: 200,
          height: 120,
          parentId: 'bubble-1',
          title: 'Inside Fokera',
          text: 'Unchanged on bubble resize',
        }),
        createShapeElement('rect', {
          id: 'square-1',
          x: 500,
          y: 100,
          width: 200,
          height: 120,
          label: '',
        }),
        createCardElement({
          id: 'card-a',
          x: 500,
          y: 300,
          width: 120,
          height: 80,
          title: 'Card A',
          text: '',
        }),
        createCardElement({
          id: 'card-b',
          x: 680,
          y: 340,
          width: 120,
          height: 80,
          title: 'Card B',
          text: '',
        }),
        createCardElement({
          id: 'card-c',
          x: 920,
          y: 380,
          width: 120,
          height: 80,
          title: 'Card C',
          text: '',
        }),
      ]),
    [],
  );
  const state = useSceneState(store);
  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [toolLocked, setToolLocked] = useState(false);

  const boundText = Array.from(state.elements.values()).find(
    (el) => el.type === 'text' && el.parentId === 'square-1',
  );

  return (
    <div>
      <div data-testid="selected-ids">{Array.from(state.selectedIds).sort().join(',')}</div>
      <div data-testid="fokera-inside-size">
        {`${state.elements.get('fokera-inside')?.width}x${state.elements.get('fokera-inside')?.height}`}
      </div>
      <div data-testid="bound-text-info">
        {boundText
          ? `${boundText.style.textAlign}:${boundText.width}:${boundText.style.fontSize}`
          : 'none'}
      </div>
      <div data-testid="card-b-pos">
        {`${state.elements.get('card-b')?.x},${state.elements.get('card-b')?.y}`}
      </div>
      <ToolboxIsland
        activeTool={activeTool}
        onSelectTool={setActiveTool}
        toolLocked={toolLocked}
        onToggleToolLock={() => setToolLocked((v) => !v)}
      />
      <CanvasView
        store={store}
        activeTool={activeTool}
        onToolChange={setActiveTool}
        toolLocked={toolLocked}
      />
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
  });

  it('should apply centered text inside a square and resize the bound text when the square resizes (while leaving Fokeras inside a bubble untouched)', () => {
    render(<FeatureHarness />);
    const canvas = screen.getByRole('application', { name: 'Thoughts Board Canvas' });
    const squareNode = canvas.querySelector('[data-element-id="square-1"]')!;

    // Select Text tool and click inside square-1 -> creates centered text bound to square-1
    fireEvent.click(screen.getByRole('button', { name: 'Text' }));
    fireEvent.pointerDown(squareNode, { clientX: 550, clientY: 140, button: 0 });
    fireEvent.pointerUp(canvas);
    expect(screen.getByTestId('bound-text-info').textContent).toBe('center:176:18');

    // Change Text Size to L (24px) and Text Align to Justify, then back to Center
    fireEvent.click(screen.getByRole('button', { name: 'Text size L' }));
    fireEvent.click(screen.getByRole('button', { name: 'Text align Justify' }));
    expect(screen.getByTestId('bound-text-info').textContent).toBe('justify:176:24');

    // Select square-1 and resize it -> bound text resizes with square-1
    fireEvent.pointerDown(squareNode, { clientX: 550, clientY: 140, button: 0 });
    fireEvent.pointerUp(canvas);
    const seSquare = screen.getByTestId('resize-handle-se-square-1');
    fireEvent.pointerDown(seSquare, { clientX: 700, clientY: 220, button: 0 });
    fireEvent.pointerMove(canvas, { clientX: 800, clientY: 280 });
    fireEvent.pointerUp(canvas);
    expect(screen.getByTestId('bound-text-info').textContent).toBe('justify:276:36');

    // Select bubble-1 and resize it -> fokera-inside size remains 200x120
    const bubbleNode = canvas.querySelector('[data-element-id="bubble-1"]')!;
    fireEvent.pointerDown(bubbleNode, { clientX: 40, clientY: 40, button: 0 });
    fireEvent.pointerUp(canvas);
    const seBubble = screen.getByTestId('resize-handle-se-bubble-1');
    fireEvent.pointerDown(seBubble, { clientX: 420, clientY: 320, button: 0 });
    fireEvent.pointerMove(canvas, { clientX: 520, clientY: 420 });
    fireEvent.pointerUp(canvas);
    expect(screen.getByTestId('fokera-inside-size').textContent).toBe('200x120');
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
  });

  it('should support multi-element Ctrl+C/Ctrl+V copy-paste, swipe-to-erase with custom cursor, unclipped icon tooltips, and More tools menu', () => {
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

    // Test Edges and Opacity controls in Excalidraw panel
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

    // Open More tools dropdown and activate Laser pointer -> laser dot cursor active immediately, moving shows laser dot & light trail
    fireEvent.click(screen.getByRole('button', { name: 'More tools' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Laser pointer/ }));
    expect(canvas.style.cursor).toContain('ff2e4c');
    fireEvent.pointerMove(canvas, { clientX: 200, clientY: 200 });
    expect(screen.getByTestId('laser-dot')).toBeDefined();
    fireEvent.pointerMove(canvas, { clientX: 260, clientY: 240 });
    expect(screen.getByTestId('laser-trail')).toBeDefined();
    fireEvent.pointerLeave(canvas);
  });
});

