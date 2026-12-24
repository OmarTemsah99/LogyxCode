import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
  type ActorContext,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { DocumentsService } from './documents.service.js';

const testActor: ActorContext = {
  userId: 'u1',
  name: 'Alice',
  email: 'alice@example.com',
  emailVerified: true,
  activeOrganizationId: 'org1',
  mode: 'cloud',
  readOnly: false,
};

type KernelExecFn = (
  name: string,
  rawInput: unknown,
  actor: ActorContext | null,
) => Promise<unknown>;

describe('DocumentsService', () => {
  let service: DocumentsService;
  let mockKernel: {
    executeCommand: jest.Mock<KernelExecFn>;
    executeQuery: jest.Mock<KernelExecFn>;
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockKernel = {
      executeCommand: jest.fn<KernelExecFn>(),
      executeQuery: jest.fn<KernelExecFn>(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DocumentsService,
        { provide: LOGYX_KERNEL, useValue: mockKernel },
      ],
    }).compile();

    service = module.get<DocumentsService>(DocumentsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('document', () => {
    it('should query documents.findOne when id is provided', async () => {
      const doc = { id: 'd1', name: 'Doc 1' };
      mockKernel.executeQuery.mockResolvedValue(doc);

      const result = await service.document({ id: 'd1' }, testActor);
      expect(result).toEqual(doc);
      expect(mockKernel.executeQuery).toHaveBeenCalledWith(
        'documents.findOne',
        { id: 'd1' },
        testActor,
      );
    });

    it('should query documents.findBySid when sid is provided', async () => {
      const doc = { id: 'd1', sid: 7 };
      mockKernel.executeQuery.mockResolvedValue(doc);

      const result = await service.document({ sid: 7 }, testActor);
      expect(result).toEqual(doc);
      expect(mockKernel.executeQuery).toHaveBeenCalledWith(
        'documents.findBySid',
        { sid: 7 },
        testActor,
      );
    });

    it('should throw BadRequestException when neither id nor sid is provided', async () => {
      await expect(service.document({}, testActor)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should map NotFoundError to NotFoundException', async () => {
      mockKernel.executeQuery.mockRejectedValue(
        new NotFoundError('Document not found'),
      );

      await expect(
        service.document({ id: 'missing' }, testActor),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('documents', () => {
    it('should query documents.list with includeContent defaulting to false', async () => {
      const docs = [{ id: 'd1', name: 'Doc 1' }];
      mockKernel.executeQuery.mockResolvedValue(docs);

      const result = await service.documents(
        { workspaceId: 'org1', projectId: 'p1' },
        testActor,
      );
      expect(result).toEqual(docs);
      expect(mockKernel.executeQuery).toHaveBeenCalledWith(
        'documents.list',
        {
          workspaceId: 'org1',
          projectId: 'p1',
          skip: undefined,
          take: undefined,
          includeContent: false,
        },
        testActor,
      );
    });
  });

  describe('createDocument', () => {
    it('should execute documents.create with normalized optional fields', async () => {
      const doc = { id: 'd1', name: 'New Doc', projectId: 'p1' };
      mockKernel.executeCommand.mockResolvedValue(doc);

      const result = await service.createDocument(
        { name: 'New Doc', projectId: 'p1', rawContent: null, folderId: 'f1' },
        testActor,
      );
      expect(result).toEqual(doc);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'documents.create',
        {
          name: 'New Doc',
          rawContent: undefined,
          content: undefined,
          projectId: 'p1',
          folderId: 'f1',
        },
        testActor,
      );
    });

    it('should default missing name to Untitled', async () => {
      mockKernel.executeCommand.mockResolvedValue({ id: 'd1' });

      await service.createDocument({ projectId: 'p1' }, testActor);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'documents.create',
        expect.objectContaining({ name: 'Untitled', projectId: 'p1' }),
        testActor,
      );
    });
  });

  describe('update / rename / move / reorder', () => {
    it('should execute documents.update', async () => {
      const doc = { id: 'd1', name: 'Updated' };
      mockKernel.executeCommand.mockResolvedValue(doc);

      const result = await service.updateDocument(
        { where: { id: 'd1' }, data: { name: 'Updated', updatedBy: 'u1' } },
        testActor,
      );
      expect(result).toEqual(doc);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'documents.update',
        {
          id: 'd1',
          name: 'Updated',
          rawContent: undefined,
          content: undefined,
          projectId: undefined,
          folderId: undefined,
        },
        testActor,
      );
    });

    it('should execute documents.rename', async () => {
      mockKernel.executeCommand.mockResolvedValue({ id: 'd1', name: 'Renamed' });
      await service.renameDocument('d1', 'Renamed', testActor);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'documents.rename',
        { id: 'd1', name: 'Renamed' },
        testActor,
      );
    });

    it('should execute documents.move', async () => {
      mockKernel.executeCommand.mockResolvedValue({ id: 'd1', folderId: null });
      await service.moveDocument('d1', null, testActor);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'documents.move',
        { id: 'd1', folderId: null },
        testActor,
      );
    });

    it('should execute documents.reorder', async () => {
      mockKernel.executeCommand.mockResolvedValue([]);
      const items = [{ id: 'd1', order: 0 }];
      await expect(
        service.reorderDocuments('org1', items, testActor),
      ).resolves.toEqual([]);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'documents.reorder',
        { workspaceId: 'org1', items },
        testActor,
      );
    });
  });

  describe('syncDocumentBlocks', () => {
    it('should execute documents.syncBlocks', async () => {
      const updated = { id: 'd1', version: 2 };
      const changes = [{ id: 'b1', type: 'paragraph' }];
      mockKernel.executeCommand.mockResolvedValue(updated);

      const result = await service.syncDocumentBlocks(
        'd1',
        1,
        changes,
        testActor,
      );
      expect(result).toEqual(updated);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'documents.syncBlocks',
        { docId: 'd1', clientVersion: 1, changes },
        testActor,
      );
    });

    it('should map ConflictError to GraphQLError preserving extensions.response', async () => {
      const details = { currentDoc: { id: 'd1', version: 3 }, version: 3 };
      mockKernel.executeCommand.mockRejectedValue(
        new ConflictError('Conflict Exception', details),
      );

      await expect(
        service.syncDocumentBlocks('d1', 1, [], testActor),
      ).rejects.toMatchObject({
        message: 'Conflict Exception',
        extensions: { code: 'CONFLICT', response: details },
      });
    });

    it('should map ForbiddenError and UnauthorizedError cleanly', async () => {
      mockKernel.executeCommand.mockRejectedValueOnce(
        new ForbiddenError('Denied'),
      );
      await expect(
        service.syncDocumentBlocks('d1', 1, [], testActor),
      ).rejects.toThrow(ForbiddenException);

      mockKernel.executeCommand.mockRejectedValueOnce(
        new UnauthorizedError('No access'),
      );
      await expect(
        service.syncDocumentBlocks('d1', 1, [], testActor),
      ).rejects.toThrow(GraphQLError);
    });
  });

  describe('delete / restore / deletedDocuments', () => {
    it('should soft delete a document', async () => {
      mockKernel.executeCommand.mockResolvedValue({ id: 'd1' });
      await service.deleteDocument({ id: 'd1' }, testActor);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'documents.softDelete',
        { id: 'd1' },
        testActor,
      );
    });

    it('should reject deleteDocument without id', async () => {
      await expect(service.deleteDocument({}, testActor)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should restore a document', async () => {
      mockKernel.executeCommand.mockResolvedValue({ id: 'd1' });
      await service.restoreDocument({ id: 'd1' }, testActor);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'documents.restore',
        { id: 'd1' },
        testActor,
      );
    });

    it('should reject restoreDocument without id', async () => {
      await expect(service.restoreDocument({}, testActor)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should query deletedDocuments', async () => {
      const docs = [{ id: 'd1', deletedAt: new Date() }];
      mockKernel.executeQuery.mockResolvedValue(docs);
      const result = await service.deletedDocuments('org1', testActor);
      expect(result).toEqual(docs);
      expect(mockKernel.executeQuery).toHaveBeenCalledWith(
        'documents.deleted',
        { workspaceId: 'org1' },
        testActor,
      );
    });
  });

  describe('purge functionality', () => {
    it('should execute documents.purgeExpired with system actor', async () => {
      mockKernel.executeCommand.mockResolvedValue(5);
      const result = await service.purgeExpiredDocuments();
      expect(result).toBe(5);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'documents.purgeExpired',
        {},
        expect.objectContaining({ userId: 'system', mode: 'cloud' }),
      );
    });

    it('should execute documents.purgeExpiredOps with system actor', async () => {
      mockKernel.executeCommand.mockResolvedValue(10);
      const result = await service.purgeExpiredDocumentOperations();
      expect(result).toBe(10);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'documents.purgeExpiredOps',
        {},
        expect.objectContaining({ userId: 'system', mode: 'cloud' }),
      );
    });
  });

  describe('links and knowledge graph', () => {
    it('should execute documents.syncLinks and map ValidationError to BadRequestException', async () => {
      mockKernel.executeCommand.mockResolvedValueOnce(true);
      await expect(
        service.syncDocumentLinks('s1', 'p1', ['t2'], testActor),
      ).resolves.toBe(true);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'documents.syncLinks',
        { sourceId: 's1', projectId: 'p1', newTargetIds: ['t2'] },
        testActor,
      );

      mockKernel.executeCommand.mockRejectedValueOnce(
        new ValidationError('Project mismatch'),
      );
      await expect(
        service.syncDocumentLinks('s1', 'p2', [], testActor),
      ).rejects.toThrow(BadRequestException);
    });

    it('should query documents.graph, documents.backlinks, and documents.outgoingLinks', async () => {
      mockKernel.executeQuery
        .mockResolvedValueOnce({ nodes: [], edges: [] })
        .mockResolvedValueOnce([{ id: 's1' }])
        .mockResolvedValueOnce([{ id: 't1' }]);

      await expect(
        service.getDocumentGraph('p1', 'org1', testActor),
      ).resolves.toEqual({ nodes: [], edges: [] });
      await expect(
        service.getDocumentBacklinks('d1', testActor),
      ).resolves.toEqual([{ id: 's1' }]);
      await expect(
        service.getDocumentOutgoingLinks('d1', testActor),
      ).resolves.toEqual([{ id: 't1' }]);

      expect(mockKernel.executeQuery).toHaveBeenNthCalledWith(
        1,
        'documents.graph',
        { projectId: 'p1', workspaceId: 'org1' },
        testActor,
      );
      expect(mockKernel.executeQuery).toHaveBeenNthCalledWith(
        2,
        'documents.backlinks',
        { documentId: 'd1' },
        testActor,
      );
      expect(mockKernel.executeQuery).toHaveBeenNthCalledWith(
        3,
        'documents.outgoingLinks',
        { documentId: 'd1' },
        testActor,
      );
    });
  });

  describe('share and cache compatibility', () => {
    it('should execute share commands', async () => {
      mockKernel.executeCommand
        .mockResolvedValueOnce('http://localhost:3001/share/tok')
        .mockResolvedValueOnce(true);

      await expect(service.generateShareLink('d1', testActor)).resolves.toBe(
        'http://localhost:3001/share/tok',
      );
      await expect(service.revokeShareLink('d1', testActor)).resolves.toBe(true);
    });

    it('should query documents.publicByToken with anonymous actor by default', async () => {
      const doc = { id: 'd1', isPublic: true };
      mockKernel.executeQuery.mockResolvedValue(doc);

      const result = await service.publicDocument('token123');
      expect(result).toEqual(doc);
      expect(mockKernel.executeQuery).toHaveBeenCalledWith(
        'documents.publicByToken',
        { shareToken: 'token123' },
        expect.objectContaining({ userId: 'anonymous', readOnly: true }),
      );
    });

    it('should expose no-op cache invalidation methods', () => {
      expect(() => service.clearDocumentGraphCache('p1')).not.toThrow();
      expect(() => service.clearPublicDocumentCache('tok')).not.toThrow();
    });
  });
});
