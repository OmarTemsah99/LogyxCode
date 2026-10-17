import { describe, expect, it } from '@jest/globals';
import {
  buildDuplicatedElements,
  buildPastedElements,
  collectClipboardElements,
  computeAlignElementsOps,
  computeDistributeElementsOps,
  computeMoveOps,
  computeRelatedResizeElements,
  createCardElement,
  createCenteredTextForShape,
  createContainerElement,
  createShapeElement,
  type CanvasElement,
} from '../index.js';

describe('layoutMutations (@logyx/canvas-core)', () => {
  it('should create centered text bound to a shape and resize/re-center it when the shape is resized', () => {
    const square = createShapeElement('rect', {
      id: 'sq-1',
      x: 100,
      y: 100,
      width: 200,
      height: 100,
    });
    const centeredText = createCenteredTextForShape(square, 'Hello Square');
    expect(centeredText.parentId).toBe('sq-1');
    expect(centeredText.style.textAlign).toBe('center');
    expect(centeredText.width).toBe(176);
    expect(centeredText.x).toBe(112);

    const map = new Map<string, CanvasElement>([
      [square.id, square],
      [centeredText.id, centeredText],
    ]);

    // Moving the parent square also moves its bound centered text
    const moveOps = computeMoveOps(map, ['sq-1'], { x: 40, y: 20 });
    expect(moveOps).toHaveLength(2);
    const movedText = moveOps.find((o) => o.elementId === centeredText.id)!.after;
    expect(movedText.x).toBe(centeredText.x + 40);
    expect(movedText.y).toBe(centeredText.y + 20);

    // Resizing the parent square re-centers its bound text without altering fontSize
    const resizedSquare: CanvasElement = {
      ...square,
      width: 300,
      height: 200,
    };
    const resizedBatch = computeRelatedResizeElements(square, resizedSquare, map);
    expect(resizedBatch).toHaveLength(2);
    const resizedText = resizedBatch.find((el) => el.id === centeredText.id)!;
    expect(resizedText.width).toBe(276);
    expect(resizedText.style.fontSize).toBe(centeredText.style.fontSize);
  });

  it('should NOT resize child Fokeras when resizing a Thought Bubble container', () => {
    const bubble = createContainerElement({
      id: 'b-1',
      x: 50,
      y: 50,
      width: 500,
      height: 400,
      label: 'Bubble',
    });
    const fokera = createCardElement({
      id: 'f-1',
      x: 80,
      y: 100,
      width: 240,
      height: 150,
      parentId: 'b-1',
      title: 'Card',
      text: 'Body',
    });
    const map = new Map<string, CanvasElement>([
      [bubble.id, bubble],
      [fokera.id, fokera],
    ]);

    const resizedBubble: CanvasElement = { ...bubble, width: 800, height: 600 };
    const resizedBatch = computeRelatedResizeElements(bubble, resizedBubble, map);
    expect(resizedBatch).toHaveLength(1);
    expect(resizedBatch[0]!.id).toBe('b-1');
  });

  it('should align, distribute, duplicate, and copy/paste single and multiple elements', () => {
    const c1 = createCardElement({ id: 'c1', x: 50, y: 40, width: 100, height: 80, title: 'A', text: '' });
    const c2 = createCardElement({ id: 'c2', x: 180, y: 120, width: 100, height: 80, title: 'B', text: '' });
    const c3 = createCardElement({ id: 'c3', x: 450, y: 200, width: 100, height: 80, title: 'C', text: '' });
    const map = new Map<string, CanvasElement>([
      ['c1', c1],
      ['c2', c2],
      ['c3', c3],
    ]);

    const alignLeftOps = computeAlignElementsOps(map, ['c1', 'c2', 'c3'], 'left');
    expect(alignLeftOps.find((o) => o.elementId === 'c2')!.after.x).toBe(50);
    expect(alignLeftOps.find((o) => o.elementId === 'c3')!.after.x).toBe(50);

    const distHorizOps = computeDistributeElementsOps(map, ['c1', 'c2', 'c3'], 'horizontal');
    expect(distHorizOps).toHaveLength(1);
    expect(distHorizOps[0]!.elementId).toBe('c2');
    expect(distHorizOps[0]!.after.x).toBe(250);

    const clones = buildDuplicatedElements(map, ['c1']);
    expect(clones).toHaveLength(1);
    expect(clones[0]!.x).toBe(c1.x + 24);
    expect(clones[0]!.y).toBe(c1.y + 24);

    // Multi-element copy & paste at offset and at targetWorldPoint
    const clipboard = collectClipboardElements(map, ['c1', 'c2']);
    expect(clipboard).toHaveLength(2);
    const pastedAtOffset = buildPastedElements(map, clipboard, { offset: { x: 48, y: 48 } });
    expect(pastedAtOffset).toHaveLength(2);
    expect(pastedAtOffset[0]!.id).not.toBe('c1');
    expect(pastedAtOffset[0]!.x).toBe(c1.x + 48);
    expect(pastedAtOffset[1]!.x).toBe(c2.x + 48);

    const pastedAtPoint = buildPastedElements(map, clipboard, {
      targetWorldPoint: { x: 500, y: 500 },
    });
    expect(pastedAtPoint).toHaveLength(2);
  });
});

