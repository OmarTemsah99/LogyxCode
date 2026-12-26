import { describe, expect, it } from '@jest/globals';
import {
  BoardType,
  ForbiddenError,
  LogyxKernel,
  NotFoundError,
  TicketPriority,
  UPLOAD_BUCKET_MAP,
  UnauthorizedError,
  UploadContext,
  UploadType,
  ValidationError,
  createKanbanPlugin,
  createUploadsPlugin,
  isCompletedColumn,
  isCompletedTicketExpired,
  type ActorContext,
  type KanbanCleanupResult,
  type KanbanColumnEntity,
  type KanbanTicketDetails,
  type KanbanTicketEntity,
  type KanbanTicketListItem,
  type TicketCommentWithAuthor,
} from '../index.js';
import { createInMemoryAdapters } from '../testing/in-memory-adapters.js';

const BASE_TIME = new Date('2026-01-10T12:00:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;

const ownerActor: ActorContext = {
  userId: 'u_owner',
  name: 'Owner',
  email: 'owner@logyx.dev',
  activeOrganizationId: 'org_1',
  mode: 'cloud',
};

const memberActor: ActorContext = {
  userId: 'u_member',
  name: 'Member',
  email: 'member@logyx.dev',
  activeOrganizationId: 'org_1',
  mode: 'cloud',
};

const otherMemberActor: ActorContext = {
  userId: 'u_member_2',
  name: 'Member Two',
  email: 'member2@logyx.dev',
  activeOrganizationId: 'org_1',
  mode: 'cloud',
};

const viewerActor: ActorContext = {
  userId: 'u_viewer',
  name: 'Viewer',
  email: 'viewer@logyx.dev',
  activeOrganizationId: 'org_1',
  mode: 'cloud',
};

const outsiderActor: ActorContext = {
  userId: 'u_outsider',
  name: 'Outsider',
  email: 'outsider@logyx.dev',
  activeOrganizationId: 'org_2',
  mode: 'cloud',
};

const readOnlyOwner: ActorContext = {
  ...ownerActor,
  readOnly: true,
};

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

async function setupKernel() {
  const env = createInMemoryAdapters(BASE_TIME);
  const seedUsers = [
    { id: 'u_owner', name: 'Owner', email: 'owner@logyx.dev' },
    { id: 'u_member', name: 'Member', email: 'member@logyx.dev' },
    { id: 'u_member_2', name: 'Member Two', email: 'member2@logyx.dev' },
    { id: 'u_viewer', name: 'Viewer', email: 'viewer@logyx.dev' },
    { id: 'u_outsider', name: 'Outsider', email: 'outsider@logyx.dev' },
  ];
  for (const u of seedUsers) {
    env.state.users.set(u.id, {
      ...u,
      emailVerified: true,
      image: null,
      settings: null,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    });
  }
  env.state.organizations.set('org_1', {
    id: 'org_1',
    name: 'Org One',
    slug: 'org-one',
    logo: null,
    metadata: null,
    createdAt: BASE_TIME,
  });
  env.state.organizations.set('org_2', {
    id: 'org_2',
    name: 'Org Two',
    slug: 'org-two',
    logo: null,
    metadata: null,
    createdAt: BASE_TIME,
  });
  env.state.members.set('org_1:u_owner', {
    id: 'm_owner',
    organizationId: 'org_1',
    userId: 'u_owner',
    role: 'owner',
    email: 'owner@logyx.dev',
    createdAt: BASE_TIME,
  });
  env.state.members.set('org_1:u_member', {
    id: 'm_member',
    organizationId: 'org_1',
    userId: 'u_member',
    role: 'member',
    email: 'member@logyx.dev',
    createdAt: BASE_TIME,
  });
  env.state.members.set('org_1:u_member_2', {
    id: 'm_member_2',
    organizationId: 'org_1',
    userId: 'u_member_2',
    role: 'member',
    email: 'member2@logyx.dev',
    createdAt: BASE_TIME,
  });
  env.state.members.set('org_1:u_viewer', {
    id: 'm_viewer',
    organizationId: 'org_1',
    userId: 'u_viewer',
    role: 'viewer',
    email: 'viewer@logyx.dev',
    createdAt: BASE_TIME,
  });
  env.state.members.set('org_2:u_outsider', {
    id: 'm_outsider',
    organizationId: 'org_2',
    userId: 'u_outsider',
    role: 'owner',
    email: 'outsider@logyx.dev',
    createdAt: BASE_TIME,
  });
  env.state.projects.set('proj_1', {
    id: 'proj_1',
    name: 'Main Project',
    organizationId: 'org_1',
    authorId: 'u_owner',
    position: 0,
    createdAt: BASE_TIME,
    updatedAt: BASE_TIME,
    deletedAt: null,
  });
  env.state.projects.set('proj_2', {
    id: 'proj_2',
    name: 'Foreign Project',
    organizationId: 'org_2',
    authorId: 'u_outsider',
    position: 0,
    createdAt: BASE_TIME,
    updatedAt: BASE_TIME,
    deletedAt: null,
  });

  const doc1 = await env.adapters.repos.documents.create({
    name: 'Spec Doc',
    authorId: 'u_owner',
    projectId: 'proj_1',
  });
  const docForeign = await env.adapters.repos.documents.create({
    name: 'Foreign Doc',
    authorId: 'u_outsider',
    projectId: 'proj_2',
  });
  const teamBoard = await env.adapters.repos.thoughtsBoards.create({
    type: BoardType.TEAM,
    projectId: 'proj_1',
  });
  const personalBoardOther = await env.adapters.repos.thoughtsBoards.create({
    type: BoardType.PERSONAL,
    userId: 'u_outsider',
  });
  const fokera1 = await env.adapters.repos.fokeras.create({
    thoughtsBoardId: teamBoard.id,
    name: 'Team Idea',
    positionX: 0,
    positionY: 0,
  });
  const fokeraPersonalForeign = await env.adapters.repos.fokeras.create({
    thoughtsBoardId: personalBoardOther.id,
    name: 'Private Idea',
    positionX: 0,
    positionY: 0,
  });
  const orphanBoard = await env.adapters.repos.thoughtsBoards.create({
    type: BoardType.TEAM,
    projectId: null,
  });
  const fokeraOrphan = await env.adapters.repos.fokeras.create({
    thoughtsBoardId: orphanBoard.id,
    name: 'Orphan Idea',
    positionX: 0,
    positionY: 0,
  });

  const uploadProj = await env.adapters.repos.uploads.create({
    key: 'u_member/file1.png',
    url: 'https://cdn.test/file1.png',
    filename: 'file1.png',
    mimeType: 'image/png',
    size: 64,
    type: UploadType.IMAGE,
    context: UploadContext.TICKET_ATTACHMENT,
    uploadedBy: 'u_member',
    projectId: 'proj_1',
  });
  const ticketBucket = UPLOAD_BUCKET_MAP[UploadContext.TICKET_ATTACHMENT];
  await env.adapters.blobs.putObject(
    ticketBucket,
    uploadProj.key,
    new Uint8Array([1, 2, 3]),
    'image/png',
  );
  const uploadDocOnly = await env.adapters.repos.uploads.create({
    key: 'u_owner/file2.png',
    url: 'https://cdn.test/file2.png',
    filename: 'file2.png',
    mimeType: 'image/png',
    size: 64,
    type: UploadType.IMAGE,
    context: UploadContext.DOCUMENT_ATTACHMENT,
    uploadedBy: 'u_owner',
    documentId: doc1.id,
  });
  const uploadUnlinkedForeign = await env.adapters.repos.uploads.create({
    key: 'u_outsider/secret.png',
    url: 'https://cdn.test/secret.png',
    filename: 'secret.png',
    mimeType: 'image/png',
    size: 64,
    type: UploadType.IMAGE,
    context: UploadContext.USER_AVATAR,
    uploadedBy: 'u_outsider',
  });

  const kernel = new LogyxKernel(env.adapters);
  kernel.registerPlugin(createUploadsPlugin());
  kernel.registerPlugin(createKanbanPlugin());
  await kernel.boot();

  return {
    ...env,
    kernel,
    doc1,
    docForeign,
    fokera1,
    fokeraPersonalForeign,
    fokeraOrphan,
    uploadProj,
    uploadDocOnly,
    uploadUnlinkedForeign,
  };
}

describe('core.kanban plugin', () => {
  it('evaluates isCompletedColumn and isCompletedTicketExpired with exact parity', () => {
    expect(isCompletedColumn(undefined, 'col_cmp_proj1')).toBe(true);
    expect(isCompletedColumn(undefined, 'COMPLETED')).toBe(true);
    expect(isCompletedColumn('  Done  ', 'custom_1')).toBe(true);
    expect(isCompletedColumn('finished', 'custom_2')).toBe(true);
    expect(isCompletedColumn('Todo', 'col_todo_proj1')).toBe(false);
    expect(isCompletedColumn(null, null)).toBe(false);

    const now = new Date('2026-01-10T12:00:00.000Z');
    // Completed late (after end of UTC due date) -> expired immediately
    expect(
      isCompletedTicketExpired(
        {
          completedAt: new Date('2026-01-10T00:00:00.000Z'),
          dueDate: new Date('2026-01-09T08:00:00.000Z'),
        },
        now,
      ),
    ).toBe(true);
    // Completed on time within 3 days -> not expired
    expect(
      isCompletedTicketExpired(
        {
          completedAt: new Date('2026-01-09T12:00:00.000Z'),
          dueDate: new Date('2026-01-10T00:00:00.000Z'),
        },
        now,
      ),
    ).toBe(false);
    // Completed 3+ days ago -> expired
    expect(
      isCompletedTicketExpired(
        { completedAt: new Date('2026-01-07T12:00:00.000Z') },
        now,
      ),
    ).toBe(true);
    // Falls back to updatedAt, handles missing/invalid dates
    expect(
      isCompletedTicketExpired(
        { updatedAt: new Date('2026-01-06T00:00:00.000Z') },
        now,
      ),
    ).toBe(true);
    expect(isCompletedTicketExpired({}, now)).toBe(false);
    expect(isCompletedTicketExpired({ completedAt: 'not-a-date' }, now)).toBe(false);
  });

  it('seeds default columns on first listColumns/createTicket and reorders columns cleanly', async () => {
    const { kernel } = await setupKernel();

    const cols = await kernel.executeQuery<KanbanColumnEntity[]>(
      'kanban.listColumns',
      { projectId: 'proj_1' },
      viewerActor,
    );
    expect(cols.map((c) => c.id)).toEqual([
      'col_todo_proj_1',
      'col_inp_proj_1',
      'col_rev_proj_1',
      'col_cmp_proj_1',
    ]);

    const extra = await kernel.executeCommand<KanbanColumnEntity>(
      'kanban.createColumn',
      { projectId: 'proj_1', name: 'Blocked' },
      memberActor,
    );
    expect(extra.position).toBe(4);

    const renamed = await kernel.executeCommand<KanbanColumnEntity>(
      'kanban.updateColumn',
      { id: extra.id, name: 'On Hold', color: '#f59e0b' },
      memberActor,
    );
    expect(renamed.name).toBe('On Hold');
    expect(renamed.color).toBe('#f59e0b');

    // No-op move returns same position
    const samePos = await kernel.executeCommand<KanbanColumnEntity>(
      'kanban.moveColumn',
      { id: extra.id, position: 4 },
      memberActor,
    );
    expect(samePos.position).toBe(4);

    // Move left: 4 -> 1
    await kernel.executeCommand<KanbanColumnEntity>(
      'kanban.moveColumn',
      { id: extra.id, position: 1 },
      memberActor,
    );
    let ordered = await kernel.executeQuery<KanbanColumnEntity[]>(
      'kanban.listColumns',
      { projectId: 'proj_1' },
      viewerActor,
    );
    expect(ordered.map((c) => c.id)).toEqual([
      'col_todo_proj_1',
      extra.id,
      'col_inp_proj_1',
      'col_rev_proj_1',
      'col_cmp_proj_1',
    ]);

    // Move right: 1 -> 3
    await kernel.executeCommand<KanbanColumnEntity>(
      'kanban.moveColumn',
      { id: extra.id, position: 3 },
      memberActor,
    );
    ordered = await kernel.executeQuery<KanbanColumnEntity[]>(
      'kanban.listColumns',
      { projectId: 'proj_1' },
      viewerActor,
    );
    expect(ordered.map((c) => c.id)).toEqual([
      'col_todo_proj_1',
      'col_inp_proj_1',
      'col_rev_proj_1',
      extra.id,
      'col_cmp_proj_1',
    ]);

    expect(
      await kernel.executeCommand<boolean>(
        'kanban.deleteColumn',
        { id: extra.id },
        memberActor,
      ),
    ).toBe(true);
    await expect(
      kernel.executeCommand('kanban.deleteColumn', { id: 'missing_col' }, memberActor),
    ).rejects.toThrow(NotFoundError);
  });

  it('supports ticket CRUD, non-blocking moveTicket events/notifications, and date/JSON validation', async () => {
    const { kernel, state, advanceTime } = await setupKernel();

    await expect(
      kernel.executeCommand(
        'kanban.createTicket',
        {
          title: 'Bad Date',
          projectId: 'proj_1',
          dueDate: 'definitely-not-a-date',
        },
        memberActor,
      ),
    ).rejects.toThrow(ValidationError);

    const created = await kernel.executeCommand<KanbanTicketEntity>(
      'kanban.createTicket',
      {
        title: 'Build Core Plugin',
        projectId: 'proj_1',
        description: { blocks: [{ type: 'paragraph', text: 'details' }] },
        priority: TicketPriority.HIGH,
        assigneeIds: ['u_owner'],
        dueDate: '2026-01-20T00:00:00.000Z',
      },
      memberActor,
    );
    expect(created.status).toBe('col_todo_proj_1');
    expect(created.position).toBe(0);
    expect(created.completedAt).toBeNull();
    expect(created.dueDate?.toISOString()).toBe('2026-01-20T00:00:00.000Z');
    await flushMicrotasks();

    expect(state.publishedEvents[0]).toMatchObject({
      topic: 'ticketUpdated',
      payload: {
        ticketUpdated: {
          ticketId: created.id,
          updatedBy: 'u_member',
          updatedByName: 'Member',
          ticketTitle: 'Build Core Plugin',
          changeType: 'TICKET_CREATED',
        },
      },
    });
    expect(state.notifications).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          recipientId: 'u_owner',
          type: 'TICKET_CREATED',
          action: 'updated',
          message: 'Ticket updated: Build Core Plugin',
        }),
      ]),
    );

    // Update ticket into completed column sets completedAt; replaces assignees
    const updated = await kernel.executeCommand<KanbanTicketEntity>(
      'kanban.updateTicket',
      {
        id: created.id,
        title: 'Build Core Plugin v2',
        status: 'col_cmp_proj_1',
        assigneeIds: ['u_owner', 'u_member_2'],
      },
      memberActor,
    );
    expect(updated.completedAt).not.toBeNull();
    const firstCompletedAt = updated.completedAt!.getTime();

    // Move within completed preserves completedAt and emits POSITION_CHANGED without persistent notification
    advanceTime(5000);
    const notifCountBeforeReorder = state.notifications.length;
    const reordered = await kernel.executeCommand<KanbanTicketEntity>(
      'kanban.moveTicket',
      { id: created.id, status: 'col_cmp_proj_1', position: 2 },
      memberActor,
    );
    expect(reordered.completedAt?.getTime()).toBe(firstCompletedAt);
    await flushMicrotasks();
    expect(state.notifications).toHaveLength(notifCountBeforeReorder);

    // Move out to In Progress clears completedAt and sends STATUS_CHANGED notification with column name
    const movedOut = await kernel.executeCommand<KanbanTicketEntity>(
      'kanban.moveTicket',
      { id: created.id, status: 'col_inp_proj_1', position: 0 },
      memberActor,
    );
    expect(movedOut.completedAt).toBeNull();
    await flushMicrotasks();
    expect(state.notifications).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          recipientId: 'u_owner',
          type: 'STATUS_CHANGED',
          action: 'moved to In Progress',
          message: '"Build Core Plugin v2" moved to In Progress',
        }),
      ]),
    );

    // Delete RBAC: another member cannot delete member's ticket, owner can
    await expect(
      kernel.executeCommand('kanban.deleteTicket', { id: created.id }, otherMemberActor),
    ).rejects.toThrow(
      'Unauthorized: Only the ticket author or a workspace admin/owner can delete this ticket',
    );
    expect(
      await kernel.executeCommand<boolean>('kanban.deleteTicket', { id: created.id }, ownerActor),
    ).toBe(true);
  });

  it('purges expired completed tickets on load, runs cleanupExpiredCompleted with backfill, and clears completed', async () => {
    const { kernel, state, advanceTime } = await setupKernel();
    await kernel.executeQuery('kanban.listColumns', { projectId: 'proj_1' }, viewerActor);

    // Ticket 1: completed with null completedAt, recent updatedAt -> backfilled (not deleted)
    const activeBackfill = await kernel.executeCommand<KanbanTicketEntity>(
      'kanban.createTicket',
      { title: 'Recent Completed', projectId: 'proj_1', status: 'col_cmp_proj_1' },
      ownerActor,
    );
    state.kanbanTickets.set(activeBackfill.id, {
      ...state.kanbanTickets.get(activeBackfill.id)!,
      completedAt: null,
      updatedAt: new Date(BASE_TIME.getTime() - 1 * DAY_MS),
    });

    // Ticket 2: completed 4 days ago -> expired
    const oldCompleted = await kernel.executeCommand<KanbanTicketEntity>(
      'kanban.createTicket',
      { title: 'Old Completed', projectId: 'proj_1', status: 'col_cmp_proj_1' },
      ownerActor,
    );
    state.kanbanTickets.set(oldCompleted.id, {
      ...state.kanbanTickets.get(oldCompleted.id)!,
      completedAt: new Date(BASE_TIME.getTime() - 4 * DAY_MS),
    });

    // Ticket 3: completed late (after dueDate) -> expired
    const lateCompleted = await kernel.executeCommand<KanbanTicketEntity>(
      'kanban.createTicket',
      {
        title: 'Late Completed',
        projectId: 'proj_1',
        status: 'col_cmp_proj_1',
        dueDate: new Date(BASE_TIME.getTime() - 2 * DAY_MS),
      },
      ownerActor,
    );
    state.kanbanTickets.set(lateCompleted.id, {
      ...state.kanbanTickets.get(lateCompleted.id)!,
      completedAt: BASE_TIME,
    });

    const cleanup = await kernel.executeCommand<KanbanCleanupResult>(
      'kanban.cleanupExpiredCompleted',
      {},
      ownerActor,
    );
    expect(cleanup).toEqual({ backfilledCount: 1, deletedCount: 2 });
    expect(state.kanbanTickets.get(activeBackfill.id)?.completedAt?.toISOString()).toBe(
      new Date(BASE_TIME.getTime() - 1 * DAY_MS).toISOString(),
    );

    // Advance 3 days so activeBackfill expires on load via kanban.listTickets
    advanceTime(3 * DAY_MS);
    const keepTodo = await kernel.executeCommand<KanbanTicketEntity>(
      'kanban.createTicket',
      { title: 'Still Open', projectId: 'proj_1', status: 'col_todo_proj_1' },
      ownerActor,
    );
    const listed = await kernel.executeQuery<KanbanTicketListItem[]>(
      'kanban.listTickets',
      { projectId: 'proj_1', includeCounts: true, includeAuthor: true },
      viewerActor,
    );
    expect(listed.map((t) => t.id)).toEqual([keepTodo.id]);

    // clearCompletedTickets removes only completed tickets
    await kernel.executeCommand(
      'kanban.createTicket',
      { title: 'Clear Me', projectId: 'proj_1', status: 'col_cmp_proj_1' },
      ownerActor,
    );
    expect(
      await kernel.executeCommand<boolean>(
        'kanban.clearCompletedTickets',
        { projectId: 'proj_1' },
        memberActor,
      ),
    ).toBe(true);
    const remaining = await kernel.executeQuery<KanbanTicketListItem[]>(
      'kanban.listTickets',
      { projectId: 'proj_1' },
      viewerActor,
    );
    expect(remaining.map((t) => t.id)).toEqual([keepTodo.id]);
  });

  it('handles comments, doc/fokera links, attachments (invoking uploads.hardDelete), and watchers', async () => {
    const {
      kernel,
      state,
      doc1,
      fokera1,
      uploadProj,
      uploadDocOnly,
    } = await setupKernel();

    const ticket = await kernel.executeCommand<KanbanTicketEntity>(
      'kanban.createTicket',
      {
        title: 'Rel Ticket',
        projectId: 'proj_1',
        assigneeIds: ['u_owner'],
      },
      ownerActor,
    );
    await flushMicrotasks();

    // Watcher toggle (add -> notifies, remove -> silent)
    expect(
      await kernel.executeCommand<boolean>(
        'kanban.toggleWatcher',
        { ticketId: ticket.id, userId: 'u_member_2' },
        ownerActor,
      ),
    ).toBe(true);
    expect(
      await kernel.executeCommand<boolean>(
        'kanban.toggleWatcher',
        { ticketId: ticket.id, userId: 'u_member_2' },
        ownerActor,
      ),
    ).toBe(false);

    // Comments + RBAC delete
    const comment = await kernel.executeCommand<TicketCommentWithAuthor>(
      'kanban.addComment',
      { ticketId: ticket.id, content: 'Looks good' },
      memberActor,
    );
    expect(comment.author.id).toBe('u_member');
    await flushMicrotasks();
    expect(state.notifications).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'COMMENT_ADDED',
          action: 'commented on',
          message: '"Rel Ticket": added a comment',
        }),
      ]),
    );
    await expect(
      kernel.executeCommand('kanban.deleteComment', { id: comment.id }, otherMemberActor),
    ).rejects.toThrow(
      'Unauthorized: Only the comment author or a workspace admin/owner can delete this comment',
    );
    expect(
      await kernel.executeCommand<boolean>('kanban.deleteComment', { id: comment.id }, memberActor),
    ).toBe(true);

    // Document & Fokera links
    await kernel.executeCommand(
      'kanban.linkDocument',
      { ticketId: ticket.id, documentId: doc1.id },
      memberActor,
    );
    await kernel.executeCommand(
      'kanban.linkFokera',
      { ticketId: ticket.id, fokeraId: fokera1.id },
      memberActor,
    );
    // Attachments (project upload + document-only upload)
    await kernel.executeCommand(
      'kanban.addAttachment',
      { ticketId: ticket.id, uploadId: uploadProj.id },
      memberActor,
    );
    await kernel.executeCommand(
      'kanban.addAttachment',
      { ticketId: ticket.id, uploadId: uploadDocOnly.id },
      memberActor,
    );
    await flushMicrotasks();

    expect(state.notifications).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'DOCUMENT_LINKED', message: '"Rel Ticket": document linked' }),
        expect.objectContaining({ type: 'FOKERA_LINKED', message: '"Rel Ticket": fokera linked' }),
        expect.objectContaining({ type: 'ATTACHMENT_ADDED', message: '"Rel Ticket": new attachment added' }),
      ]),
    );

    const hydrated = await kernel.executeQuery<KanbanTicketDetails>(
      'kanban.getTicket',
      { id: ticket.id },
      viewerActor,
    );
    expect(hydrated.documentLinks).toHaveLength(1);
    expect(hydrated.fokeraLinks).toHaveLength(1);
    expect(hydrated.attachments).toHaveLength(2);

    // removeAttachment moves the upload to Trash (allowed for members, hides from ticket, preserves blob)
    expect(
      await kernel.executeCommand<boolean>(
        'kanban.removeAttachment',
        { ticketId: ticket.id, uploadId: uploadProj.id },
        memberActor,
      ),
    ).toBe(true);
    expect(state.uploads.get(uploadProj.id)?.deletedAt).not.toBeNull();
    expect(
      state.blobs.has(`${UPLOAD_BUCKET_MAP[UploadContext.TICKET_ATTACHMENT]}:${uploadProj.key}`),
    ).toBe(true);

    const afterRemove = await kernel.executeQuery<KanbanTicketDetails>(
      'kanban.getTicket',
      { id: ticket.id },
      viewerActor,
    );
    expect(afterRemove.attachments).toHaveLength(1);

    const trashed = await kernel.executeQuery<Array<{ id: string }>>(
      'uploads.deleted',
      { workspaceId: 'org_1' },
      ownerActor,
    );
    expect(trashed.some((item) => item.id === uploadProj.id)).toBe(true);

    // Restoring from Trash brings the attachment right back onto the ticket
    await kernel.executeCommand('uploads.restore', { id: uploadProj.id }, ownerActor);
    const afterRestore = await kernel.executeQuery<KanbanTicketDetails>(
      'kanban.getTicket',
      { id: ticket.id },
      viewerActor,
    );
    expect(afterRestore.attachments).toHaveLength(2);

    await kernel.executeCommand(
      'kanban.unlinkDocument',
      { ticketId: ticket.id, documentId: doc1.id },
      memberActor,
    );
    await kernel.executeCommand(
      'kanban.unlinkFokera',
      { ticketId: ticket.id, fokeraId: fokera1.id },
      memberActor,
    );
  });

  it('enforces RBAC, IDOR checks, read-only guard, and assertTicketSubscriptionAccess', async () => {
    const {
      kernel,
      docForeign,
      fokeraPersonalForeign,
      fokeraOrphan,
      uploadUnlinkedForeign,
    } = await setupKernel();

    const ticket = await kernel.executeCommand<KanbanTicketEntity>(
      'kanban.createTicket',
      { title: 'Secure Ticket', projectId: 'proj_1' },
      ownerActor,
    );

    // Read-only actor cannot mutate
    await expect(
      kernel.executeCommand(
        'kanban.createTicket',
        { title: 'Denied', projectId: 'proj_1' },
        readOnlyOwner,
      ),
    ).rejects.toThrow(ForbiddenError);

    // Viewer cannot mutate
    await expect(
      kernel.executeCommand(
        'kanban.createColumn',
        { projectId: 'proj_1', name: 'No' },
        viewerActor,
      ),
    ).rejects.toThrow(ForbiddenError);

    // Outsider cannot read or write
    await expect(
      kernel.executeQuery('kanban.listTickets', { projectId: 'proj_1' }, outsiderActor),
    ).rejects.toThrow(UnauthorizedError);
    await expect(
      kernel.executeQuery('kanban.listTickets', { projectId: 'missing_proj' }, ownerActor),
    ).rejects.toThrow(NotFoundError);
    await expect(
      kernel.executeQuery('kanban.getTicket', { id: 'missing_ticket' }, ownerActor),
    ).rejects.toThrow(NotFoundError);

    // Cross-tenant IDOR protections
    await expect(
      kernel.executeCommand(
        'kanban.linkDocument',
        { ticketId: ticket.id, documentId: docForeign.id },
        memberActor,
      ),
    ).rejects.toThrow(UnauthorizedError);
    await expect(
      kernel.executeCommand(
        'kanban.linkDocument',
        { ticketId: ticket.id, documentId: 'missing_doc' },
        memberActor,
      ),
    ).rejects.toThrow(NotFoundError);
    await expect(
      kernel.executeCommand(
        'kanban.linkFokera',
        { ticketId: ticket.id, fokeraId: fokeraPersonalForeign.id },
        memberActor,
      ),
    ).rejects.toThrow(UnauthorizedError);
    await expect(
      kernel.executeCommand(
        'kanban.linkFokera',
        { ticketId: ticket.id, fokeraId: fokeraOrphan.id },
        memberActor,
      ),
    ).rejects.toThrow(UnauthorizedError);
    await expect(
      kernel.executeCommand(
        'kanban.addAttachment',
        { ticketId: ticket.id, uploadId: uploadUnlinkedForeign.id },
        memberActor,
      ),
    ).rejects.toThrow(UnauthorizedError);
    await expect(
      kernel.executeCommand(
        'kanban.addAttachment',
        { ticketId: ticket.id, uploadId: 'missing_upload' },
        memberActor,
      ),
    ).rejects.toThrow(NotFoundError);

    // assertTicketSubscriptionAccess throws exact UnauthorizedError('Unauthorized')
    expect(
      await kernel.executeQuery<boolean>(
        'kanban.assertTicketSubscriptionAccess',
        { ticketId: ticket.id },
        viewerActor,
      ),
    ).toBe(true);
    await expect(
      kernel.executeQuery(
        'kanban.assertTicketSubscriptionAccess',
        { ticketId: ticket.id },
        outsiderActor,
      ),
    ).rejects.toThrow(UnauthorizedError);
    await expect(
      kernel.executeQuery(
        'kanban.assertTicketSubscriptionAccess',
        { ticketId: 'missing_ticket' },
        viewerActor,
      ),
    ).rejects.toThrow(UnauthorizedError);
  });
});
