import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { toActorContext } from '../core/actor-context.helper.js';
import { pubSub } from '../pubsub.js';
import { BoardElementsResolver } from './board-elements.resolver.js';
import {
  BoardElementsService,
  computeCollaboratorColor,
} from './board-elements.service.js';

describe('BoardElementsResolver & Presence Collaboration', () => {
  let service: {
    getBoardElements: jest.MockedFunction<
      BoardElementsService['getBoardElements']
    >;
    applyBoardOps: jest.MockedFunction<BoardElementsService['applyBoardOps']>;
    buildPresenceEvent: jest.MockedFunction<
      BoardElementsService['buildPresenceEvent']
    >;
    verifyReadAccess: jest.MockedFunction<
      BoardElementsService['verifyReadAccess']
    >;
  };
  let resolver: BoardElementsResolver;
  let publishSpy: ReturnType<typeof jest.spyOn>;

  beforeEach(() => {
    service = {
      getBoardElements: jest.fn<BoardElementsService['getBoardElements']>(),
      applyBoardOps: jest.fn<BoardElementsService['applyBoardOps']>(),
      buildPresenceEvent: jest.fn<BoardElementsService['buildPresenceEvent']>(),
      verifyReadAccess: jest.fn<BoardElementsService['verifyReadAccess']>(),
    };
    resolver = new BoardElementsResolver(
      service as unknown as BoardElementsService,
    );
    publishSpy = jest.spyOn(pubSub, 'publish').mockResolvedValue(undefined);
  });

  it('should delegate boardElements query with ActorContext and shareToken', async () => {
    const elements = [{ id: 'rect-1' }] as unknown as Awaited<
      ReturnType<BoardElementsService['getBoardElements']>
    >;
    service.getBoardElements.mockResolvedValueOnce(elements);

    const result = await resolver.boardElements(
      undefined,
      'board-collab',
      2,
      'tok-1',
    );
    expect(result).toEqual(elements);
    expect(service.getBoardElements).toHaveBeenCalledWith(
      'board-collab',
      undefined,
      2,
      'tok-1',
      null,
    );
  });

  it('should delegate applyBoardOps without duplicate pubSub.publish calls', async () => {
    const session = {
      user: {
        id: 'user-1',
        name: 'Alice',
        email: 'alice@logyx.dev',
        emailVerified: true,
      },
      session: { activeOrganizationId: 'org-1' },
    } as unknown as UserSession;
    const ops = [
      {
        id: 'rect-1',
        type: 'rect',
        parentId: null,
        index: 'a0',
        version: 1,
        versionNonce: 100,
        isDeleted: false,
        data: { x: 20, y: 30, width: 100, height: 80 },
      },
    ];
    const expected = { seq: 2, accepted: [], rejected: [] };
    service.applyBoardOps.mockResolvedValueOnce(expected);

    const result = await resolver.applyBoardOps(
      session,
      'board-collab',
      ops,
      'client-1',
    );

    expect(result).toEqual(expected);
    expect(service.applyBoardOps).toHaveBeenCalledWith(
      'board-collab',
      ops,
      'user-1',
      toActorContext(session),
      'client-1',
    );
    expect(publishSpy).not.toHaveBeenCalled();
  });

  it('should delegate updateBoardPresence without duplicate publish and authorize subscriptions', async () => {
    const session = {
      user: {
        id: 'user-2',
        name: 'Bob',
        email: 'bob@logyx.dev',
        emailVerified: true,
      },
      session: { activeOrganizationId: 'org-1' },
    } as unknown as UserSession;
    const input = {
      boardId: 'board-collab',
      cursorX: 150,
      cursorY: 260,
      selectedIds: ['rect-1'],
    };
    const presence = {
      boardId: 'board-collab',
      userId: 'user-2',
      name: 'Bob',
      color: computeCollaboratorColor('user-2'),
      cursor: { x: 150, y: 260 },
      selectedIds: ['rect-1'],
      updatedAt: 1,
    };
    service.buildPresenceEvent.mockResolvedValueOnce(presence);
    service.verifyReadAccess.mockResolvedValue({} as Awaited<
      ReturnType<BoardElementsService['verifyReadAccess']>
    >);

    const result = await resolver.updateBoardPresence(session, input);
    expect(result).toEqual(presence);
    expect(service.buildPresenceEvent).toHaveBeenCalledWith(
      input,
      session.user,
      toActorContext(session),
    );
    expect(publishSpy).not.toHaveBeenCalled();

    const opsIterator = await resolver.boardOps('board-collab', session);
    expect(opsIterator).toBeDefined();

    const presenceIterator = await resolver.boardPresence(
      'board-collab',
      session,
    );
    expect(presenceIterator).toBeDefined();
    expect(service.verifyReadAccess).toHaveBeenCalledWith(
      'board-collab',
      'user-2',
    );
  });
});
