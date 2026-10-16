'use client';

import { Button } from '@/components/ui/button';
import {
  createArrowElement,
  createCardElement,
  createContainerElement,
  createShapeElement,
  SceneStore,
  type CanvasElement,
} from '@logyx/canvas-core';
import {
  CanvasView,
  useCamera,
  useHistoryControls,
  useSelectedIds,
  useVisibleElements,
} from '@logyx/canvas-react';
import React, { useMemo } from 'react';

function buildInitialDemoElements(): CanvasElement[] {
  const parentBubble = createContainerElement({
    id: 'bubble-parent',
    x: 120,
    y: 110,
    width: 680,
    height: 460,
    label: 'System Architecture Bubble (Parent)',
    index: 'a0',
  });
  const subBubble = createContainerElement({
    id: 'bubble-sub',
    x: 160,
    y: 180,
    width: 340,
    height: 260,
    parentId: 'bubble-parent',
    label: 'Storage Sub-Bubble',
    index: 'a1',
  });
  const fokeraInsideSub = createCardElement({
    id: 'fokera-inside',
    x: 190,
    y: 240,
    width: 260,
    height: 150,
    parentId: 'bubble-sub',
    title: 'BoardElement Table',
    text: 'Per-element LWW sync + fractional z-index ordering',
    index: 'a2',
  });
  const fokeraSibling = createCardElement({
    id: 'fokera-sibling',
    x: 520,
    y: 200,
    width: 240,
    height: 150,
    parentId: 'bubble-parent',
    title: 'Collapse Projection',
    text: 'Collapsing parent hides sub-bubbles & proxies red strings',
    index: 'a3',
  });
  const externalFokera = createCardElement({
    id: 'fokera-external',
    x: 900,
    y: 230,
    width: 270,
    height: 160,
    title: 'Kanban Ticket Link',
    text: 'Connected via red string to nested Fokera card',
    index: 'a4',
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
    index: 'a5',
  });

  return [
    parentBubble,
    subBubble,
    fokeraInsideSub,
    fokeraSibling,
    externalFokera,
    redString,
  ];
}

export default function CanvasPlaygroundSurface(): React.ReactElement {
  const store = useMemo(() => new SceneStore(buildInitialDemoElements()), []);
  const visibleElements = useVisibleElements(store);
  const selectedIds = useSelectedIds(store);
  const camera = useCamera(store);
  const history = useHistoryControls(store);

  const handleAddFokera = (): void => {
    const card = createCardElement({
      x: Math.round((280 - camera.scrollX) / camera.zoom),
      y: Math.round((220 - camera.scrollY) / camera.zoom),
      title: `Fokera #${visibleElements.length + 1}`,
      text: 'Drag me or drop me inside a Thought Bubble',
    });
    store.upsertElements([card], { label: 'Create Fokera' });
    store.setSelection([card.id]);
  };

  const handleAddBubble = (): void => {
    const bubble = createContainerElement({
      x: Math.round((200 - camera.scrollX) / camera.zoom),
      y: Math.round((160 - camera.scrollY) / camera.zoom),
      label: `Thought Bubble #${visibleElements.length + 1}`,
    });
    store.upsertElements([bubble], { label: 'Create Bubble' });
    store.setSelection([bubble.id]);
  };

  const handleAddShape = (): void => {
    const shape = createShapeElement('rect', {
      x: Math.round((340 - camera.scrollX) / camera.zoom),
      y: Math.round((280 - camera.scrollY) / camera.zoom),
      label: 'Diagram Node',
    });
    store.upsertElements([shape], { label: 'Create Shape' });
    store.setSelection([shape.id]);
  };

  const handleDeleteSelected = (): void => {
    if (selectedIds.size === 0) return;
    store.deleteElements(Array.from(selectedIds));
  };

  return (
    <div className="relative h-svh w-screen overflow-hidden bg-background text-foreground">
      {/* Full-viewport canvas surface */}
      <CanvasView
        store={store}
        className="h-full w-full bg-[radial-gradient(rgba(97,85,245,0.14)_1px,transparent_1px)] [background-size:24px_24px]"
      />

      {/* Excalidraw-style floating top-center toolbar */}
      <div className="pointer-events-auto absolute top-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-xl border bg-background/90 px-2.5 py-1.5 shadow-lg backdrop-blur-md">
        <Button size="sm" variant="ghost" onClick={handleAddFokera}>
          + Fokera
        </Button>
        <Button size="sm" variant="ghost" onClick={handleAddBubble}>
          + Bubble
        </Button>
        <Button size="sm" variant="ghost" onClick={handleAddShape}>
          + Shape
        </Button>
        <div className="mx-1 h-4 w-px bg-border" />
        <Button
          size="sm"
          variant="ghost"
          onClick={() => history.undo()}
          disabled={!history.canUndo}
          aria-label="Undo"
        >
          Undo
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => history.redo()}
          disabled={!history.canRedo}
          aria-label="Redo"
        >
          Redo
        </Button>
        {selectedIds.size > 0 && (
          <>
            <div className="mx-1 h-4 w-px bg-border" />
            <Button
              size="sm"
              variant="destructive"
              onClick={handleDeleteSelected}
            >
              Delete ({selectedIds.size})
            </Button>
          </>
        )}
      </div>

      {/* Excalidraw-style floating bottom-left HUD */}
      <div className="pointer-events-auto absolute bottom-4 left-4 z-20 flex items-center gap-2 rounded-lg border bg-background/90 px-3 py-1.5 font-mono text-xs text-muted-foreground shadow-md backdrop-blur-md">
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
          aria-label="Zoom +10%"
        >
          +
        </button>
        <span className="text-border">|</span>
        <span>Visible: {visibleElements.length}</span>
      </div>
    </div>
  );
}
