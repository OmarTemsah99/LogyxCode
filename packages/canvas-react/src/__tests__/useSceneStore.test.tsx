import { describe, expect, it } from '@jest/globals';
import {
  createArrowElement,
  createCardElement,
  createContainerElement,
  SceneStore,
} from '@logyx/canvas-core';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { CanvasView } from '../CanvasView.js';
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
  const visible = useVisibleElements(store);
  const selectedIds = useSelectedIds(store);
  const camera = useCamera(store);
  const history = useHistoryControls(store);

  return (
    <div>
      <div data-testid="visible-count">{visible.length}</div>
      <div data-testid="selected-count">{selectedIds.size}</div>
      <div data-testid="camera-zoom">{camera.zoom}</div>
      <button type="button" onClick={history.undo} disabled={!history.canUndo}>
        Undo
      </button>
      <button type="button" onClick={history.redo} disabled={!history.canRedo}>
        Redo
      </button>
      <div style={{ width: 800, height: 600 }}>
        <CanvasView store={store} />
      </div>
    </div>
  );
}

describe('@logyx/canvas-react hooks and CanvasView', () => {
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

  it('should support selecting elements, dragging elements, and panning/zooming the camera', () => {
    const card = createCardElement({
      id: 'f-drag',
      x: 100,
      y: 100,
      title: 'Draggable Fokera',
    });
    const store = new SceneStore([card]);
    render(<TestHarness store={store} />);

    const cardNode = screen.getByText('Draggable Fokera').parentElement!;
    fireEvent.pointerDown(cardNode, { clientX: 120, clientY: 120 });
    expect(screen.getByTestId('selected-count').textContent).toBe('1');

    const surface = screen.getByRole('application', {
      name: 'Thoughts Board Canvas',
    });
    fireEvent.pointerMove(surface, { clientX: 170, clientY: 150 });
    fireEvent.pointerUp(surface);
    expect(store.getState().elements.get('f-drag')?.x).toBe(150);
    expect(store.getState().elements.get('f-drag')?.y).toBe(130);

    fireEvent.wheel(surface, { deltaY: -100, ctrlKey: true, clientX: 200, clientY: 200 });
    expect(Number(screen.getByTestId('camera-zoom').textContent)).toBeGreaterThan(1);

    fireEvent.pointerDown(surface, { clientX: 300, clientY: 300 });
    fireEvent.pointerMove(surface, { clientX: 340, clientY: 320 });
    fireEvent.pointerUp(surface);
    expect(screen.getByTestId('selected-count').textContent).toBe('0');
  });
});
