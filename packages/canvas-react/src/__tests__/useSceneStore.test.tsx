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
      <div data-testid="arrow-curve">
        {JSON.stringify(
          (state.elements.get('arrow-1') as ArrowElement | undefined)?.controlPoint ?? null,
        )}
      </div>
      <div data-testid="arrow-end-binding">
        {(state.elements.get('arrow-1') as ArrowElement | undefined)?.endBinding?.elementId ?? 'none'}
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
      />
    </div>
  );
}

describe('@logyx/canvas-react Excalidraw style, 4 ports, 3 arrow handles, resize, color island, and single-step undo', () => {
  it('should render stacked deck on collapsed bubble and undo a multi-frame move in a single Ctrl+Z', () => {
    render(<TestHarness />);
    expect(screen.getByTestId('visible-count').textContent).toBe('4');

    // Collapse parent bubble -> renders stacked deck SVG path
    fireEvent.click(screen.getByRole('button', { name: 'Collapse Main Bubble' }));
    expect(screen.getByTestId('visible-count').textContent).toBe('3');
    expect(screen.getByTestId('collapsed-deck-parent-bubble')).toBeDefined();

    // Expand back
    fireEvent.click(screen.getByRole('button', { name: 'Expand Main Bubble' }));
    expect(screen.getByTestId('visible-count').textContent).toBe('4');

    // Multi-frame drag on target-card (5 pointerMove events)
    const canvas = screen.getByRole('application', { name: 'Thoughts Board Canvas' });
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

  it('should expose 4 connection ports, 4 resize handles, color controls, and 3 arrow handles', () => {
    render(<TestHarness />);
    const canvas = screen.getByRole('application', { name: 'Thoughts Board Canvas' });

    // Select target-card -> 4 connection ports + 4 resize handles + StyleIsland appear
    const targetNode = screen.getByText('Target Fokera').closest('[data-element-id="target-card"]')!;
    fireEvent.pointerDown(targetNode, { clientX: 700, clientY: 150 });
    fireEvent.pointerUp(canvas);

    expect(screen.getByTestId('connect-port-top-target-card')).toBeDefined();
    expect(screen.getByTestId('connect-port-right-target-card')).toBeDefined();
    expect(screen.getByTestId('connect-port-bottom-target-card')).toBeDefined();
    expect(screen.getByTestId('connect-port-left-target-card')).toBeDefined();

    // Resize via SE handle
    const seHandle = screen.getByTestId('resize-handle-se-target-card');
    fireEvent.pointerDown(seHandle, { clientX: 880, clientY: 250 });
    fireEvent.pointerMove(canvas, { clientX: 940, clientY: 300 });
    fireEvent.pointerUp(canvas);
    expect(screen.getByTestId('target-size').textContent).toBe('300x200');

    // Change color via StyleIsland
    fireEvent.click(screen.getByRole('button', { name: 'Stroke Emerald' }));
    expect(screen.getByTestId('target-stroke').textContent).toBe('#10b981');

    // Verify all 3 arrow handles (start, middle curve, end) exist and work
    const startHandle = screen.getByTestId('arrow-start-handle-arrow-1');
    const curveHandle = screen.getByTestId('arrow-curve-handle-arrow-1');
    const endHandle = screen.getByTestId('arrow-end-handle-arrow-1');
    expect(startHandle).toBeDefined();
    expect(curveHandle).toBeDefined();
    expect(endHandle).toBeDefined();

    // Drag middle curve handle (chord midpoint Y is now 187.5 after resizing target-card to 300x200)
    fireEvent.pointerDown(curveHandle, { clientX: 480, clientY: 187 });
    fireEvent.pointerMove(canvas, { clientX: 480, clientY: 95 });
    fireEvent.pointerUp(canvas);
    expect(screen.getByTestId('arrow-curve').textContent).toContain('"y":-92');

    // Drag end handle onto parent-bubble to re-bind endBinding
    fireEvent.pointerDown(endHandle, { clientX: 640, clientY: 200 });
    fireEvent.pointerMove(canvas, { clientX: 400, clientY: 300 });
    fireEvent.pointerUp(canvas);
    expect(screen.getByTestId('arrow-end-binding').textContent).toBe('parent-bubble');

    // Re-select target-card and drag a new link from its TOP connection port
    fireEvent.pointerDown(targetNode, { clientX: 700, clientY: 150 });
    fireEvent.pointerUp(canvas);
    const topPort = screen.getByTestId('connect-port-top-target-card');
    fireEvent.pointerDown(topPort, { clientX: 790, clientY: 100 });
    fireEvent.pointerMove(canvas, { clientX: 200, clientY: 160 });
    fireEvent.pointerUp(canvas);
    expect(screen.getByTestId('visible-count').textContent).toBe('5');
  });
});
