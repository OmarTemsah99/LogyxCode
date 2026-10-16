'use client';

import {
  createArrowElement,
  createCardElement,
  createContainerElement,
  createShapeElement,
  SceneStore,
  type CanvasElement,
  type ToolType,
} from '@logyx/canvas-core';
import {
  CanvasView,
  ToolboxIsland,
  useCamera,
  useHistoryControls,
  useSelectedIds,
  useVisibleElements,
} from '@logyx/canvas-react';
import React, { useMemo, useState } from 'react';

function buildInitialDemoElements(): CanvasElement[] {
  const parentBubble = createContainerElement({
    id: 'bubble-parent',
    x: 90,
    y: 110,
    width: 700,
    height: 490,
    label: 'System Architecture Bubble (Parent)',
    index: 'a0',
  });
  const subBubble = createContainerElement({
    id: 'bubble-sub',
    x: 130,
    y: 185,
    width: 350,
    height: 270,
    parentId: 'bubble-parent',
    label: 'Storage Sub-Bubble',
    index: 'a1',
  });
  const fokeraInsideSub = createCardElement({
    id: 'fokera-inside',
    x: 160,
    y: 250,
    width: 280,
    height: 160,
    parentId: 'bubble-sub',
    title: 'BoardElement Table',
    text: 'Per-element LWW sync + fractional z-index ordering',
    index: 'a2',
  });
  const diamondShape = createShapeElement('diamond', {
    id: 'shape-diamond',
    x: 530,
    y: 210,
    width: 210,
    height: 140,
    parentId: 'bubble-parent',
    label: 'Collapsed?',
    index: 'a3',
  });
  const ellipseShape = createShapeElement('ellipse', {
    id: 'shape-ellipse',
    x: 545,
    y: 400,
    width: 190,
    height: 120,
    parentId: 'bubble-parent',
    label: 'Proxy Edge',
    index: 'a4',
  });
  const externalFokera = createCardElement({
    id: 'fokera-external',
    x: 920,
    y: 220,
    width: 290,
    height: 175,
    title: 'Kanban Ticket Link',
    text: 'Drag the red dot on the arrow curve to bend the tail!',
    index: 'a5',
  });
  const redString = createArrowElement({
    id: 'red-string-1',
    x: 0,
    y: 0,
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
    startBinding: { elementId: 'fokera-inside', focus: 0, gap: 4 },
    endBinding: { elementId: 'fokera-external', focus: 0, gap: 4 },
    controlPoint: { x: 0, y: -65 },
    index: 'a6',
  });

  return [
    parentBubble,
    subBubble,
    fokeraInsideSub,
    diamondShape,
    ellipseShape,
    externalFokera,
    redString,
  ];
}

export default function CanvasPlaygroundSurface(): React.ReactElement {
  const store = useMemo(() => new SceneStore(buildInitialDemoElements()), []);
  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [toolLocked, setToolLocked] = useState(false);

  const visibleElements = useVisibleElements(store);
  const selectedIds = useSelectedIds(store);
  const camera = useCamera(store);
  const history = useHistoryControls(store);

  const handleDeleteSelected = (): void => {
    if (selectedIds.size === 0) return;
    store.deleteElements(Array.from(selectedIds));
  };

  return (
    <div className="relative h-svh w-screen overflow-hidden bg-background text-foreground">
      {/* Full-viewport interactive hand-drawn canvas */}
      <CanvasView
        store={store}
        activeTool={activeTool}
        onToolChange={setActiveTool}
        toolLocked={toolLocked}
        className="h-full w-full bg-[radial-gradient(rgba(97,85,245,0.14)_1px,transparent_1px)] [background-size:24px_24px]"
      />

      {/* Excalidraw-style floating toolbox island with keyboard shortcuts */}
      <div className="pointer-events-auto absolute top-4 left-1/2 z-20 -translate-x-1/2">
        <ToolboxIsland
          activeTool={activeTool}
          onSelectTool={setActiveTool}
          toolLocked={toolLocked}
          onToggleToolLock={() => setToolLocked((prev) => !prev)}
          onUndo={() => history.undo()}
          onRedo={() => history.redo()}
          onDeleteSelected={handleDeleteSelected}
        />
      </div>

      {/* Excalidraw-style bottom-left zoom & undo/redo island */}
      <div className="pointer-events-auto absolute bottom-4 left-4 z-20 flex items-center gap-2 rounded-xl border bg-background/90 px-3 py-1.5 font-mono text-xs text-muted-foreground shadow-lg backdrop-blur-md">
        <button
          type="button"
          onClick={() =>
            store.setCamera({
              ...camera,
              zoom: Math.max(0.1, Number((camera.zoom - 0.1).toFixed(2))),
            })
          }
          className="px-1.5 hover:text-foreground"
          aria-label="Zoom out"
        >
          -
        </button>
        <button
          type="button"
          onClick={() => store.setCamera({ scrollX: 0, scrollY: 0, zoom: 1 })}
          className="px-1 hover:text-foreground"
          aria-label="Reset zoom"
        >
          {Math.round(camera.zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={() =>
            store.setCamera({
              ...camera,
              zoom: Math.min(5, Number((camera.zoom + 0.1).toFixed(2))),
            })
          }
          className="px-1.5 hover:text-foreground"
          aria-label="Zoom in"
        >
          +
        </button>
        <span className="text-border">|</span>
        <button
          type="button"
          onClick={() => history.undo()}
          disabled={!history.canUndo}
          className="px-1.5 hover:text-foreground disabled:opacity-40"
          aria-label="Undo"
        >
          Undo
        </button>
        <button
          type="button"
          onClick={() => history.redo()}
          disabled={!history.canRedo}
          className="px-1.5 hover:text-foreground disabled:opacity-40"
          aria-label="Redo"
        >
          Redo
        </button>
        <span className="text-border">|</span>
        <span>
          Tool: <strong className="text-foreground">{activeTool}</strong>
        </span>
        <span className="text-border">|</span>
        <span>Items: {visibleElements.length}</span>
      </div>
    </div>
  );
}
