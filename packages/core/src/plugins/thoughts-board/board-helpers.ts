import type { ActorContext } from '../../auth/actor-context.js';
import {
  hasMinimumRole,
  type WorkspaceRole,
} from '../../auth/workspace-policy.js';
import {
  BoardType,
  type ThoughtsBoardEntity,
} from '../../domain/entities.js';
import { ForbiddenError, NotFoundError } from '../../errors/domain-errors.js';
import type { CryptoScope } from '../../ports/crypto.port.js';
import type { EventBusPort } from '../../ports/event-bus.port.js';
import type {
  NotificationDispatchPort,
  NotificationPayload,
} from '../../ports/notification.port.js';
import type { CoreRepositories } from '../../ports/persistence.port.js';

export const BOARD_ELEMENT_CRYPTO_FIELD = 'BoardElement.data';

const COLLAB_COLORS = [
  '#f43f5e',
  '#8b5cf6',
  '#06b6d4',
  '#f59e0b',
  '#10b981',
  '#ec4899',
  '#3b82f6',
] as const;

export interface ResolvedBoardCryptoScope {
  readonly scope: CryptoScope;
  readonly scopeId: string;
}

export function assertWritableActor(actor: ActorContext): void {
  if (actor.readOnly) {
    throw new ForbiddenError('Read-only actor cannot perform write operations');
  }
}

export async function assertBoardPermission(
  repos: CoreRepositories,
  boardId: string,
  userId: string,
  minRole: WorkspaceRole = 'member',
): Promise<ThoughtsBoardEntity> {
  const board = await repos.thoughtsBoards.findById(boardId);
  if (!board) {
    throw new NotFoundError('Board not found');
  }

  if (board.type === BoardType.PERSONAL) {
    if (board.userId !== userId) {
      throw new ForbiddenError('Only the owner can modify this board');
    }
    return board;
  }

  if (!board.projectId) {
    throw new ForbiddenError('Internal error: Team board missing project');
  }
  const project = await repos.projects.findById(board.projectId);
  if (!project) {
    throw new ForbiddenError('Internal error: Team board missing project');
  }
  const member = await repos.memberships.findMember(
    project.organizationId,
    userId,
  );
  if (!member) {
    throw new ForbiddenError(
      'You must be a member of the workspace to modify this board',
    );
  }
  if (!hasMinimumRole(member.role, minRole)) {
    throw new ForbiddenError(
      `Requires at least '${minRole}' role in this workspace to modify this board`,
    );
  }
  return board;
}

export async function resolveBoardCryptoScope(
  repos: CoreRepositories,
  board: ThoughtsBoardEntity,
): Promise<ResolvedBoardCryptoScope | null> {
  if (board.projectId) {
    const project = await repos.projects.findById(board.projectId);
    if (project?.organizationId) {
      return { scope: 'org', scopeId: project.organizationId };
    }
  }
  if (board.userId) {
    return { scope: 'user', scopeId: board.userId };
  }
  return null;
}

function extractInlineText(item: unknown): string {
  if (
    item &&
    typeof item === 'object' &&
    typeof (item as { text?: unknown }).text === 'string'
  ) {
    return (item as { text: string }).text;
  }
  return '';
}

function extractBlockText(block: unknown): string {
  if (!block || typeof block !== 'object') {
    return '';
  }
  const inline = (block as { content?: unknown }).content;
  if (typeof inline === 'string') {
    return inline;
  }
  if (Array.isArray(inline)) {
    return inline.map(extractInlineText).join('');
  }
  return '';
}

export function flattenFokeraContentToText(content: unknown): string {
  if (!content) {
    return '';
  }
  if (typeof content === 'string') {
    return content.trim();
  }
  if (!Array.isArray(content)) {
    return '';
  }
  const lines = content
    .map(extractBlockText)
    .filter((line) => line.length > 0);
  return lines.join('\n').trim();
}

export function computeCollaboratorColor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) | 0;
  }
  return COLLAB_COLORS[Math.abs(hash) % COLLAB_COLORS.length] ?? '#10b981';
}

export function shouldAcceptBoardOp(
  existing: { version: number; versionNonce: number } | null | undefined,
  incoming: { version: number; versionNonce: number },
): boolean {
  if (!existing) {
    return true;
  }
  if (incoming.version > existing.version) {
    return true;
  }
  if (incoming.version < existing.version) {
    return false;
  }
  return incoming.versionNonce < existing.versionNonce;
}

export async function publishDocumentUpdated(
  events: EventBusPort,
  boardId: string,
  actor: ActorContext,
): Promise<void> {
  await events.publish('documentUpdated', {
    documentUpdated: {
      documentId: boardId,
      updatedBy: actor.userId,
      documentName: 'Thoughts Board',
      updatedByName: actor.name || actor.email,
    },
  });
}

export async function notifyBoardMembers(
  repos: CoreRepositories,
  notifications: NotificationDispatchPort,
  board: ThoughtsBoardEntity,
  actorId: string,
  payload: Omit<NotificationPayload, 'actorId' | 'projectId' | 'boardId'>,
): Promise<void> {
  if (!board.projectId) {
    return;
  }
  const project = await repos.projects.findById(board.projectId);
  if (!project) {
    return;
  }
  const members = await repos.memberships.listMembers(project.organizationId);
  const recipientIds = members
    .map((m) => m.userId)
    .filter((uid) => uid !== actorId);
  if (recipientIds.length === 0) {
    return;
  }
  await notifications.dispatchToMembers(
    {
      ...payload,
      actorId,
      projectId: board.projectId,
      boardId: board.id,
    },
    recipientIds,
  );
}

export async function getOrCreateTeamBoardRecord(
  repos: CoreRepositories,
  projectId: string,
): Promise<ThoughtsBoardEntity> {
  const existing = await repos.thoughtsBoards.findByProjectId(projectId);
  if (existing) {
    return existing;
  }
  return repos.thoughtsBoards.create({
    projectId,
    type: BoardType.TEAM,
  });
}
