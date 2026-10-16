import { describe, expect, it } from '@jest/globals';
import {
  createArrowElement,
  createCardElement,
  createContainerElement,
  SceneStore,
  type ArrowElement,
  type ToolType,
} from '@logyx/canvas-core';
import { fireEvent, render, screen } from '@testing-library/react';
import React, { useState } from 'react';
import { CanvasView } from '../CanvasView.js';
import { ToolboxIsland } from '../ToolboxIsland.js';
import {
  useCamera,
  useHistoryControls,
  useSelectedIds,
  useVisibleElements,
} from '../useSceneStore.js';

if (typeof window !== 'undefined' && typeof window.PointerEvent === 'undefined') {
  window.PointerEvent = MouseEvent as unknown as typeof PointerEvent;
}

function TestHarness({ store }: { readonly store: SceneStore }): React.ReactElement {
  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [toolLocked, setToolLocked] = useState(false);
  const visible = useVisibleElements(store);
  const selectedIds = useSelectedIds(store);
  const camera = useCamera(store);
  const history = useHistoryControls(store);

  return (
    <div>
      <div data-testid="visible-count">{visible.length}</div>
      <div data-testid="selected-count">{selectedIds.size}</div>
      <div data-testid="camera-zoom">{camera.zoom}</div>
      <div data-testid="active-tool">{activeTool}</div>
      <ToolboxIsland
        activeTool={activeTool}
        onSelectTool={setActiveTool}
        toolLocked={toolLocked}
        onToggleToolLock={() => setToolLocked((v) => !v)}
        onUndo={() => history.undo()}
        onRedo={() => history.redo()}
        onDeleteSelected={() => store.deleteElements(Array.from(selectedIds))}
      />
      <button type="button" onClick={history.undo} disabled={!history.canUndo}>
        Undo
      </button>
      <button type="button" onClick={history.redo} disabled={!history.canRedo}>
        Redo
      </button>
      <div style={{ width: 800, height: 600 }}>
        <CanvasView
          store={store}
          activeTool={activeTool}
          onToolChange={setActiveTool}
          toolLocked={toolLocked}
        />
      </div>
    </div>
  );
}

describe('@logyx/canvas-react ToolboxIsland, hand-drawn shapes, links, and curve handle', () => {
  it('should render visible elements, collapse/expand nested bubbles, and support undo/redo', () => {
    const parentBubble = createContainerElement({
      id: 'b-main',
      x: 40,
      y: 40,
      label: 'Architecture Bubble',
    });
    const childCard = createCardElement({
      id: 'f-1',
      x: 80,
      y: 100,
      parentId: 'b-main',
      title: 'Canvas Spec',
      text: 'Zero external deps',
    });
    const externalCard = createCardElement({
      id: 'f-2',
      x: 600,
      y: 100,
      title: 'External Card',
    });
    const redString = createArrowElement({
      id: 'edge-1',
      x: 0,
      y: 0,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      startBinding: { elementId: 'f-1', focus: 0, gap: 4 },
      endBinding: { elementId: 'f-2', focus: 0, gap: 4 },
    });

    const store = new SceneStore([parentBubble, childCard, externalCard, redString]);
    render(<TestHarness store={store} />);

    expect(screen.getByTestId('visible-count').textContent).toBe('4');
    expect(screen.getByText('Canvas Spec')).toBeTruthy();

    const collapseBtn = screen.getByRole('button', {
      name: 'Collapse Architecture Bubble',
    });
    fireEvent.click(collapseBtn);

    expect(screen.getByTestId('visible-count').textContent).toBe('3');
    expect(screen.queryByText('Canvas Spec')).toBeNull();

    const undoBtn = screen.getByRole('button', { name: 'Undo' });
    fireEvent.click(undoBtn);
    expect(screen.getByTestId('visible-count').textContent).toBe('4');

    const redoBtn = screen.getByRole('button', { name: 'Redo' });
    fireEvent.click(redoBtn);
    expect(screen.getByTestId('visible-count').textContent).toBe('3');
  });

  it('should switch tools via keyboard shortcuts, draw shapes, create bound links, and bend arrow curves via the center handle', () => {
    const cardA = createCardElement({ id: 'card-a', x: 50, y: 100, width: 200, height: 120 });
    const cardB = createCardElement({ id: 'card-b', x: 450, y: 100, width: 200, height: 120 });
    const arrow = createArrowElement({
      id: 'arrow-1',
      x: 0,
      y: 0,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      startBinding: { elementId: 'card-a', focus: 0, gap: 4 },
      endBinding: { elementId: 'card-b', focus: 0, gap: 4 },
    });

    const store = new SceneStore([cardA, cardB, arrow]);
    render(<TestHarness store={store} />);

    // Keyboard shortcut 'd' selects Diamond tool
    fireEvent.keyDown(window, { key: 'd' });
    expect(screen.getByTestId('active-tool').textContent).toBe('diamond');

    const surface = screen.getByRole('application', {
      name: 'Thoughts Board Canvas',
    });

    // Drag on canvas to create a diamond shape
    fireEvent.pointerDown(surface, { clientX: 300, clientY: 350 });
    fireEvent.pointerMove(surface, { clientX: 440, clientY: 460 });
    fireEvent.pointerUp(surface);
    expect(screen.getByTestId('visible-count').textContent).toBe('4');
    // Auto-returns to 'select' when tool is not locked
    expect(screen.getByTestId('active-tool').textContent).toBe('select');

    // Drag the arrow's center curve handle to bend the arrow tail
    const curveHandle = screen.getByTestId('arrow-curve-handle-arrow-1');
    fireEvent.pointerDown(curveHandle, { clientX: 350, clientY: 160 });
    fireEvent.pointerMove(surface, { clientX: 350, clientY: 80 });
    fireEvent.pointerUp(surface);

    const updatedArrow = store.getState().elements.get('arrow-1') as ArrowElement;
    expect(updatedArrow.controlPoint).toEqual({ x: 0, y: -80 });

    // Double-click the curve handle to reset curve
    fireEvent.doubleClick(curveHandle);
    const resetArrow = store.getState().elements.get('arrow-1') as ArrowElement;
    expect(resetArrow.controlPoint).toBeNull();
  });
});
