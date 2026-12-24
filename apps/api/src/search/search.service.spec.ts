import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { GraphQLError } from 'graphql';
import {
  UnauthorizedError,
  type ActorContext,
  type CoreRepositories,
  type OrganizationEntity,
  type ResolvedWorkspaceResource,
  type WorkspaceContextSnapshot,
  type WorkspaceSearchResult,
} from '@logyx/core';
import { CORE_REPOSITORIES, LOGYX_KERNEL } from '../core/core.tokens.js';
import { SearchService } from './search.service.js';

type KernelDispatchFn = (
  name: string,
  rawInput: unknown,
  actor: ActorContext,
) => Promise<unknown>;

function makeOrg(id: string): OrganizationEntity {
  return {
    id,
    name: `Org ${id}`,
    slug: id,
    logo: null,
    metadata: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  };
}

describe('SearchService', () => {
  let service: SearchService;
  let mockKernel: {
    executeQuery: jest.MockedFunction<KernelDispatchFn>;
  };
  let mockListByUserId: jest.MockedFunction<
    CoreRepositories['organizations']['listByUserId']
  >;

  beforeEach(async () => {
    mockKernel = {
      executeQuery: jest.fn<KernelDispatchFn>(),
    };
    mockListByUserId = jest.fn<
      CoreRepositories['organizations']['listByUserId']
    >();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SearchService,
        { provide: LOGYX_KERNEL, useValue: mockKernel },
        {
          provide: CORE_REPOSITORIES,
          useValue: {
            organizations: {
              listByUserId: mockListByUserId,
            },
          } as unknown as CoreRepositories,
        },
      ],
    }).compile();

    service = module.get<SearchService>(SearchService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getUserOrgIds', () => {
    it('should return array of organization ids for user', async () => {
      mockListByUserId.mockResolvedValue([makeOrg('org1'), makeOrg('org2')]);

      const result = await service.getUserOrgIds('u1');

      expect(result).toEqual(['org1', 'org2']);
      expect(mockListByUserId).toHaveBeenCalledWith('u1');
    });
  });

  describe('searchWorkspace', () => {
    it('should map UnauthorizedError from kernel to GraphQLError', async () => {
      mockKernel.executeQuery.mockRejectedValue(
        new UnauthorizedError(
          'Unauthorized: You are not a member of this workspace',
        ),
      );

      await expect(service.searchWorkspace('u1', 'test', 'org2')).rejects.toThrow(
        GraphQLError,
      );
    });

    it('should dispatch search.workspace with only defined optional parameters', async () => {
      const results: WorkspaceSearchResult[] = [
        {
          id: 'p1',
          type: 'project',
          title: 'Project Alpha',
          excerpt: 'Project Alpha',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ];
      mockKernel.executeQuery.mockResolvedValue(results);

      const response = await service.searchWorkspace('u1', 'Alpha');

      expect(response).toEqual(results);
      expect(mockKernel.executeQuery).toHaveBeenCalledWith(
        'search.workspace',
        { query: 'Alpha' },
        expect.objectContaining({ userId: 'u1', mode: 'cloud' }),
      );
    });

    it('should forward workspaceId, type, limit, and explicit actor', async () => {
      const actor: ActorContext = {
        userId: 'u1',
        name: 'User 1',
        email: 'u1@test.com',
        emailVerified: true,
        activeOrganizationId: 'org1',
        mode: 'cloud',
        readOnly: true,
      };
      mockKernel.executeQuery.mockResolvedValue([]);

      await service.searchWorkspace('u1', 'Test', 'org1', 'document', 10, actor);

      expect(mockKernel.executeQuery).toHaveBeenCalledWith(
        'search.workspace',
        {
          query: 'Test',
          workspaceId: 'org1',
          type: 'document',
          limit: 10,
        },
        actor,
      );
    });
  });

  describe('resolveResource', () => {
    it('should dispatch search.resolveResource and return resolved resource', async () => {
      const resolved: ResolvedWorkspaceResource = {
        id: 'd1',
        name: 'Design Doc',
      };
      mockKernel.executeQuery.mockResolvedValue(resolved);

      const result = await service.resolveResource(
        'u1',
        'Design',
        'document',
        'p1',
        'org1',
      );

      expect(result).toEqual(resolved);
      expect(mockKernel.executeQuery).toHaveBeenCalledWith(
        'search.resolveResource',
        {
          hint: 'Design',
          type: 'document',
          projectId: 'p1',
          workspaceId: 'org1',
        },
        expect.objectContaining({ userId: 'u1', mode: 'cloud' }),
      );
    });

    it('should omit undefined optional arguments and map errors', async () => {
      mockKernel.executeQuery.mockRejectedValue(
        new UnauthorizedError('Unauthorized'),
      );

      await expect(
        service.resolveResource('u1', 'Specs', 'folder'),
      ).rejects.toThrow(GraphQLError);
      expect(mockKernel.executeQuery).toHaveBeenCalledWith(
        'search.resolveResource',
        { hint: 'Specs', type: 'folder' },
        expect.objectContaining({ userId: 'u1', mode: 'cloud' }),
      );
    });
  });

  describe('buildWorkspaceContext', () => {
    it('should dispatch search.workspaceContext and return snapshot', async () => {
      const snapshot: WorkspaceContextSnapshot = {
        active_workspace: {
          id: 'org1',
          name: 'Workspace 1',
          slug: 'workspace-1',
        },
        recent: [
          {
            id: 'd1',
            type: 'document',
            title: 'Recent Doc',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        pinned: [{ id: 'd1', type: 'document', title: 'Recent Doc' }],
      };
      mockKernel.executeQuery.mockResolvedValue(snapshot);

      const ctx = await service.buildWorkspaceContext('u1');

      expect(ctx).toEqual(snapshot);
      expect(mockKernel.executeQuery).toHaveBeenCalledWith(
        'search.workspaceContext',
        {},
        expect.objectContaining({ userId: 'u1', mode: 'cloud' }),
      );
    });

    it('should map UnauthorizedError to GraphQLError', async () => {
      mockKernel.executeQuery.mockRejectedValue(
        new UnauthorizedError('Unauthorized'),
      );

      await expect(service.buildWorkspaceContext('u1')).rejects.toThrow(
        GraphQLError,
      );
    });
  });
});
