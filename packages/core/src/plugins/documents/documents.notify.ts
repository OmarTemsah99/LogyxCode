import type { ActorContext } from '../../auth/actor-context.js';
import type { DocumentEntity } from '../../domain/entities.js';
import type { PluginSetupContext } from '../../kernel/types.js';

export async function notifyDocumentMembers(
  ctx: PluginSetupContext,
  doc: DocumentEntity,
  actorId: string,
  type: string,
  message: string,
): Promise<void> {
  const project = await ctx.adapters.repos.projects.findById(doc.projectId);
  if (!project) {
    return;
  }
  const members = await ctx.adapters.repos.memberships.listMembers(
    project.organizationId,
  );
  const recipientIds: string[] = [];
  for (const member of members) {
    if (member.userId !== actorId) {
      recipientIds.push(member.userId);
    }
  }
  if (recipientIds.length === 0) {
    return;
  }

  await ctx.adapters.notifications.dispatchToMembers(
    {
      actorId,
      type,
      projectId: doc.projectId,
      docId: doc.id,
      docName: doc.name,
      action: 'updated',
      message,
    },
    recipientIds,
  );
}

export async function publishDocumentUpdatedEvent(
  ctx: PluginSetupContext,
  doc: DocumentEntity,
  actor: ActorContext,
): Promise<void> {
  await ctx.adapters.events.publish('documentUpdated', {
    documentUpdated: {
      documentId: doc.id,
      updatedBy: actor.userId,
      documentName: doc.name,
      updatedByName: actor.name ?? actor.email ?? actor.userId,
    },
  });
}
