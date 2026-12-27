import {
  createArrowElement,
  createCardElement,
  createContainerElement,
  createShapeElement,
} from '@logyx/canvas-core';
import {
  boardElementRowToCanvasElement,
  canvasElementToBoardElementOpInput,
  GraphqlPersistenceAdapter,
  type GqlBoardElementRow,
} from './graphqlPersistenceAdapter';

function buildMockRow(
  overrides: Partial<GqlBoardElementRow> = {},
): GqlBoardElementRow {
  return {
    __typename: 'BoardElement',
    id: 'el-1',
    thoughtsBoardId: 'board-1',
    type: 'card',
    parentId: 'container-1',
    index: 'a1',
    version: 2,
    versionNonce: 12345,
    seq: 7,
    isDeleted: false,
    createdById: 'user-1',
    createdAt: new Date('2026-10-17T00:00:00.000Z'),
    updatedAt: new Date('2026-10-17T01:00:00.000Z'),
    data: {
      x: 120,
      y: 240,
      width: 300,
      height: 180,
      angle: 0,
      seed: 999,
      locked: false,
      title: 'Architecture Note',
      text: 'Syncs with Fokera table',
      style: {
        stroke: '#f8fafc',
        fill: 'transparent',
        strokeWidth: 2,
        strokeStyle: 'solid',
        roughness: 1.4,
        opacity: 1,
        fontFamily: 'Caveat',
        fontSize: 18,
        textAlign: 'left',
        roundness: 12,
      },
      meta: { fokeraId: 'fok-1' },
    },
    ...overrides,
  };
}

describe('graphqlPersistenceAdapter', () => {
  it('should round-trip card, container, arrow, and shape elements between CanvasElement and GqlBoardElementRow', () => {
    const card = createCardElement({
      id: 'card-1',
      x: 50,
      y: 75,
      width: 280,
      height: 160,
      parentId: 'bubble-1',
      title: 'My Card',
      text: 'Hello canvas',
      index: 'a1',
    });
    const opInput = canvasElementToBoardElementOpInput(card);
    expect(opInput.id).toBe('card-1');
    expect(opInput.type).toBe('card');
    expect(opInput.parentId).toBe('bubble-1');

    const hydrated = boardElementRowToCanvasElement(
      buildMockRow({
        id: opInput.id,
        type: opInput.type,
        parentId: opInput.parentId ?? null,
        index: opInput.index,
        version: opInput.version,
        versionNonce: opInput.versionNonce,
        isDeleted: Boolean(opInput.isDeleted),
        data: opInput.data,
      }),
    );
    expect(hydrated.type).toBe('card');
    if (hydrated.type === 'card') {
      expect(hydrated.title).toBe('My Card');
      expect(hydrated.text).toBe('Hello canvas');
      expect(hydrated.x).toBe(50);
      expect(hydrated.y).toBe(75);
      expect(hydrated.parentId).toBe('bubble-1');
    }

    const container = createContainerElement({
      id: 'bubble-1',
      x: 10,
      y: 20,
      width: 500,
      height: 400,
      label: 'Cluster',
    });
    const containerOp = canvasElementToBoardElementOpInput(container);
    const hydratedContainer = boardElementRowToCanvasElement(
      buildMockRow({
        id: containerOp.id,
        type: containerOp.type,
        parentId: null,
        data: containerOp.data,
      }),
    );
    expect(hydratedContainer.type).toBe('container');

    const arrow = createArrowElement({
      id: 'arrow-1',
      x: 10,
      y: 20,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 50 },
      ],
      startBinding: { elementId: 'card-1', focus: 0, gap: 6, side: 'right' },
      endBinding: { elementId: 'bubble-1', focus: 0, gap: 6, side: 'left' },
    });
    const arrowOp = canvasElementToBoardElementOpInput(arrow);
    const hydratedArrow = boardElementRowToCanvasElement(
      buildMockRow({
        id: arrowOp.id,
        type: arrowOp.type,
        parentId: null,
        data: arrowOp.data,
      }),
    );
    expect(hydratedArrow.type).toBe('arrow');
    if (hydratedArrow.type === 'arrow') {
      expect(hydratedArrow.startBinding?.side).toBe('right');
      expect(hydratedArrow.endBinding?.side).toBe('left');
    }

    const shape = createShapeElement('diamond', {
      id: 'diamond-1',
      x: 200,
      y: 300,
      label: 'Decision',
    });
    const shapeOp = canvasElementToBoardElementOpInput(shape);
    const hydratedShape = boardElementRowToCanvasElement(
      buildMockRow({
        id: shapeOp.id,
        type: shapeOp.type,
        parentId: null,
        data: shapeOp.data,
      }),
    );
    expect(hydratedShape.type).toBe('diamond');
  });

  it('should load board elements and compute the highest seq in loadBoard', async () => {
    const fetchElements = jest.fn().mockResolvedValue({
      boardElements: [
        buildMockRow({ id: 'el-1', seq: 4 }),
        buildMockRow({ id: 'el-2', seq: 11 }),
      ],
    });
    const mutateOps = jest.fn();

    const adapter = new GraphqlPersistenceAdapter({
      fetchElements,
      mutateOps,
      shareToken: 'tok-123',
    });

    const envelope = await adapter.loadBoard('board-1', 2);
    expect(fetchElements).toHaveBeenCalledWith({
      boardId: 'board-1',
      sinceSeq: 2,
      shareToken: 'tok-123',
    });
    expect(envelope.seq).toBe(11);
    expect(envelope.elements).toHaveLength(2);
  });

  it('should send ops in applyOps and map acceptedIds and rejectedElements', async () => {
    const fetchElements = jest.fn();
    const rejectedRow = buildMockRow({
      id: 'el-rejected',
      version: 9,
      versionNonce: 100,
      seq: 15,
    });
    const mutateOps = jest.fn().mockResolvedValue({
      applyBoardOps: {
        seq: 16,
        accepted: [buildMockRow({ id: 'el-accepted', seq: 16 })],
        rejected: [rejectedRow],
      },
    });

    const adapter = new GraphqlPersistenceAdapter({
      fetchElements,
      mutateOps,
    });

    const card = createCardElement({
      id: 'el-accepted',
      x: 0,
      y: 0,
      title: 'Accepted',
    });
    const result = await adapter.applyOps('board-1', [card]);

    expect(mutateOps).toHaveBeenCalledTimes(1);
    expect(result.seq).toBe(16);
    expect(result.acceptedIds).toEqual(['el-accepted']);
    expect(result.acceptedElements).toHaveLength(1);
    expect(result.acceptedElements?.[0]?.id).toBe('el-accepted');
    expect(result.rejectedElements).toHaveLength(1);
    expect(result.rejectedElements[0]?.id).toBe('el-rejected');
    expect(result.rejectedElements[0]?.version).toBe(9);
  });
});
