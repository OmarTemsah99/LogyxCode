import { beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  createArrowElement,
  createCardElement,
  PresenceStore,
  SceneStore,
  type CanvasElement,
  type CollaboratorPresence,
  type ElementLiveTransform,
  type Point,
} from '@logyx/canvas-core';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import type { HandDrawnNodeProps } from '../HandDrawnNode.js';

const REACT_MEMO_TYPE = Symbol.for('react.memo');
let handDrawnNodeRenderCount = 0;

interface MemoComponentLike {
  readonly $$typeof: symbol;
  readonly type: React.ComponentType<HandDrawnNodeProps>;
  readonly compare?: (
    prevProps: HandDrawnNodeProps,
    nextProps: HandDrawnNodeProps,
  ) => boolean;
}

function isMemoComponent(value: unknown): value is MemoComponentLike {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { $$typeof?: unknown }).$$typeof === REACT_MEMO_TYPE
  );
}

const realHandDrawnNodeModule = await import('../HandDrawnNode.js');

const spyHandDrawnNode: React.ComponentType<HandDrawnNodeProps> = isMemoComponent(
  realHandDrawnNodeModule.HandDrawnNode,
)
  ? React.memo(
      function SpyHandDrawnNodeInner(props: HandDrawnNodeProps): React.ReactElement | null {
        handDrawnNodeRenderCount += 1;
        const Inner = realHandDrawnNodeModule.HandDrawnNode as unknown as MemoComponentLike;
        const Target = Inner.type;
        return <Target {...props} />;
      },
      realHandDrawnNodeModule.HandDrawnNode.compare,
    )
  : function SpyHandDrawnNode(props: HandDrawnNodeProps): React.ReactElement | null {
      handDrawnNodeRenderCount += 1;
      const Target = realHandDrawnNodeModule.HandDrawnNode;
      return <Target {...props} />;
    };

jest.unstable_mockModule('../HandDrawnNode.js', () => ({
  ...realHandDrawnNodeModule,
  HandDrawnNode: spyHandDrawnNode,
}));

const { CanvasView } = await import('../CanvasView.js');

beforeAll(() => {
  if (typeof window !== 'undefined') {
    window.PointerEvent = MouseEvent as unknown as typeof PointerEvent;
    if (typeof window.matchMedia !== 'function') {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        configurable: true,
        value: () => ({
          matches: false,
          media: '',
          onchange: null,
          addListener: () => undefined,
          removeListener: () => undefined,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          dispatchEvent: () => false,
        }),
      });
    }
  }
});

beforeEach(() => {
  handDrawnNodeRenderCount = 0;
});

