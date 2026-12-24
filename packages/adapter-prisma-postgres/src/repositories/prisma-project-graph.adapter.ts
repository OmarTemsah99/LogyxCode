import type { ProjectGraphSnapshot } from '@logyx/core/domain';
import type { ProjectGraphReadPort } from '@logyx/core/ports';
import { toString } from '../types/mappers.js';
import type {
  Prisma8ClientLike,
  Prisma8PublicNamespace,
  Prisma8Row,
} from '../types/prisma8-client.js';

export type DecryptBoardElementDataFn = (
  workspaceId: string,
  data: unknown,
) => Promise<unknown>;

async function safeAll(
  loader: () => Promise<Prisma8Row[] | null | undefined>,
): Promise<Prisma8Row[]> {
  try {
    return (await loader()) ?? [];
  } catch {
    return [];
  }
}

async function loadTickets(
  publicOrm: Prisma8PublicNamespace,
  projectId: string,
): Promise<Array<{ id: string; title: string }>> {
  if (!publicOrm.KanbanTicket) {
    return [];
  }
  const rows = await safeAll(() =>
    publicOrm.KanbanTicket!.where({ projectId }).all(),
  );
  return rows.map((row) => ({
    id: toString(row.id),
    title:
      typeof row.title === 'string' && row.title.length > 0
        ? row.title
        : 'Ticket',
  }));
}

async function loadTicketLinks(
  publicOrm: Prisma8PublicNamespace,
  ticketIds: string[],
): Promise<{
  ticketDocumentLinks: Array<{ ticketId: string; documentId: string }>;
  ticketFokeraLinks: Array<{ ticketId: string; fokeraId: string }>;
}> {
  if (ticketIds.length === 0) {
    return { ticketDocumentLinks: [], ticketFokeraLinks: [] };
  }
  const tdRows = publicOrm.TicketDocumentLink
    ? await safeAll(() =>
        publicOrm.TicketDocumentLink!.where((l) =>
          l.ticketId.in(ticketIds),
        ).all(),
      )
    : [];
  const tfRows = publicOrm.TicketFokeraLink
    ? await safeAll(() =>
        publicOrm.TicketFokeraLink!.where((l) =>
          l.ticketId.in(ticketIds),
        ).all(),
      )
    : [];

  return {
    ticketDocumentLinks: tdRows.map((row) => ({
      ticketId: toString(row.ticketId),
      documentId: toString(row.documentId),
    })),
    ticketFokeraLinks: tfRows.map((row) => ({
      ticketId: toString(row.ticketId),
      fokeraId: toString(row.fokeraId),
    })),
  };
}

async function loadBoardSnapshot(
  publicOrm: Prisma8PublicNamespace,
  projectId: string,
  workspaceId: string,
  decryptBoardElementData?: DecryptBoardElementDataFn,
): Promise<{
  fokeras: ProjectGraphSnapshot['fokeras'];
  boardElements: ProjectGraphSnapshot['boardElements'];
}> {
  if (!publicOrm.ThoughtsBoard) {
    return { fokeras: [], boardElements: [] };
  }
  let board: Prisma8Row | null = null;
  try {
    board = await publicOrm.ThoughtsBoard.first({ projectId });
  } catch {
    return { fokeras: [], boardElements: [] };
  }
  if (!board?.id) {
    return { fokeras: [], boardElements: [] };
  }

  const boardId = toString(board.id);
  const fokeraRows = publicOrm.Fokera
    ? await safeAll(() =>
        publicOrm.Fokera!.where({ thoughtsBoardId: boardId }).all(),
      )
    : [];
  const elementRows = publicOrm.BoardElement
    ? await safeAll(() =>
        publicOrm.BoardElement!.where({ thoughtsBoardId: boardId }).all(),
      )
    : [];

  const fokeras = fokeraRows.map((row) => ({
    id: toString(row.id),
    elementId: typeof row.elementId === 'string' ? row.elementId : toString(row.id),
    name:
      typeof row.name === 'string' && row.name.length > 0
        ? row.name
        : 'Fokera Card',
  }));

  const boardElements: ProjectGraphSnapshot['boardElements'] = [];
  for (const rawEl of elementRows) {
    if (rawEl.isDeleted) {
      continue;
    }
    const data = decryptBoardElementData
      ? await decryptBoardElementData(workspaceId, rawEl.data)
      : rawEl.data;
    boardElements.push({
      id: toString(rawEl.id),
      type: toString(rawEl.type),
      parentId: typeof rawEl.parentId === 'string' ? rawEl.parentId : null,
      isDeleted: false,
      data,
    });
  }

  return { fokeras, boardElements };
}

export function createPrismaProjectGraphReadAdapter(
  client: Prisma8ClientLike,
  options?: { decryptBoardElementData?: DecryptBoardElementDataFn },
): ProjectGraphReadPort {
  return {
    async loadSnapshot(
      projectId: string,
      workspaceId: string,
    ): Promise<ProjectGraphSnapshot> {
      const publicOrm = client.orm.public;
      const docRows =
        (await publicOrm.Document.where({ projectId, deletedAt: null }).all()) ??
        [];
      const linkRows =
        (await publicOrm.DocumentLink.where({ projectId }).all()) ?? [];

      const documents = docRows.map((doc) => ({
        id: toString(doc.id),
        name:
          typeof doc.name === 'string' && doc.name.length > 0
            ? doc.name
            : 'Untitled Document',
      }));
      const documentLinks = linkRows.map((link) => ({
        sourceId: toString(link.sourceId),
        targetId: toString(link.targetId),
      }));

      const tickets = await loadTickets(publicOrm, projectId);
      const { ticketDocumentLinks, ticketFokeraLinks } = await loadTicketLinks(
        publicOrm,
        tickets.map((ticket) => ticket.id),
      );
      const { fokeras, boardElements } = await loadBoardSnapshot(
        publicOrm,
        projectId,
        workspaceId,
        options?.decryptBoardElementData,
      );

      return {
        documents,
        documentLinks,
        tickets,
        ticketDocumentLinks,
        ticketFokeraLinks,
        fokeras,
        boardElements,
      };
    },
  };
}
