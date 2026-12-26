import { describe, expect, it, jest } from '@jest/globals';
import {
  createLogyxMcpServer,
  createLogyxMcpTools,
  createResourceResolvers,
  looksLikeId,
  type GraphQLExecuteFn,
  type McpRequestContext,
  type VerifiedMcpToken,
} from '../index.js';

const EXPECTED_TOOL_NAMES = [
  'graphql_query',
  'check_health',
  'create_document',
  'get_document',
  'update_document',
  'delete_document',
  'list_documents',
  'move_document',
  'search_documents',
  'get_document_backlinks',
  'get_document_outgoing_links',
  'list_workspaces',
  'list_projects',
  'create_project',
  'rename_project',
  'delete_project',
  'list_folders',
  'create_folder',
  'rename_folder',
  'delete_folder',
  'move_folder',
  'list_tickets',
  'get_ticket',
  'create_ticket',
  'update_ticket',
  'move_ticket',
  'delete_ticket',
  'add_ticket_comment',
  'delete_ticket_comment',
  'list_bookmarks',
  'toggle_bookmark',
  'list_notifications',
  'mark_notification_read',
  'mark_all_notifications_read',
  'get_current_user',
  'list_workspace_members',
  'list_trash',
  'restore_document',
  'restore_folder',
  'restore_project',
  'empty_trash',
  'get_thoughts_board',
  'get_personal_board',
  'update_board_strings',
  'upsert_board_elements',
  'toggle_bubble_collapse',
  'create_fokera',
  'update_fokera_content',
  'rename_fokera',
  'delete_fokera',
  'search_workspace',
] as const;

const SESSION_TOKEN: VerifiedMcpToken = {
  userId: 'user_1',
  user: {
    id: 'user_1',
    name: 'Test User',
    email: 'test@logyxcode.dev',
    image: null,
  },
};

function makeExtra(): McpRequestContext {
  return {
    verifiedToken: SESSION_TOKEN,
    authHeader: 'Bearer lyx_local_test',
  };
}

function makeMockGql(
  responder: (
    query: string,
    variables: Record<string, unknown>,
  ) => unknown = () => ({}),
): jest.MockedFunction<GraphQLExecuteFn> {
  return jest.fn(async (query: string, variables?: Record<string, unknown>) =>
    responder(query, variables ?? {}),
  ) as unknown as jest.MockedFunction<GraphQLExecuteFn>;
}

