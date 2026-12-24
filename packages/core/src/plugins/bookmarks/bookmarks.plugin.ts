import { z } from 'zod';
import { NotFoundError, UnauthorizedError } from '../../errors/domain-errors.js';
import type { LogyxPlugin } from '../../kernel/types.js';

const toggleBookmarkInputSchema = z.object({
  documentId: z.string().min(1),
});

const listMyBookmarksInputSchema = z.object({
  projectId: z.string().min(1).optional(),
});

const isBookmarkedInputSchema = z.object({
  documentId: z.string().min(1),
});

export function createBookmarksPlugin(): LogyxPlugin {
  return {
    id: 'core.bookmarks',
    name: 'Logyx Bookmarks',
    version: '0.1.0',
    permissions: [
      'persistence:bookmarks',
      'persistence:documents',
      'persistence:workspace',
    ],
    setup(ctx): void {
      ctx.registerCommand<{ documentId: string }, { bookmarked: boolean }>({
        name: 'bookmarks.toggle',
        inputSchema: toggleBookmarkInputSchema,
        syncEntity: 'bookmark',
        extractSyncRecord: (input, output) => ({
          entityId: input.documentId,
          operation: output.bookmarked ? 'upsert' : 'delete',
          payload: { documentId: input.documentId, bookmarked: output.bookmarked },
        }),
        handler: async (input, actor) => {
          const existing = await ctx.adapters.repos.bookmarks.findByUserAndDocument(
            actor.userId,
            input.documentId,
          );
          if (existing) {
            await ctx.adapters.repos.bookmarks.deleteById(existing.id);
            return { bookmarked: false };
          }

          const document = await ctx.adapters.repos.documents.findById(
            input.documentId,
            { includeDeleted: true },
          );
          if (!document) {
            throw new NotFoundError('Document not found');
          }

          if (!document.isPublic) {
            const project = await ctx.adapters.repos.projects.findById(
              document.projectId,
            );
            if (!project) {
              throw new UnauthorizedError('Unauthorized');
            }
            const member = await ctx.adapters.repos.memberships.findMember(
              project.organizationId,
              actor.userId,
            );
            if (!member) {
              throw new UnauthorizedError('Unauthorized');
            }
          }

          await ctx.adapters.repos.bookmarks.create({
            userId: actor.userId,
            documentId: input.documentId,
            projectId: document.projectId,
          });
          return { bookmarked: true };
        },
      });

      ctx.registerQuery({
        name: 'bookmarks.listMine',
        inputSchema: listMyBookmarksInputSchema,
        handler: async (input, actor) => {
          if (!actor) {
            throw new UnauthorizedError('Unauthorized');
          }
          return ctx.adapters.repos.bookmarks.listByUser(
            actor.userId,
            input.projectId,
          );
        },
      });

      ctx.registerQuery({
        name: 'bookmarks.isBookmarked',
        inputSchema: isBookmarkedInputSchema,
        handler: async (input, actor) => {
          if (!actor) {
            throw new UnauthorizedError('Unauthorized');
          }
          const existing = await ctx.adapters.repos.bookmarks.findByUserAndDocument(
            actor.userId,
            input.documentId,
          );
          return existing !== null;
        },
      });
    },
  };
}