function parseTranslate3d(transform: string): Point {
  const match = /translate3d\(\s*([-\d.]+)px\s*,\s*([-\d.]+)px/.exec(transform);
  if (!match || match[1] === undefined || match[2] === undefined) {
    throw new Error(`Expected translate3d(x, y, z) transform, received "${transform}"`);
  }
  return { x: Number.parseFloat(match[1]), y: Number.parseFloat(match[2]) };
}

interface ManualRafController {
  readonly flushFrame: (dtMs?: number) => void;
  readonly flushFrames: (count: number, dtMs?: number) => void;
  readonly restore: () => void;
}

function createManualRaf(): ManualRafController {
  const originalRaf = window.requestAnimationFrame;
  const originalCaf = window.cancelAnimationFrame;
  const originalPerfNow =
    typeof performance !== 'undefined' ? performance.now.bind(performance) : undefined;
  let nextId = 1;
  let nowMs = 1000;
  const queue = new Map<number, FrameRequestCallback>();

  if (typeof performance !== 'undefined') {
    Object.defineProperty(performance, 'now', {
      configurable: true,
      value: () => nowMs,
    });
  }

  window.requestAnimationFrame = (cb: FrameRequestCallback): number => {
    const id = nextId;
    nextId += 1;
    queue.set(id, cb);
    return id;
  };

  window.cancelAnimationFrame = (id: number): void => {
    queue.delete(id);
  };

  const flushFrame = (dtMs = 16): void => {
    nowMs += dtMs;
    const batch = Array.from(queue.entries());
    queue.clear();
    act(() => {
      for (const [, cb] of batch) {
        cb(nowMs);
      }
    });
  };

  const flushFrames = (count: number, dtMs = 16): void => {
    for (let i = 0; i < count; i += 1) {
      if (queue.size === 0) break;
      flushFrame(dtMs);
    }
  };

  const restore = (): void => {
    window.requestAnimationFrame = originalRaf;
    window.cancelAnimationFrame = originalCaf;
    if (typeof performance !== 'undefined' && originalPerfNow) {
      Object.defineProperty(performance, 'now', {
        configurable: true,
        value: originalPerfNow,
      });
    }
  };

  return { flushFrame, flushFrames, restore };
}

function makeCollaborator(
  overrides: Partial<CollaboratorPresence> = {},
): CollaboratorPresence {
  return {
    userId: 'alice',
    clientId: 'alice-tab-1',
    name: 'Alice',
    color: '#f43f5e',
    cursor: { x: 0, y: 0 },
    selectedIds: [],
    updatedAt: Date.now(),
    ...overrides,
  };
}

describe('Collaboration smoothness & cursor chat UX', () => {
  it('1. prevents local drag snap-back under 30Hz presence updates', () => {
    const cardB = createCardElement({
      id: 'card-b',
      x: 100,
      y: 100,
      width: 160,
      height: 100,
      title: 'Card B',
      text: 'Dragging',
    });
    const store = new SceneStore([cardB]);
    const view = render(
      <CanvasView store={store} collaborators={[makeCollaborator()]} />,
    );
    const canvas = screen.getByRole('application', { name: 'Thoughts Board Canvas' });
    const getCardNode = (): HTMLDivElement =>
      canvas.querySelector('[data-element-id="card-b"]') as HTMLDivElement;

    const observedX: number[] = [];
    const observedY: number[] = [];
    const sample = (): void => {
      const pt = parseTranslate3d(getCardNode().style.transform);
      observedX.push(pt.x);
      observedY.push(pt.y);
    };

    fireEvent.pointerDown(getCardNode(), { clientX: 150, clientY: 140, button: 0 });
    sample();

    let presenceCount = 0;
    for (let step = 1; step <= 10; step += 1) {
      fireEvent.pointerMove(canvas, {
        clientX: 150 + step * 12,
        clientY: 140 + step * 8,
      });
      sample();

      for (let p = 0; p < 2; p += 1) {
        presenceCount += 1;
        view.rerender(
          <CanvasView
            store={store}
            collaborators={[
              makeCollaborator({
                cursor: { x: presenceCount * 10, y: presenceCount * 5 },
                updatedAt: Date.now() + presenceCount,
              }),
            ]}
          />,
        );
        sample();
      }
    }

    expect(presenceCount).toBe(20);
    for (let i = 1; i < observedX.length; i += 1) {
      expect(observedX[i]).toBeGreaterThanOrEqual(observedX[i - 1]!);
      expect(observedY[i]).toBeGreaterThanOrEqual(observedY[i - 1]!);
    }
    const postFirstMoveSamples = observedX.slice(1);
    expect(postFirstMoveSamples.every((x) => x > 100)).toBe(true);

    fireEvent.pointerUp(canvas);
    expect(store.getState().elements.get('card-b')?.x).toBe(220);
    expect(store.getState().elements.get('card-b')?.y).toBe(180);
  });

  it('2. prevents remote cursor backward teleport between React re-render and RAF', () => {
    const raf = createManualRaf();
    try {
      const store = new SceneStore([
        createCardElement({
          id: 'card-a',
          x: 100,
          y: 100,
          width: 160,
          height: 100,
          title: 'Card A',
          text: '',
        }),
      ]);
      const view = render(
        <CanvasView
          store={store}
          collaborators={[makeCollaborator({ cursor: { x: 0, y: 0 } })]}
        />,
      );
      const getCursor = (): HTMLDivElement =>
        screen.getByTestId('collaborator-cursor-alice') as HTMLDivElement;

      const cursorEl = getCursor();
      const observedX: number[] = [];
      const record = (): void => {
        observedX.push(parseTranslate3d(getCursor().style.transform).x);
      };

      // Capture every imperative or React-inline transform write to catch
      // transient jumps to the raw target even within the same commit.
      const originalTransformDesc = Object.getOwnPropertyDescriptor(
        CSSStyleDeclaration.prototype,
        'transform',
      );
      const writtenX: number[] = [];
      if (originalTransformDesc?.set && originalTransformDesc.get) {
        const origGet = originalTransformDesc.get;
        const origSet = originalTransformDesc.set;
        Object.defineProperty(cursorEl.style, 'transform', {
          configurable: true,
          get() {
            return origGet.call(this);
          },
          set(val: string) {
            const match = /translate3d\(\s*([-\d.]+)px/.exec(val);
            if (match?.[1] !== undefined) {
              writtenX.push(Number.parseFloat(match[1]));
            }
            origSet.call(this, val);
          },
        });
      }

      try {
        record();
        for (let step = 1; step <= 10; step += 1) {
          view.rerender(
            <CanvasView
              store={store}
              collaborators={[
                makeCollaborator({
                  cursor: { x: step * 20, y: 0 },
                  updatedAt: Date.now() + step,
                }),
              ]}
            />,
          );
          // Sample immediately after React commit (before RAF)
          record();
          // Sample after RAF interpolation tick
          raf.flushFrame(16);
          record();
        }

        for (let i = 1; i < observedX.length; i += 1) {
          expect(observedX[i]).toBeGreaterThanOrEqual(observedX[i - 1]!);
        }
        for (let i = 1; i < writtenX.length; i += 1) {
          expect(writtenX[i]).toBeGreaterThanOrEqual(writtenX[i - 1]!);
        }

        raf.flushFrames(30, 16);
        expect(parseTranslate3d(getCursor().style.transform).x).toBeCloseTo(198, 0);
      } finally {
        delete (cursorEl.style as { transform?: string }).transform;
      }
    } finally {
      raf.restore();
    }
  });

  it('3. prevents late-checkpoint and 400ms WAN latch snap-back for remote liveTransforms', () => {
    jest.useFakeTimers();
    const raf = createManualRaf();
    try {
      const cardA = createCardElement({
        id: 'card-a',
        x: 100,
        y: 100,
        width: 160,
        height: 100,
        title: 'Card A',
        text: '',
        version: 1,
      });
      const store = new SceneStore([cardA]);
      const view = render(
        <CanvasView
          store={store}
          collaborators={[makeCollaborator({ liveTransforms: [] })]}
        />,
      );
      const canvas = screen.getByRole('application', { name: 'Thoughts Board Canvas' });
      const getCardX = (): number =>
        parseTranslate3d(
          (canvas.querySelector('[data-element-id="card-a"]') as HTMLDivElement).style
            .transform,
        ).x;

      const observedX: number[] = [];
      const sample = (): void => {
        observedX.push(getCardX());
      };

      const streamPositions = [100, 160, 220, 280];
      for (const nextX of streamPositions) {
        view.rerender(
          <CanvasView
            store={store}
            collaborators={[
              makeCollaborator({
                liveTransforms: [{ id: 'card-a', x: nextX, y: 100, width: 160, height: 100 }],
                updatedAt: Date.now(),
              }),
            ]}
          />,
        );
        sample();
        raf.flushFrames(12, 16);
        sample();

        if (nextX === 220) {
          // Inject older durable boardOps mid-drag
          act(() => {
            store.applyRemoteElements([{ ...cardA, x: 140, version: 2 }]);
          });
          sample();
          raf.flushFrames(4, 16);
          sample();
        }
      }

      // Clear liveTransforms before final durable op arrives 400ms later
      view.rerender(
        <CanvasView
          store={store}
          collaborators={[
            makeCollaborator({ liveTransforms: [], updatedAt: Date.now() }),
          ]}
        />,
      );
      sample();

      // Advance 350ms (beyond old 250ms LATCH_HOLD_MS) and verify zero snap-back
      act(() => {
        jest.advanceTimersByTime(350);
      });
      sample();
      raf.flushFrames(10, 16);
      sample();

      // Arrive final durable op at 400ms
      act(() => {
        jest.advanceTimersByTime(50);
        store.applyRemoteElements([{ ...cardA, x: 280, version: 3 }]);
      });
      sample();
      raf.flushFrames(20, 16);
      sample();

      for (let i = 1; i < observedX.length; i += 1) {
        expect(observedX[i]).toBeGreaterThanOrEqual(observedX[i - 1]! - 0.5);
      }
      expect(observedX.every((x) => x !== 140)).toBe(true);
      expect(getCardX()).toBeCloseTo(280, 0);
    } finally {
      raf.restore();
      jest.useRealTimers();
    }
  });

  it('4. skips unnecessary HandDrawnNode re-renders across 20 remote cursor updates', () => {
    const elements: CanvasElement[] = [];
    for (let i = 0; i < 20; i += 1) {
      elements.push(
        createCardElement({
          id: `card-${i}`,
          x: (i % 5) * 200,
          y: Math.floor(i / 5) * 140,
          width: 160,
          height: 100,
          title: `Card ${i}`,
          text: '',
        }),
      );
    }
    const store = new SceneStore(elements);
    const view = render(
      <CanvasView
        store={store}
        collaborators={[makeCollaborator({ cursor: { x: 10, y: 10 } })]}
      />,
    );

    const rendersAfterMount = handDrawnNodeRenderCount;
    expect(rendersAfterMount).toBeGreaterThanOrEqual(20);

    for (let i = 1; i <= 20; i += 1) {
      view.rerender(
        <CanvasView
          store={store}
          collaborators={[
            makeCollaborator({
              cursor: { x: 10 + i * 10, y: 10 + i * 6 },
              updatedAt: Date.now() + i,
            }),
          ]}
        />,
      );
    }

    expect(handDrawnNodeRenderCount - rendersAfterMount).toBe(0);
  });

  it('5. moves and resizes collaborator selection box in lockstep with remote liveTransforms', () => {
    const raf = createManualRaf();
    try {
      const cardA = createCardElement({
        id: 'card-a',
        x: 100,
        y: 100,
        width: 160,
        height: 100,
        title: 'Card A',
        text: '',
      });
      const store = new SceneStore([cardA]);
      const view = render(
        <CanvasView
          store={store}
          collaborators={[
            makeCollaborator({
              selectedIds: ['card-a'],
              liveTransforms: [{ id: 'card-a', x: 100, y: 100, width: 160, height: 100 }],
            }),
          ]}
        />,
      );
      const canvas = screen.getByRole('application', { name: 'Thoughts Board Canvas' });
      const getCard = (): HTMLDivElement =>
        canvas.querySelector('[data-element-id="card-a"]') as HTMLDivElement;
      const getSelection = (): HTMLDivElement =>
        screen.getByTestId('collaborator-selection-alice-card-a') as HTMLDivElement;

      for (let step = 1; step <= 5; step += 1) {
        const next: ElementLiveTransform = {
          id: 'card-a',
          x: 100 + step * 20,
          y: 100 + step * 10,
          width: 160 + step * 30,
          height: 100 + step * 20,
        };
        view.rerender(
          <CanvasView
            store={store}
            collaborators={[
              makeCollaborator({
                selectedIds: ['card-a'],
                liveTransforms: [next],
                updatedAt: Date.now() + step,
              }),
            ]}
          />,
        );
        raf.flushFrame(16);

        const nodePos = parseTranslate3d(getCard().style.transform);
        const selPos = parseTranslate3d(getSelection().style.transform);
        expect(selPos.x).toBeCloseTo(nodePos.x - 4, 1);
        expect(selPos.y).toBeCloseTo(nodePos.y - 4, 1);
        expect(Number.parseFloat(getSelection().style.width)).toBeCloseTo(
          Number.parseFloat(getCard().style.width) + 8,
          1,
        );
        expect(Number.parseFloat(getSelection().style.height)).toBeCloseTo(
          Number.parseFloat(getCard().style.height) + 8,
          1,
        );
      }

      raf.flushFrames(30, 16);
      expect(getCard().style.width).toBe('310px');
      expect(getCard().style.height).toBe('200px');
      expect(getSelection().style.width).toBe('318px');
      expect(getSelection().style.height).toBe('208px');
      const finalSelPos = parseTranslate3d(getSelection().style.transform);
      expect(finalSelPos.x).toBeCloseTo(196, 0);
      expect(finalSelPos.y).toBeCloseTo(146, 0);
    } finally {
      raf.restore();
    }
  });

  it('6. emits cursor position atomically with liveTransforms on every drag pointerMove frame without separate onCursorMove', () => {
    const cardA = createCardElement({
      id: 'card-a',
      x: 100,
      y: 100,
      width: 160,
      height: 100,
      title: 'Card A',
      text: '',
    });
    const store = new SceneStore([cardA]);
    const cursorMoveCalls: Array<Point | null> = [];
    const liveCalls: Array<{
      readonly transforms: readonly ElementLiveTransform[];
      readonly cursor: Point | null | undefined;
    }> = [];

    render(
      <CanvasView
        store={store}
        onLiveTransformsChange={(transforms, cursor) => {
          if (transforms.length > 0) {
            liveCalls.push({ transforms, cursor });
          }
        }}
        onCursorMove={(pt) => {
          cursorMoveCalls.push(pt);
        }}
      />,
    );
    const canvas = screen.getByRole('application', { name: 'Thoughts Board Canvas' });
    const cardNode = canvas.querySelector('[data-element-id="card-a"]') as HTMLDivElement;

    fireEvent.pointerDown(cardNode, { clientX: 150, clientY: 140, button: 0 });
    for (let step = 1; step <= 5; step += 1) {
      cursorMoveCalls.length = 0;
      liveCalls.length = 0;
      const cx = 150 + step * 10;
      const cy = 140 + step * 6;
      fireEvent.pointerMove(canvas, { clientX: cx, clientY: cy });
      expect(cursorMoveCalls).toHaveLength(0);
      expect(liveCalls).toHaveLength(1);
      expect(liveCalls[0]?.cursor).toEqual({ x: cx, y: cy });
      expect(liveCalls[0]?.transforms[0]).toMatchObject({
        id: 'card-a',
        x: 100 + step * 10,
        y: 100 + step * 6,
      });
    }
    fireEvent.pointerUp(canvas);
  });

  it('7. renders an auto-expanding multiline cursor chat textarea clamped inside viewport bounds', () => {
    const originalScrollHeight = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'scrollHeight',
    );
    Object.defineProperty(HTMLTextAreaElement.prototype, 'scrollHeight', {
      configurable: true,
      get(this: HTMLTextAreaElement) {
        const lines = this.value
          .split('\n')
          .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 26)), 0);
        return Math.max(20, lines * 20);
      },
    });

    try {
      const store = new SceneStore([]);
      const onChatChange = jest.fn();
      render(<CanvasView store={store} onCursorChatChange={onChatChange} />);
      const canvas = screen.getByRole('application', { name: 'Thoughts Board Canvas' });

      Object.defineProperty(canvas, 'clientWidth', { configurable: true, value: 1280 });
      Object.defineProperty(canvas, 'clientHeight', { configurable: true, value: 800 });

      // Move cursor near right/bottom edge before opening chat
      fireEvent.pointerMove(canvas, { clientX: 1260, clientY: 790 });
      fireEvent.keyDown(window, { key: '/' });

      const input = screen.getByTestId('local-cursor-chat-input');
      expect(input.tagName).toBe('TEXTAREA');

      const bubble = screen.getByTestId('local-cursor-chat') as HTMLDivElement;
      const bubbleLeft = Number.parseFloat(bubble.style.left);
      const bubbleTop = Number.parseFloat(bubble.style.top);
      expect(bubbleLeft).toBeGreaterThanOrEqual(12);
      expect(bubbleLeft).toBeLessThanOrEqual(1280 - 264 - 12);
      expect(bubbleTop).toBeGreaterThanOrEqual(12);
      expect(bubbleTop).toBeLessThanOrEqual(800 - 120 - 12);

      const initialHeight = Number.parseFloat((input as HTMLTextAreaElement).style.height || '0');
      const longMessage =
        'Line one of a long chat message\n' +
        'Line two keeps wrapping smoothly\n' +
        'Line three pushes vertical height\n' +
        'Line four near 130 chars!';
      expect(longMessage.length).toBeGreaterThanOrEqual(120);
      expect(longMessage.length).toBeLessThanOrEqual(140);

      fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });
      expect(screen.getByTestId('local-cursor-chat-input')).toBeDefined();

      fireEvent.change(input, { target: { value: longMessage } });
      const expandedHeight = Number.parseFloat((input as HTMLTextAreaElement).style.height || '0');
      expect(expandedHeight).toBeGreaterThan(initialHeight);
      expect(expandedHeight).toBeGreaterThanOrEqual((input as HTMLTextAreaElement).scrollHeight);

      fireEvent.keyDown(input, { key: 'Enter' });
      expect(screen.queryByTestId('local-cursor-chat-input')).toBeNull();
      const pinned = screen.getByTestId('local-cursor-chat-pinned');
      expect(pinned.textContent).toBe(longMessage);

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByTestId('local-cursor-chat')).toBeNull();
    } finally {
      if (originalScrollHeight) {
        Object.defineProperty(
          HTMLTextAreaElement.prototype,
          'scrollHeight',
          originalScrollHeight,
        );
      } else {
        delete (HTMLTextAreaElement.prototype as { scrollHeight?: unknown }).scrollHeight;
      }
    }
  });

  it('8. drives 30Hz PresenceStore cursor & liveTransform updates without re-rendering CanvasView and rejects out-of-order frames', () => {
    const raf = createManualRaf();
    try {
      const cardA = createCardElement({
        id: 'card-pres',
        x: 50,
        y: 60,
        width: 160,
        height: 100,
        title: 'Live',
        text: '',
      });
      const store = new SceneStore([cardA]);
      const presenceStore = new PresenceStore();
      let renderCount = 0;

      render(
        <React.Profiler
          id="canvas-view-presence"
          onRender={() => {
            renderCount += 1;
          }}
        >
          <CanvasView store={store} presenceStore={presenceStore} />
        </React.Profiler>,
      );

      act(() => {
        presenceStore.upsert('peer-1', {
          userId: 'u-peer',
          clientId: 'peer-1',
          presenceSeq: 1,
          name: 'Peer',
          color: '#06b6d4',
          cursor: { x: 100, y: 120 },
          selectedIds: [],
          liveTransforms: [{ id: 'card-pres', x: 100, y: 120 }],
          updatedAt: Date.now(),
        });
      });
      const rendersAfterJoin = renderCount;

      act(() => {
        for (let i = 2; i <= 15; i += 1) {
          presenceStore.upsert('peer-1', {
            userId: 'u-peer',
            clientId: 'peer-1',
            presenceSeq: i,
            name: 'Peer',
            color: '#06b6d4',
            cursor: { x: 100 + i * 5, y: 120 + i * 3 },
            selectedIds: [],
            liveTransforms: [{ id: 'card-pres', x: 100 + i * 8, y: 120 + i * 4 }],
            updatedAt: Date.now(),
          });
        }
        const stale = presenceStore.upsert('peer-1', {
          userId: 'u-peer',
          clientId: 'peer-1',
          presenceSeq: 3,
          name: 'Peer',
          color: '#06b6d4',
          cursor: { x: 0, y: 0 },
          selectedIds: [],
          liveTransforms: [{ id: 'card-pres', x: 0, y: 0 }],
          updatedAt: Date.now(),
        });
        expect(stale.accepted).toBe(false);
        raf.flushFrames(20, 16);
      });

      expect(renderCount).toBe(rendersAfterJoin);
      const cardNode = document.querySelector('[data-element-id="card-pres"]') as HTMLDivElement;
      expect(parseTranslate3d(cardNode.style.transform).x).toBeGreaterThan(150);
    } finally {
      raf.restore();
    }
  });

  it('9. skips stale latch freeze when durable boardOps arrives before liveTransforms clears', () => {
    const raf = createManualRaf();
    try {
      const card = createCardElement({
        id: 'card-rev',
        x: 0,
        y: 0,
        width: 120,
        height: 80,
        title: 'Rev',
        text: '',
      });
      const store = new SceneStore([card]);
      const presenceStore = new PresenceStore();
      render(<CanvasView store={store} presenceStore={presenceStore} />);
      const getCard = () => document.querySelector('[data-element-id="card-rev"]') as HTMLDivElement;

      act(() => {
        presenceStore.upsert('peer-r', {
          userId: 'u-r',
          clientId: 'peer-r',
          presenceSeq: 1,
          name: 'R',
          color: '#8b5cf6',
          cursor: { x: 200, y: 200 },
          selectedIds: [],
          liveTransforms: [{ id: 'card-rev', x: 180, y: 120 }],
          updatedAt: Date.now(),
        });
        raf.flushFrames(10, 16);
      });

      act(() => {
        store.applyRemoteElements([{ ...card, x: 260, y: 190, version: 2, versionNonce: 1 }]);
        presenceStore.upsert('peer-r', {
          userId: 'u-r',
          clientId: 'peer-r',
          presenceSeq: 2,
          name: 'R',
          color: '#8b5cf6',
          cursor: { x: 260, y: 190 },
          selectedIds: [],
          liveTransforms: [],
          updatedAt: Date.now(),
        });
        raf.flushFrames(35, 16);
      });

      const pos = parseTranslate3d(getCard().style.transform);
      expect(pos.x).toBeCloseTo(260, 0);
      expect(pos.y).toBeCloseTo(190, 0);
    } finally {
      raf.restore();
    }
  });

  it('10. releases stuck local gesture cleanly on window pointerup outside canvas surface', () => {
    const card = createCardElement({
      id: 'card-winup',
      x: 50,
      y: 50,
      width: 120,
      height: 80,
      title: 'DragOut',
      text: '',
    });
    const store = new SceneStore([card]);
    const onLocalInteractionChange = jest.fn();
    render(
      <CanvasView
        store={store}
        onLocalInteractionChange={onLocalInteractionChange}
      />,
    );
    const cardNode = document.querySelector('[data-element-id="card-winup"]') as HTMLDivElement;

    fireEvent.pointerDown(cardNode, { clientX: 80, clientY: 80, button: 0, pointerId: 1 });
    expect(store.getActiveLocalIds().has('card-winup')).toBe(true);

    fireEvent.pointerUp(window);
    expect(store.getActiveLocalIds().size).toBe(0);
    expect(onLocalInteractionChange).toHaveBeenLastCalledWith(false, expect.anything());
  });

  it('11. performs zero HandDrawnNode re-renders during 30 60Hz drag steps across 50 cards and 15 bound arrows, updates arrow paths live, commits once on pointerUp, and restores on Escape', () => {
    const elements: CanvasElement[] = [];
    for (let i = 0; i < 50; i += 1) {
      elements.push(
        createCardElement({
          id: `sim-card-${i}`,
          x: (i % 10) * 180,
          y: Math.floor(i / 10) * 140,
          width: 140,
          height: 90,
          title: `Card ${i}`,
          text: '',
          version: 1,
        }),
      );
    }
    for (let i = 0; i < 15; i += 1) {
      elements.push(
        createArrowElement({
          id: `sim-arrow-${i}`,
          x: 0,
          y: 0,
          points: [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
          ],
          startBinding: { elementId: 'sim-card-0', focus: 0, gap: 4, side: 'right' },
          endBinding: {
            elementId: `sim-card-${i + 1}`,
            focus: 0,
            gap: 4,
            side: 'left',
          },
        }),
      );
    }

    const store = new SceneStore(elements);
    const dragFrames: Array<{ frameMs: number; movedCount: number }> = [];
    const onLiveTransformsChange = jest.fn();

    render(
      <CanvasView
        store={store}
        onLiveTransformsChange={onLiveTransformsChange}
        collabPerfHooks={{
          onDragFrame: (frameMs, movedCount) => {
            dragFrames.push({ frameMs, movedCount });
          },
        }}
      />,
    );

    const canvas = screen.getByRole('application', { name: 'Thoughts Board Canvas' });
    const card0 = canvas.querySelector('[data-element-id="sim-card-0"]') as HTMLDivElement;
    const arrow0Stroke = canvas.querySelector(
      '[data-arrow-id="sim-arrow-0"] [data-arrow-role="stroke"]',
    ) as SVGPathElement;
    const initialArrowD = arrow0Stroke.getAttribute('d');

    fireEvent.pointerDown(card0, { clientX: 60, clientY: 40, button: 0 });
    const rendersAtDragStart = handDrawnNodeRenderCount;

    for (let step = 1; step <= 30; step += 1) {
      fireEvent.pointerMove(canvas, {
        clientX: 60 + step * 4,
        clientY: 40 + step * 2,
      });
      const pos = parseTranslate3d(card0.style.transform);
      expect(pos.x).toBe(step * 4);
      expect(pos.y).toBe(step * 2);
    }

    expect(handDrawnNodeRenderCount - rendersAtDragStart).toBe(0);
    expect(dragFrames).toHaveLength(30);
    expect(arrow0Stroke.getAttribute('d')).not.toBe(initialArrowD);
    expect(store.getState().elements.get('sim-card-0')?.version).toBe(1);
    expect(store.getState().elements.get('sim-card-0')?.x).toBe(0);

    fireEvent.pointerUp(canvas);
    expect(store.getState().elements.get('sim-card-0')?.version).toBe(2);
    expect(store.getState().elements.get('sim-card-0')?.x).toBe(120);
    expect(store.getState().elements.get('sim-card-0')?.y).toBe(60);

    // Escape mid-drag must restore DOM transform cleanly without mutating store.
    fireEvent.pointerDown(card0, { clientX: 180, clientY: 100, button: 0 });
    fireEvent.pointerMove(canvas, { clientX: 250, clientY: 150 });
    expect(parseTranslate3d(card0.style.transform)).toEqual({ x: 190, y: 110 });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(parseTranslate3d(card0.style.transform)).toEqual({ x: 120, y: 60 });
    expect(store.getState().elements.get('sim-card-0')?.version).toBe(2);
    expect(store.getState().elements.get('sim-card-0')?.x).toBe(120);
  });

  it('12. interpolates smoothly under 33ms±20ms WAN arrival jitter and reports adaptive jitter metrics', () => {
    const raf = createManualRaf();
    try {
      const card = createCardElement({
        id: 'card-jitter',
        x: 0,
        y: 0,
        width: 140,
        height: 90,
        title: 'Jitter Test',
        text: '',
      });
      const store = new SceneStore([card]);
      const presenceStore = new PresenceStore();
      const tickMetrics: Array<{
        rafGapMs: number;
        underruns: number;
        jumps: number;
        jitterBufferMs: number;
      }> = [];

      render(
        <CanvasView
          store={store}
          presenceStore={presenceStore}
          collabPerfHooks={{
            onRemoteTransformTick: (metrics) => {
              tickMetrics.push(metrics);
            },
          }}
        />,
      );

      const getCardX = (): number =>
        parseTranslate3d(
          (document.querySelector('[data-element-id="card-jitter"]') as HTMLDivElement)
            .style.transform,
        ).x;

      const observedX: number[] = [];
      const jitterDeltas = [16, 48, 16, 32, 48, 16, 32, 48, 16, 32, 48, 16, 32, 48, 16];
      act(() => {
        presenceStore.upsert('peer-j', {
          userId: 'u-j',
          clientId: 'peer-j',
          presenceSeq: 1,
          name: 'Peer J',
          color: '#06b6d4',
          cursor: { x: 0, y: 0 },
          selectedIds: [],
          liveTransforms: [{ id: 'card-jitter', x: 0, y: 0 }],
          updatedAt: Date.now(),
        });
      });

      for (let i = 0; i < jitterDeltas.length; i += 1) {
        const dtMs = jitterDeltas[i]!;
        const frameSteps = Math.max(1, Math.round(dtMs / 16));
        for (let f = 0; f < frameSteps; f += 1) {
          raf.flushFrame(16);
          observedX.push(getCardX());
        }
        act(() => {
          presenceStore.upsert('peer-j', {
            userId: 'u-j',
            clientId: 'peer-j',
            presenceSeq: i + 2,
            name: 'Peer J',
            color: '#06b6d4',
            cursor: { x: (i + 1) * 18, y: 0 },
            selectedIds: [],
            liveTransforms: [{ id: 'card-jitter', x: (i + 1) * 18, y: 0 }],
            updatedAt: Date.now(),
          });
        });
      }
      raf.flushFrames(25, 16);
      observedX.push(getCardX());

      for (let i = 1; i < observedX.length; i += 1) {
        expect(observedX[i]).toBeGreaterThanOrEqual(observedX[i - 1]! - 0.5);
      }
      expect(getCardX()).toBeCloseTo(jitterDeltas.length * 18, 0);
      expect(tickMetrics.length).toBeGreaterThan(0);
      for (const m of tickMetrics) {
        expect(m.jitterBufferMs).toBeGreaterThanOrEqual(28);
        expect(m.jitterBufferMs).toBeLessThanOrEqual(65);
        expect(m.rafGapMs).toBeGreaterThanOrEqual(0);
      }
    } finally {
      raf.restore();
    }
  });
});
