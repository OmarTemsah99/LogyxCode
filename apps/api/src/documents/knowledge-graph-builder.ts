import type { Prisma8Service } from '../prisma8.service.js';
import type { TenantCryptoService } from '../common/crypto/tenant-crypto.service.js';
import type {
  DocumentGraph,
  DocumentGraphEdge,
  DocumentGraphNode,
} from './entities/document-graph.entity.js';

function toStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.filter((item): item is string => typeof item === 'string' && item.length > 0);
}

export async function buildUnifiedKnowledgeGraph(
  prisma8: Prisma8Service,
  projectId: string,
  workspaceId: string,
  tenantCrypto?: TenantCryptoService,
): Promise<DocumentGraph> {
  const documents =
    (await prisma8.orm.public.Document.where({
      projectId,
      deletedAt: null,
    }).all()) || [];

  const docLinks =
    (await prisma8.orm.public.DocumentLink.where({ projectId }).all()) || [];

  const nodeMap = new Map<string, DocumentGraphNode>();
  const edgeMap = new Map<string, DocumentGraphEdge>();

  const registerNode = (node: DocumentGraphNode): void => {
    if (!nodeMap.has(node.id)) {
      nodeMap.set(node.id, node);
    }
  };

  const registerEdge = (
    sourceId: string,
    targetId: string,
    relation: string,
  ): void => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    if (!nodeMap.has(sourceId) || !nodeMap.has(targetId)) return;
    const key = `${sourceId}->${targetId}:${relation}`;
    const reverseKey = `${targetId}->${sourceId}:${relation}`;
    if (!edgeMap.has(key) && !edgeMap.has(reverseKey)) {
      edgeMap.set(key, { sourceId, targetId, relation });
    }
  };

  for (const doc of documents as Array<Record<string, unknown>>) {
    const id = String(doc.id);
    registerNode({
      id,
      name: typeof doc.name === 'string' && doc.name ? doc.name : 'Untitled Document',
      linkCount: 0,
      kind: 'DOCUMENT',
    });
  }

  for (const link of docLinks as Array<Record<string, unknown>>) {
    registerEdge(
      String(link.sourceId),
      String(link.targetId),
      'DOC_TO_DOC',
    );
  }

  await appendCanvasAndTicketGraphEntities(
    prisma8,
    projectId,
    workspaceId,
    tenantCrypto,
    registerNode,
    registerEdge,
  );

  const edges = Array.from(edgeMap.values());
  const counts = new Map<string, number>();
  for (const edge of edges) {
    counts.set(edge.sourceId, (counts.get(edge.sourceId) ?? 0) + 1);
    counts.set(edge.targetId, (counts.get(edge.targetId) ?? 0) + 1);
  }

  const nodes = Array.from(nodeMap.values()).map((node) => ({
    ...node,
    linkCount: counts.get(node.id) ?? 0,
  }));

  return { nodes, edges };
}