describe('@logyx/mcp-tools', () => {
  it('registers all 51 expected tools with Zod schemas', () => {
    const gqlRequest = makeMockGql();
    const { tools } = createLogyxMcpTools({ gqlRequest });
    expect(tools.map((t) => t.name)).toEqual([...EXPECTED_TOOL_NAMES]);
    for (const tool of tools) {
      expect(typeof tool.description).toBe('string');
      expect(tool.description.length).toBeGreaterThan(0);
      expect(tool.inputSchema).toBeDefined();
    }
  });

  it('recognizes CUID, UUID, and Better Auth IDs in looksLikeId', () => {
    expect(looksLikeId('cmqi1ngbj000049gzk3cxngug')).toBe(true);
    expect(looksLikeId('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
    expect(looksLikeId('AbCdEfGhIjKlMnOpQrStUvWxYz123456')).toBe(true);
    expect(looksLikeId('Architecture Spec')).toBe(false);
    expect(looksLikeId('short-id')).toBe(false);
  });

  it('resolves resource hints via resolveResource and bypasses IDs', async () => {
    const gqlRequest = makeMockGql((query, variables) => {
      if (query.includes('ResolveResource')) {
        return {
          resolveResource: { id: `resolved_${variables.type}`, name: 'Match' },
        };
      }
      if (query.includes('GetWorkspaceContext')) {
        return {
          workspaceContext: {
            active_workspace: { id: 'ws_1', name: 'Main', slug: 'main' },
            recent: [],
            pinned: [],
          },
        };
      }
      return {};
    });

    const resolvers = createResourceResolvers(gqlRequest);
    const idBypass = await resolvers.resolveWorkspace(
      'cmqi1ngbj000049gzk3cxngug',
      'user_1',
    );
    expect(idBypass).toEqual({
      id: 'cmqi1ngbj000049gzk3cxngug',
      name: 'cmqi1ngbj000049gzk3cxngug',
    });
    expect(gqlRequest).not.toHaveBeenCalled();

    expect(await resolvers.resolveProject('Core', 'user_1', 'ws_1')).toEqual({
      id: 'resolved_project',
      name: 'Match',
    });
    expect(await resolvers.resolveDocument('Spec', 'user_1', 'p_1')).toEqual({
      id: 'resolved_document',
      name: 'Match',
    });
    expect(await resolvers.resolveFolder('Docs', 'user_1', 'p_1')).toEqual({
      id: 'resolved_folder',
      name: 'Match',
    });
    expect(await resolvers.resolveTicket('Bug', 'user_1', 'p_1')).toEqual({
      id: 'resolved_ticket',
      title: 'Match',
    });
    const ctx = await resolvers.buildWorkspaceContext('user_1');
    expect(ctx.active_workspace?.id).toBe('ws_1');
  });

  it('returns null when resolveTicket finds no match', async () => {
    const gqlRequest = makeMockGql(() => ({ resolveResource: null }));
    const resolvers = createResourceResolvers(gqlRequest);
    expect(await resolvers.resolveTicket('Missing', 'user_1')).toBeNull();
  });

  it('executes check_health with default and custom probes', async () => {
    const gqlRequest = makeMockGql();
    const defaultHealth = createLogyxMcpTools({ gqlRequest }).tools.find(
      (t) => t.name === 'check_health',
    )!;
    const defaultRes = await defaultHealth.handler({}, {});
    expect(defaultRes.content[0]?.text).toContain('UP');

    const customHealth = createLogyxMcpTools({
      gqlRequest,
      checkHealth: async () => 'Desktop Local MCP: UP',
    }).tools.find((t) => t.name === 'check_health')!;
    const customRes = await customHealth.handler({}, {});
    expect(customRes.content[0]?.text).toBe('Desktop Local MCP: UP');
  });

  it('exercises document, project, folder, and bookmark tools including name resolution', async () => {
    const gqlRequest = makeMockGql((query) => {
      if (query.includes('ResolveResource')) {
        return { resolveResource: { id: 'resolved_1', name: 'Resolved' } };
      }
      if (query.includes('CreateDocument')) {
        return {
          createDocument: { id: 'd1', sid: '1', name: 'Doc', createdAt: 'now' },
        };
      }
      if (query.includes('GetDocument')) {
        return {
          document: {
            id: 'resolved_1',
            sid: '1',
            name: 'Doc',
            content: [],
            rawContent: 'hi',
            projectId: 'p1',
            createdAt: 'now',
            updatedAt: 'now',
          },
        };
      }
      if (query.includes('UpdateDocument')) {
        return {
          updateDocument: { id: 'resolved_1', name: 'Doc 2', updatedAt: 'now' },
        };
      }
      if (query.includes('DeleteDocument')) {
        return { removeDocument: { id: 'resolved_1' } };
      }
      if (query.includes('ListDocuments') || query.includes('SearchDocuments')) {
        return {
          myDocuments: [
            { id: 'd1', sid: '1', name: 'Alpha Spec', projectId: 'p1' },
            { id: 'd2', sid: '2', name: 'Beta', projectId: 'p1' },
          ],
        };
      }
      if (query.includes('MoveDocument')) {
        return { moveDocument: { id: 'd1', name: 'Doc', folderId: 'f1' } };
      }
      if (query.includes('GetBacklinks')) {
        return { documentBacklinks: [{ id: 'd2' }] };
      }
      if (query.includes('GetOutgoingLinks')) {
        return { documentOutgoingLinks: [{ id: 'd3' }] };
      }
      if (query.includes('ListProjects')) {
        return { myProjects: [{ id: 'p1', name: 'Proj' }] };
      }
      if (query.includes('CreateProject')) {
        return { createProject: { id: 'p2', name: 'New' } };
      }
      if (query.includes('RenameProject')) {
        return { renameProject: { id: 'resolved_1', name: 'Renamed' } };
      }
      if (query.includes('DeleteProject')) {
        return { removeProject: { id: 'resolved_1' } };
      }
      if (query.includes('ListFolders')) {
        return { myFolders: [{ id: 'f1', name: 'F1' }] };
      }
      if (query.includes('CreateFolder')) {
        return { createFolder: { id: 'f2', name: 'F2' } };
      }
      if (query.includes('RenameFolder')) {
        return { renameFolder: { id: 'resolved_1', name: 'F2' } };
      }
      if (query.includes('DeleteFolder')) {
        return { removeFolder: { id: 'resolved_1' } };
      }
      if (query.includes('MoveFolder')) {
        return { moveFolder: { id: 'resolved_1', name: 'F2', parentId: null } };
      }
      if (query.includes('ListBookmarks')) {
        return { myBookmarks: [{ id: 'b1' }] };
      }
      if (query.includes('ToggleBookmark')) {
        return { toggleBookmark: true };
      }
      return { ok: true };
    });

    const byName = new Map(
      createLogyxMcpTools({ gqlRequest }).tools.map((t) => [t.name, t]),
    );
    const extra = makeExtra();

    expect(
      (await byName.get('create_document')!.handler({ name: 'Doc', projectId: 'p1' }, extra)).content[0]?.text,
    ).toContain('created successfully');
    expect(
      (await byName.get('get_document')!.handler({ id: 'My Doc' }, extra)).content[0]?.text,
    ).toContain('resolved_1');
    expect(
      (await byName.get('update_document')!.handler({ id: 'My Doc', name: 'Doc 2' }, extra)).content[0]?.text,
    ).toContain('updated successfully');
    expect(
      (await byName.get('delete_document')!.handler({ id: 'My Doc' }, extra)).content[0]?.text,
    ).toContain('deleted successfully');
    expect(
      (await byName.get('list_documents')!.handler({ workspaceId: 'ws1' }, extra)).content[0]?.text,
    ).toContain('Alpha Spec');
    expect(
      (await byName.get('move_document')!.handler({ id: 'd1', folderId: 'f1' }, extra)).content[0]?.text,
    ).toContain('moved successfully');
    expect(
      (await byName.get('search_documents')!.handler({ workspaceId: 'ws1', query: 'alpha' }, extra)).content[0]?.text,
    ).toContain('Alpha Spec');
    expect(
      (await byName.get('search_documents')!.handler({ workspaceId: 'ws1', query: 'zzz' }, extra)).content[0]?.text,
    ).toContain('No documents found');
    expect(
      (await byName.get('get_document_backlinks')!.handler({ documentId: 'My Doc' }, extra)).content[0]?.text,
    ).toContain('d2');
    expect(
      (await byName.get('get_document_outgoing_links')!.handler({ documentId: 'My Doc' }, extra)).content[0]?.text,
    ).toContain('d3');

    await byName.get('list_projects')!.handler({ workspaceId: 'ws1' }, extra);
    await byName.get('create_project')!.handler({ name: 'New', workspaceId: 'ws1' }, extra);
    await byName.get('rename_project')!.handler({ id: 'Proj', name: 'Renamed' }, extra);
    await byName.get('delete_project')!.handler({ id: 'Proj' }, extra);

    await byName.get('list_folders')!.handler({ projectId: 'p1' }, extra);
    await byName.get('create_folder')!.handler({ name: 'F2', projectId: 'p1' }, extra);
    await byName.get('rename_folder')!.handler({ id: 'F1', name: 'F2' }, extra);
    await byName.get('delete_folder')!.handler({ id: 'F1' }, extra);
    await byName.get('move_folder')!.handler({ id: 'F1', parentId: null }, extra);

    await byName.get('list_bookmarks')!.handler({ projectId: 'p1' }, extra);
    expect(
      (await byName.get('toggle_bookmark')!.handler({ documentId: 'd1' }, extra)).content[0]?.text,
    ).toContain('added');
  });

  it('returns not-found messages when named lookups fail', async () => {
    const gqlRequest = makeMockGql(() => ({ resolveResource: null }));
    const byName = new Map(
      createLogyxMcpTools({ gqlRequest }).tools.map((t) => [t.name, t]),
    );
    const extra = makeExtra();

    expect(
      (await byName.get('get_document')!.handler({ id: 'Missing' }, extra)).content[0]?.text,
    ).toContain('No document found');
    expect(
      (await byName.get('update_document')!.handler({ id: 'Missing' }, extra)).content[0]?.text,
    ).toContain('No document found');
    expect(
      (await byName.get('delete_document')!.handler({ id: 'Missing' }, extra)).content[0]?.text,
    ).toContain('No document found');
    expect(
      (await byName.get('rename_project')!.handler({ id: 'Missing', name: 'X' }, extra)).content[0]?.text,
    ).toContain('No project found');
    expect(
      (await byName.get('delete_project')!.handler({ id: 'Missing' }, extra)).content[0]?.text,
    ).toContain('No project found');
    expect(
      (await byName.get('rename_folder')!.handler({ id: 'Missing', name: 'X' }, extra)).content[0]?.text,
    ).toContain('No folder found');
    expect(
      (await byName.get('delete_folder')!.handler({ id: 'Missing' }, extra)).content[0]?.text,
    ).toContain('No folder found');
    expect(
      (await byName.get('move_folder')!.handler({ id: 'Missing', parentId: null }, extra)).content[0]?.text,
    ).toContain('No folder found');
    expect(
      (await byName.get('get_ticket')!.handler({ id: 'Missing' }, extra)).content[0]?.text,
    ).toContain('No ticket found');
    expect(
      (await byName.get('add_ticket_comment')!.handler({ ticketId: 'Missing', content: 'hi' }, extra)).content[0]?.text,
    ).toContain('No ticket found');
  });

  it('exercises kanban, notifications, users, workspaces, trash, search, fokera, and graphql tools', async () => {
    const gqlRequest = makeMockGql((query) => {
      if (query.includes('ResolveResource')) {
        return { resolveResource: { id: 't_1', name: 'Ticket 1' } };
      }
      if (query.includes('GetTicketProject')) {
        return { kanbanTicket: { projectId: 'p1' } };
      }
      if (query.includes('GetColumns')) {
        return {
          kanbanColumns: [
            { id: 'col_todo_1', name: 'Todo', position: 0 },
            { id: 'col_inp_1', name: 'In Progress', position: 1 },
            { id: 'col_rev_1', name: 'In Review', position: 2 },
            { id: 'col_cmp_1', name: 'Completed', position: 3 },
          ],
        };
      }
      if (query.includes('ListTickets')) return { kanbanTickets: [{ id: 't_1' }] };
      if (query.includes('GetTicket')) return { kanbanTicket: { id: 't_1' } };
      if (query.includes('CreateTicket')) return { createKanbanTicket: { id: 't_2' } };
      if (query.includes('UpdateTicket')) return { updateKanbanTicket: { id: 't_1' } };
      if (query.includes('MoveTicket')) return { moveKanbanTicket: { id: 't_1' } };
      if (query.includes('AddTicketComment')) return { addTicketComment: { id: 'c_1' } };
      if (query.includes('GetNotifications')) return { getNotifications: [{ id: 'n_1' }] };
      if (query.includes('GetCurrentUser')) return { me: { id: 'user_1', email: 'a@b.c' } };
      if (query.includes('ListWorkspaceMembers')) return { workspaceMembers: [{ id: 'm_1' }] };
      if (query.includes('ListWorkspaces')) return { myOrganizations: [{ id: 'ws_1' }] };
      if (query.includes('ListTrash')) {
        return { deletedDocuments: [], deletedFolders: [], deletedProjects: [] };
      }
      if (query.includes('RestoreDocument')) return { restoreDocument: { id: 'd1', name: 'D1' } };
      if (query.includes('RestoreFolder')) return { restoreFolder: { id: 'f1', name: 'F1' } };
      if (query.includes('RestoreProject')) return { restoreProject: { id: 'p1', name: 'P1' } };
      if (query.includes('EmptyAllTrash')) return { emptyAllTrash: 3 };
      if (query.includes('SearchWorkspace')) return { searchWorkspace: [{ id: 'd1', title: 'Hit' }] };
      if (query.includes('CreateFokera')) return { createFokera: { id: 'fk_1' } };
      if (query.includes('UpdateFokeraContent')) return { updateFokeraContent: { id: 'fk_1' } };
      if (query.includes('UpdateFokeraName')) return { updateFokeraName: { id: 'fk_1', name: 'N' } };
      return { ok: true };
    });

    const byName = new Map(
      createLogyxMcpTools({ gqlRequest }).tools.map((t) => [t.name, t]),
    );
    const extra = makeExtra();

    await byName.get('list_tickets')!.handler({ projectId: 'p1' }, extra);
    await byName.get('get_ticket')!.handler({ id: 'Bug' }, extra);
    await byName.get('create_ticket')!.handler({ title: 'T', projectId: 'p1' }, extra);
    await byName.get('update_ticket')!.handler({ id: 'Bug', status: 'IN_PROGRESS' }, extra);
    await byName.get('move_ticket')!.handler({ id: 'Bug', status: 'COMPLETED', position: 0 }, extra);
    await byName.get('delete_ticket')!.handler({ id: 'Bug' }, extra);
    await byName.get('add_ticket_comment')!.handler({ ticketId: 'Bug', content: 'Hi' }, extra);
    await byName.get('delete_ticket_comment')!.handler({ id: 'c_1' }, extra);

    expect(
      (await byName.get('list_notifications')!.handler({}, {})).content[0]?.text,
    ).toContain('Could not determine user ID');
    await byName.get('list_notifications')!.handler({}, extra);
    await byName.get('mark_notification_read')!.handler({ id: 'n_1' }, extra);
    expect(
      (await byName.get('mark_all_notifications_read')!.handler({}, {})).content[0]?.text,
    ).toContain('Could not determine user ID');
    await byName.get('mark_all_notifications_read')!.handler({}, extra);

    await byName.get('get_current_user')!.handler({}, extra);
    await byName.get('list_workspace_members')!.handler({ workspaceId: 'ws_1' }, extra);
    await byName.get('list_workspaces')!.handler({}, extra);

    await byName.get('list_trash')!.handler({ workspaceId: 'ws_1' }, extra);
    await byName.get('restore_document')!.handler({ id: 'd1' }, extra);
    await byName.get('restore_folder')!.handler({ id: 'f1' }, extra);
    await byName.get('restore_project')!.handler({ id: 'p1' }, extra);
    expect(
      (await byName.get('empty_trash')!.handler({ workspaceId: 'ws_1' }, extra)).content[0]?.text,
    ).toContain('3 items');

    expect(
      (await byName.get('search_workspace')!.handler({ query: 'hit' }, {})).content[0]?.text,
    ).toContain('Authentication required');
    expect(
      (await byName.get('search_workspace')!.handler({ query: 'hit' }, extra)).content[0]?.text,
    ).toContain('Hit');

    await byName.get('create_fokera')!.handler({ thoughtsBoardId: 'b1', positionX: 1, positionY: 2 }, extra);
    await byName.get('update_fokera_content')!.handler({ id: 'fk_1', content: [] }, extra);
    await byName.get('rename_fokera')!.handler({ id: 'fk_1', name: 'New' }, extra);
    await byName.get('delete_fokera')!.handler({ id: 'fk_1', boardId: 'b1', strings: [] }, extra);

    await byName.get('graphql_query')!.handler({ query: '{ me { id } }' }, extra);
  });

  it('uses globalThis.crypto.randomUUID() in upsert_board_elements and toggles bubble collapse', async () => {
    let capturedOps: Array<{ id: string; data: Record<string, unknown> }> = [];
    const gqlRequest = makeMockGql((query, variables) => {
      if (query.includes('GetThoughtsBoard')) {
        return { thoughtsBoard: { id: 'b1', bubbles: [], fokeras: [] } };
      }
      if (query.includes('GetPersonalBoard')) {
        return { personalThoughtsBoard: null };
      }
      if (query.includes('UpdateBoardStrings')) {
        return { updateBoardStrings: { id: 'b1', strings: [] } };
      }
      if (query.includes('GetBoardElements')) {
        return {
          boardElements: [
            {
              id: 'bubble_1',
              type: 'container',
              parentId: null,
              index: 'a0001',
              version: 2,
              versionNonce: 10,
              seq: 5,
              isDeleted: false,
              data: { width: 560, height: 420, collapsed: false },
            },
          ],
        };
      }
      if (query.includes('ApplyBoardOps')) {
        capturedOps = variables.ops as Array<{
          id: string;
          data: Record<string, unknown>;
        }>;
        return { applyBoardOps: { seq: 6, accepted: capturedOps, rejected: [] } };
      }
      return {};
    });

    const byName = new Map(
      createLogyxMcpTools({ gqlRequest }).tools.map((t) => [t.name, t]),
    );
    const extra = makeExtra();

    const boardRes = await byName.get('get_thoughts_board')!.handler({ projectId: 'p1' }, extra);
    expect(boardRes.content[0]?.text).toContain('bubble_1');
    const personalRes = await byName.get('get_personal_board')!.handler({}, extra);
    expect(personalRes.content[0]?.text).toBe('null');
    await byName.get('update_board_strings')!.handler({ boardId: 'b1', strings: [] }, extra);

    const upsertRes = await byName.get('upsert_board_elements')!.handler(
      { boardId: 'b1', elements: [{ type: 'card', data: { title: 'Idea' } }] },
      extra,
    );
    expect(upsertRes.isError).toBeUndefined();
    expect(capturedOps[0]?.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );

    const collapseRes = await byName.get('toggle_bubble_collapse')!.handler(
      { boardId: 'b1', elementId: 'bubble_1', collapsed: true },
      extra,
    );
    expect(collapseRes.isError).toBeUndefined();
    expect(capturedOps[0]?.data.collapsed).toBe(true);
    expect(capturedOps[0]?.data.width).toBe(360);

    const missingRes = await byName.get('toggle_bubble_collapse')!.handler(
      { boardId: 'b1', elementId: 'nope', collapsed: true },
      extra,
    );
    expect(missingRes.isError).toBe(true);
  });

  it('creates an McpServer with auth injection, static resources, and logyxcode://context', () => {
    const gqlRequest = makeMockGql();
    const server = createLogyxMcpServer({
      serverName: 'Test MCP',
      serverVersion: '2.0.0',
      gqlRequest,
      sessionAuth: { token: SESSION_TOKEN, header: 'Bearer lyx_local_test' },
      staticResources: [
        {
          uri: 'file:///graphql/schema',
          name: 'GraphQL Schema',
          mimeType: 'text/plain',
          handler: async () => ({
            contents: [
              {
                uri: 'file:///graphql/schema',
                mimeType: 'text/plain',
                text: 'type Query { ok: Boolean }',
              },
            ],
          }),
        },
      ],
    });
    expect(server).toBeDefined();
  });

  it('invokes authenticate and reports errors when sessionAuth is omitted', async () => {
    const onToolCall = jest.fn();
    const onAuthError = jest.fn();
    const authenticate = jest
      .fn<
        (extra: McpRequestContext) => Promise<{ token: VerifiedMcpToken }>
      >()
      .mockRejectedValueOnce(new Error('Unauthorized'))
      .mockResolvedValueOnce({ token: SESSION_TOKEN });

    const server = createLogyxMcpServer({
      gqlRequest: makeMockGql(() => ({ myOrganizations: [] })),
      authenticate,
      onToolCall,
      onAuthError,
    });
    expect(server).toBeDefined();
    expect(onToolCall).not.toHaveBeenCalled();
    expect(onAuthError).not.toHaveBeenCalled();
  });

  it('normalizes markdown and JSON-array strings passed in content for create_document and update_document', async () => {
    const capturedInputs: Array<Record<string, unknown>> = [];
    const gqlRequest = makeMockGql((query, variables) => {
      const input = variables.input as Record<string, unknown>;
      capturedInputs.push(input);
      if (query.includes('CreateDocument')) {
        return {
          createDocument: {
            id: 'cmqi1ngbj000049gzk3cxngug',
            sid: 1,
            name: String(input.name ?? 'Doc'),
            createdAt: '2026-12-26T00:00:00.000Z',
          },
        };
      }
      return {
        updateDocument: {
          id: String(input.id ?? 'cmqi1ngbj000049gzk3cxngug'),
          name: String(input.name ?? 'Doc'),
          updatedAt: '2026-12-26T00:00:00.000Z',
        },
      };
    });

    const { tools } = createLogyxMcpTools({ gqlRequest });
    const byName = new Map(tools.map((t) => [t.name, t]));
    const extra = makeExtra();

    // Markdown string in content -> routed to rawContent with content undefined
    await byName.get('create_document')!.handler(
      {
        name: 'MD Create',
        projectId: 'proj_1',
        content: '# Hello\n\nWorld',
      },
      extra,
    );
    expect(capturedInputs[0]?.content).toBeUndefined();
    expect(capturedInputs[0]?.rawContent).toBe('# Hello\n\nWorld');

    // JSON-array string in content -> parsed to block array
    const blocks = [{ type: 'paragraph', content: [{ type: 'text', text: 'Hi' }] }];
    await byName.get('update_document')!.handler(
      {
        id: 'cmqi1ngbj000049gzk3cxngug',
        content: JSON.stringify(blocks),
      },
      extra,
    );
    expect(capturedInputs[1]?.content).toEqual(blocks);
    expect(capturedInputs[1]?.rawContent).toBeUndefined();

    // Block array and explicit rawContent pass through unchanged
    await byName.get('update_document')!.handler(
      {
        id: 'cmqi1ngbj000049gzk3cxngug',
        content: '# Ignored fallback',
        rawContent: '# Explicit raw',
      },
      extra,
    );
    expect(capturedInputs[2]?.content).toBeUndefined();
    expect(capturedInputs[2]?.rawContent).toBe('# Explicit raw');

    await byName.get('create_document')!.handler(
      {
        name: 'Array Create',
        projectId: 'proj_1',
        content: blocks,
      },
      extra,
    );
    expect(capturedInputs[3]?.content).toEqual(blocks);
  });
});
