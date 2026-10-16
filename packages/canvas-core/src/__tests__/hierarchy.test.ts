import { describe, expect, it } from '@jest/globals';
import {
  canSetParent,
  findContainingContainer,
  findOutermostCollapsedAncestor,
  getSubtreeIds,
  getSubtreeSummary,
  projectVisibleElements,
  resolveArrowEndpoints,
} from '../hierarchy/hierarchy.js';
import {
  createArrowElement,
  createCardElement,
  createContainerElement,
  type CanvasElement,
} from '../model/types.js';

describe('nested collapsible container hierarchy', () => {
  it('should prevent self-parenting, non-container parenting, and ancestor cycles', () => {
    const outer = createContainerElement({ id: 'b-outer', x: 0, y: 0, width: 800, height: 600 });
    const inner = createContainerElement({
      id: 'b-inner',
      x: 50,
      y: 50,
      width: 400,
      height: 300,
      parentId: 'b-outer',
    });
    const card = createCardElement({ id: 'card-1', x: 80, y: 80, parentId: 'b-inner' });

    const map = new Map<string, CanvasElement>([
      [outer.id, outer],
      [inner.id, inner],
      [card.id, card],
    ]);

    expect(canSetParent(map, outer.id, outer.id)).toBe(false);
    expect(canSetParent(map, outer.id, inner.id)).toBe(false);
    expect(canSetParent(map, outer.id, card.id)).toBe(false);
    expect(canSetParent(map, card.id, outer.id)).toBe(true);
    expect(canSetParent(map, inner.id, null)).toBe(true);
  });

  it('should project visible elements by hiding descendants of collapsed containers and support expandAll for export', () => {
    const parentBubble = createContainerElement({
      id: 'b-parent',
      x: 0,
      y: 0,
      collapsed: true,
      index: 'a0',
    });
    const childBubble = createContainerElement({
      id: 'b-child',
      x: 40,
      y: 40,
      parentId: 'b-parent',
      collapsed: false,
      index: 'a1',
    });
    const nestedCard = createCardElement({
      id: 'f-nested',
      x: 60,
      y: 60,
      parentId: 'b-child',
      index: 'a2',
    });
    const outsideCard = createCardElement({
      id: 'f-outside',
      x: 900,
      y: 100,
      index: 'a3',
    });

    const map = new Map<string, CanvasElement>([
      [parentBubble.id, parentBubble],
      [childBubble.id, childBubble],
      [nestedCard.id, nestedCard],
      [outsideCard.id, outsideCard],
    ]);

    expect(getSubtreeIds(map, 'b-parent')).toEqual(['b-child', 'f-nested']);
    expect(getSubtreeSummary(map, 'b-parent')).toEqual({
      directChildCount: 1,
      totalDescendantCount: 2,
      cardCount: 1,
      nestedContainerCount: 1,
    });
    expect(findOutermostCollapsedAncestor(map, 'f-nested')?.id).toBe('b-parent');

    const visibleOnCanvas = projectVisibleElements(map);
    expect(visibleOnCanvas.map((e) => e.id)).toEqual(['b-parent', 'f-outside']);

    const visibleForExport = projectVisibleElements(map, { expandAll: true });
    expect(visibleForExport.map((e) => e.id)).toEqual([
      'b-parent',
      'b-child',
      'f-nested',
      'f-outside',
    ]);
  });

  it('should proxy arrow endpoints to the collapsed container border when a bound Fokera is hidden', () => {
    const collapsedBubble = createContainerElement({
      id: 'b-collapsed',
      x: 100,
      y: 100,
      collapsed: true,
    });
    const hiddenCard = createCardElement({
      id: 'f-hidden',
      x: 140,
      y: 140,
      parentId: 'b-collapsed',
    });
    const externalCard = createCardElement({
      id: 'f-external',
      x: 700,
      y: 100,
      width: 200,
      height: 100,
    });
    const redString = createArrowElement({
      id: 'edge-1',
      x: 0,
      y: 0,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      startBinding: { elementId: 'f-hidden', focus: 0, gap: 4 },
      endBinding: { elementId: 'f-external', focus: 0, gap: 4 },
    });

    const map = new Map<string, CanvasElement>([
      [collapsedBubble.id, collapsedBubble],
      [hiddenCard.id, hiddenCard],
      [externalCard.id, externalCard],
      [redString.id, redString],
    ]);

    const resolvedCollapsed = resolveArrowEndpoints(redString, map);
    expect(resolvedCollapsed).not.toBeNull();
    expect(resolvedCollapsed?.isStartProxied).toBe(true);
    expect(resolvedCollapsed?.startElementId).toBe('b-collapsed');
    expect(resolvedCollapsed?.endElementId).toBe('f-external');

    const resolvedExpanded = resolveArrowEndpoints(redString, map, { expandAll: true });
    expect(resolvedExpanded?.isStartProxied).toBe(false);
    expect(resolvedExpanded?.startElementId).toBe('f-hidden');
  });

  it('should find the innermost containing container when dropping an element', () => {
    const outer = createContainerElement({
      id: 'outer',
      x: 0,
      y: 0,
      width: 1000,
      height: 800,
    });
    const inner = createContainerElement({
      id: 'inner',
      x: 100,
      y: 100,
      width: 500,
      height: 400,
      parentId: 'outer',
    });
    const card = createCardElement({
      id: 'card',
      x: 150,
      y: 150,
      width: 200,
      height: 120,
    });

    const map = new Map<string, CanvasElement>([
      [outer.id, outer],
      [inner.id, inner],
      [card.id, card],
    ]);

    expect(findContainingContainer(map, card)?.id).toBe('inner');
  });
});
