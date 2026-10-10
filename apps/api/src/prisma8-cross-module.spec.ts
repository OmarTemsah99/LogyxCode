import { describe, it, expect, afterAll } from '@jest/globals';
import { and, or } from '@prisma/orm-postgres/orm-client';
import { prisma8 } from './lib/prisma8.js';
import { UploadContext } from './common/enums/db-enums.js';

describe('Prisma 8 Cross-Module Integration & Query Builder Verification', () => {
  afterAll(async () => {
    await prisma8.close();
  });

  describe('Uploads Module Queries', () => {
    it('should construct valid query for projectAttachments', () => {
      const query = prisma8.orm.public.Upload.where((u) =>
        and(u.projectId.eq('proj-123'), u.deletedAt.isNull()),
      ).orderBy((u) => u.createdAt.desc());

      expect(query).toBeDefined();
      expect(typeof (query as any).all).toBe('function');
    });

    it('should construct valid query for documentAttachments', () => {
      const query = prisma8.orm.public.Upload.where((u) =>
        and(u.documentId.eq('doc-123'), u.deletedAt.isNull()),
      ).orderBy((u) => u.createdAt.desc());

      expect(query).toBeDefined();
    });

    it('should construct valid query for oldAvatar', () => {
      const query = prisma8.orm.public.Upload.where((u) =>
        and(u.uploadedBy.eq('user-123'), u.context.eq(UploadContext.USER_AVATAR)),
      );

      expect(query).toBeDefined();
    });

    it('should construct valid query for deletedUploads', () => {
      const query = (
        prisma8.orm.public.Upload.where((u) =>
          u.deletedAt.isNotNull(),
        ) as any
      )
        .orderBy((u: any) => u.deletedAt.desc())
        .include('user');

      expect(query).toBeDefined();
    });
  });

  describe('Documents Module Queries', () => {
    it('should construct valid query for findMyDocuments with relation filter and projectId', () => {
      const workspaceId = 'ws-123';
      const projectId = 'proj-123';

      const query = prisma8.orm.public.Document.where((d) =>
        and(
          d.project.some((p) => p.organizationId.eq(workspaceId)),
          d.projectId.eq(projectId),
        ),
      ).orderBy((d) => d.createdAt.desc());

      expect(query).toBeDefined();
    });

    it('should construct valid query for findMyDocuments with workspace only', () => {
      const workspaceId = 'ws-123';

      const query = prisma8.orm.public.Document.where((d) =>
        d.project.some((p) => p.organizationId.eq(workspaceId)),
      ).orderBy((d) => d.createdAt.desc());

      expect(query).toBeDefined();
    });
  });

  describe('Fokera Module Queries', () => {
    it('should construct valid query for findMyFokeras with nested relation filter', () => {
      const workspaceId = 'ws-123';
      const projectId = 'proj-123';

      const query = prisma8.orm.public.Fokera.where((f) =>
        and(
          f.thoughtsBoard.some((tb) =>
            tb.project.some((p) => p.organizationId.eq(workspaceId)),
          ),
          f.thoughtsBoard.some((tb) => tb.projectId.eq(projectId)),
        ),
      )
        .select(
          'id',
          'thoughtsBoardId',
          'name',
          'positionX',
          'positionY',
          'width',
          'height',
          'color',
          'thoughtBubbleId',
          'createdAt',
          'updatedAt',
        )
        .orderBy((f) => f.createdAt.desc());

      expect(query).toBeDefined();
    });
  });

  describe('Search Module Queries', () => {
    it('should construct valid query for project search', () => {
      const query = prisma8.orm.public.Project.where((p) =>
        and(p.name.ilike('%test%'), p.deletedAt.isNull()),
      ).limit(10);

      expect(query).toBeDefined();
    });

    it('should construct valid query for folder search with relation include', () => {
      const query = (
        prisma8.orm.public.Folder.where((f) =>
          and(f.name.ilike('%test%'), f.deletedAt.isNull()),
        ) as any
      )
        .include('project')
        .limit(10);

      expect(query).toBeDefined();
    });

    it('should construct valid query for document search with rawContent and relation include', () => {
      const query = (
        prisma8.orm.public.Document.where((d) =>
          and(
            d.deletedAt.isNull(),
            or(d.name.ilike('%test%'), d.rawContent.ilike('%test%')),
          ),
        ) as any
      )
        .include('project')
        .limit(10);

      expect(query).toBeDefined();
    });
  });

  describe('Kanban Module Queries', () => {
    it('should construct valid query for tickets with all relation includes', () => {
      const query = (
        prisma8.orm.public.KanbanTicket.where((t) =>
          t.projectId.eq('proj-123'),
        ) as any
      )
        .include('ticketAssignees', (ta: any) =>
          ta.include('user', (u: any) =>
            u.select('id', 'name', 'email', 'image'),
          ),
        )
        .include('ticketWatchers', (tw: any) =>
          tw.include('user', (u: any) =>
            u.select('id', 'name', 'email', 'image'),
          ),
        )
        .include('ticketComments')
        .include('ticketAttachments')
        .include('ticketDocumentLinks')
        .include('ticketFokeraLinks');

      expect(query).toBeDefined();
    });

    it('should construct valid query for kanban column cleanup filter', () => {
      const query = prisma8.orm.public.KanbanColumn.where((col) =>
        or(
          col.name.in(['Completed', 'Done', 'Complete', 'Finished']),
          col.id.like('col_cmp_%'),
        ),
      ).select('id');

      expect(query).toBeDefined();
    });
  });

  describe('Dataloader Module Queries', () => {
    it('should construct valid groupBy aggregation query for document count', () => {
      const query = prisma8.orm.public.Document.where((d) =>
        and(d.projectId.in(['p1', 'p2']), d.deletedAt.isNull()),
      ).groupBy('projectId');

      expect(query).toBeDefined();
      expect(typeof (query as any).aggregate).toBe('function');
    });

    it('should construct valid query for ticket assignees with user include', () => {
      const query = (
        prisma8.orm.public.TicketAssignee.where((ta) =>
          ta.ticketId.in(['t1', 't2']),
        ) as any
      ).include('user', (u: any) => u.select('id', 'name', 'email', 'image'));

      expect(query).toBeDefined();
    });
  });
});