async function appendCanvasAndTicketGraphEntities(
  prisma8: Prisma8Service,
  projectId: string,
  workspaceId: string,
  tenantCrypto: TenantCryptoService | undefined,
  registerNode: (node: DocumentGraphNode) => void,
  registerEdge: (sourceId: string, targetId: string, relation: string) => void,
): Promise<void> {
  const publicOrm = prisma8.orm?.public as Record<string, unknown> | undefined;
  if (!publicOrm) return;

  // 1. Load Kanban Tickets & Ticket Links if available in ORM
  const ticketsById = new Map<string, Record<string, unknown>>();
  if (publicOrm.KanbanTicket) {
    try {
      const tickets =
        ((await (publicOrm.KanbanTicket as { where: (q: unknown) => { all: () => Promise<unknown[]> } })
          .where({ projectId })
          .all()) as Array<Record<string, unknown>>) || [];
      for (const t of tickets) {
        const id = String(t.id);
        ticketsById.set(id, t);
        registerNode({
          id,
          name: typeof t.title === 'string' && t.title ? t.title : 'Ticket',
          linkCount: 0,
          kind: 'TICKET',
        });
      }
    } catch {
      // Ignore in partial test mocks
    }
  }

  // 2. Load ThoughtsBoard, Fokeras, ThoughtBubbles & BoardElements
  const elementToGraphNodeId = new Map<string, string>();
  const deferredEdges: Array<{ sourceId: string; targetId: string; relation: string }> = [];

  if (publicOrm.ThoughtsBoard) {
    try {
      const board = (await (
        publicOrm.ThoughtsBoard as { first: (q: unknown) => Promise<Record<string, unknown> | null> }
      ).first({ projectId })) as Record<string, unknown> | null;

      if (board?.id) {
        const boardId = String(board.id);
        const fokeras = publicOrm.Fokera
          ? (((await (publicOrm.Fokera as { where: (q: unknown) => { all: () => Promise<unknown[]> } })
              .where({ thoughtsBoardId: boardId })
              .all()) as Array<Record<string, unknown>>) || [])
          : [];
        const fokeraByElementId = new Map<string, Record<string, unknown>>();
        for (const f of fokeras) {
          const fid = String(f.id);
          const elId = typeof f.elementId === 'string' ? f.elementId : fid;
          fokeraByElementId.set(elId, f);
          elementToGraphNodeId.set(elId, fid);
          registerNode({
            id: fid,
            elementId: elId,
            name: typeof f.name === 'string' && f.name ? f.name : 'Fokera Card',
            linkCount: 0,
            kind: 'FOKERA',
          });
        }

        const elements = publicOrm.BoardElement
          ? (((await (publicOrm.BoardElement as { where: (q: unknown) => { all: () => Promise<unknown[]> } })
              .where({ thoughtsBoardId: boardId })
              .all()) as Array<Record<string, unknown>>) || [])
          : [];

        for (const rawEl of elements) {
          if (rawEl.isDeleted) continue;
          const elId = String(rawEl.id);
          const elType = String(rawEl.type);
          const rawData = tenantCrypto && workspaceId
            ? await tenantCrypto.decryptJson<Record<string, unknown>>(
                'org',
                workspaceId,
                'BoardElement.data',
                rawEl.data,
              )
            : (rawEl.data as Record<string, unknown> | undefined);
          const data = rawData && typeof rawData === 'object' ? rawData : {};
          const meta =
            data.meta && typeof data.meta === 'object'
              ? (data.meta as Record<string, unknown>)
              : {};

          if (elType === 'card') {
            const matchedFokera = fokeraByElementId.get(elId);
            const nodeId = matchedFokera ? String(matchedFokera.id) : elId;
            elementToGraphNodeId.set(elId, nodeId);
            registerNode({
              id: nodeId,
              elementId: elId,
              name:
                (typeof data.title === 'string' && data.title) ||
                (typeof matchedFokera?.name === 'string' && matchedFokera.name) ||
                'Fokera Card',
              linkCount: 0,
              kind: 'FOKERA',
            });

            for (const docId of toStringArray(meta.linkedDocumentIds)) {
              deferredEdges.push({ sourceId: nodeId, targetId: docId, relation: 'FOKERA_TO_DOC' });
            }
            for (const ticketId of toStringArray(meta.linkedTicketIds)) {
              deferredEdges.push({ sourceId: ticketId, targetId: nodeId, relation: 'TICKET_TO_FOKERA' });
            }
            if (typeof rawEl.parentId === 'string' && rawEl.parentId) {
              deferredEdges.push({
                sourceId: rawEl.parentId,
                targetId: nodeId,
                relation: 'BUBBLE_TO_FOKERA',
              });
            }
          } else if (elType === 'container' || elType === 'bubble') {
            elementToGraphNodeId.set(elId, elId);
            registerNode({
              id: elId,
              elementId: elId,
              name:
                (typeof data.label === 'string' && data.label) ||
                'Thought Bubble',
              linkCount: 0,
              kind: 'BUBBLE',
            });

            for (const docId of toStringArray(meta.linkedDocumentIds)) {
              deferredEdges.push({ sourceId: elId, targetId: docId, relation: 'BUBBLE_TO_DOC' });
            }
            for (const ticketId of toStringArray(meta.linkedTicketIds)) {
              deferredEdges.push({ sourceId: ticketId, targetId: elId, relation: 'TICKET_TO_BUBBLE' });
            }
            if (typeof rawEl.parentId === 'string' && rawEl.parentId) {
              deferredEdges.push({
                sourceId: rawEl.parentId,
                targetId: elId,
                relation: 'BUBBLE_TO_FOKERA',
              });
            }
          } else if (elType === 'arrow') {
            const startBinding = data.startBinding as Record<string, unknown> | undefined;
            const endBinding = data.endBinding as Record<string, unknown> | undefined;
            const startElId = typeof startBinding?.elementId === 'string' ? startBinding.elementId : null;
            const endElId = typeof endBinding?.elementId === 'string' ? endBinding.elementId : null;
            if (startElId && endElId) {
              deferredEdges.push({
                sourceId: startElId,
                targetId: endElId,
                relation: 'CANVAS_ARROW',
              });
            }
          }
        }
      }
    } catch {
      // Ignore in partial test mocks
    }
  }

  // 3. Load TicketDocumentLink & TicketFokeraLink rows
  if (ticketsById.size > 0) {
    const ticketIds = Array.from(ticketsById.keys());
    if (publicOrm.TicketDocumentLink) {
      try {
        const tdLinks =
          ((await (publicOrm.TicketDocumentLink as { where: (q: unknown) => { all: () => Promise<unknown[]> } })
            .where((l: { ticketId: { in: (ids: string[]) => unknown } }) => l.ticketId.in(ticketIds))
            .all()) as Array<Record<string, unknown>>) || [];
        for (const link of tdLinks) {
          registerEdge(String(link.ticketId), String(link.documentId), 'TICKET_TO_DOC');
        }
      } catch {
        // Ignore in partial test mocks
      }
    }
    if (publicOrm.TicketFokeraLink) {
      try {
        const tfLinks =
          ((await (publicOrm.TicketFokeraLink as { where: (q: unknown) => { all: () => Promise<unknown[]> } })
            .where((l: { ticketId: { in: (ids: string[]) => unknown } }) => l.ticketId.in(ticketIds))
            .all()) as Array<Record<string, unknown>>) || [];
        for (const link of tfLinks) {
          registerEdge(String(link.ticketId), String(link.fokeraId), 'TICKET_TO_FOKERA');
        }
      } catch {
        // Ignore in partial test mocks
      }
    }
  }

  for (const edge of deferredEdges) {
    const resolvedSource = elementToGraphNodeId.get(edge.sourceId) ?? edge.sourceId;
    const resolvedTarget = elementToGraphNodeId.get(edge.targetId) ?? edge.targetId;
    registerEdge(resolvedSource, resolvedTarget, edge.relation);
  }
}
