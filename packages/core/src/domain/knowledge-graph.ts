import type {
  DocumentGraphEdge,
  DocumentGraphEntity,
  DocumentGraphNode,
  ProjectGraphSnapshot,
} from './entities.js';

interface GraphBuilderState {
  nodeMap: Map<string, DocumentGraphNode>;
  edgeMap: Map<string, DocumentGraphEdge>;
  elementToNodeId: Map<string, string>;
  deferredEdges: Array<{ sourceId: string; targetId: string; relation: string }>;
}

function toStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) {
    return [];
  }
  return val.filter(
    (item): item is string => typeof item === 'string' && item.length > 0,
  );
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function registerNode(state: GraphBuilderState, node: DocumentGraphNode): void {
  if (!state.nodeMap.has(node.id)) {
    state.nodeMap.set(node.id, node);
  }
}

function registerEdge(
  state: GraphBuilderState,
  sourceId: string,
  targetId: string,
  relation: string,
): void {
  if (!sourceId || !targetId || sourceId === targetId) {
    return;
  }
  if (!state.nodeMap.has(sourceId) || !state.nodeMap.has(targetId)) {
    return;
  }
  const key = `${sourceId}->${targetId}:${relation}`;
  const reverseKey = `${targetId}->${sourceId}:${relation}`;
  if (!state.edgeMap.has(key) && !state.edgeMap.has(reverseKey)) {
    state.edgeMap.set(key, { sourceId, targetId, relation });
  }
}

function appendCardElement(
  state: GraphBuilderState,
  fokeraByElementId: Map<string, { id: string; name: string }>,
  rawEl: ProjectGraphSnapshot['boardElements'][number],
  data: Record<string, unknown>,
  meta: Record<string, unknown>,
): void {
  const matchedFokera = fokeraByElementId.get(rawEl.id);
  const nodeId = matchedFokera ? matchedFokera.id : rawEl.id;
  state.elementToNodeId.set(rawEl.id, nodeId);

  const name =
    (typeof data.title === 'string' && data.title) ||
    (matchedFokera?.name ? matchedFokera.name : '') ||
    'Fokera Card';

  registerNode(state, {
    id: nodeId,
    elementId: rawEl.id,
    name,
    linkCount: 0,
    kind: 'FOKERA',
  });

  for (const docId of toStringArray(meta.linkedDocumentIds)) {
    state.deferredEdges.push({ sourceId: nodeId, targetId: docId, relation: 'FOKERA_TO_DOC' });
  }
  for (const ticketId of toStringArray(meta.linkedTicketIds)) {
    state.deferredEdges.push({ sourceId: ticketId, targetId: nodeId, relation: 'TICKET_TO_FOKERA' });
  }
  if (rawEl.parentId) {
    state.deferredEdges.push({
      sourceId: rawEl.parentId,
      targetId: nodeId,
      relation: 'BUBBLE_TO_FOKERA',
    });
  }
}

function appendBubbleElement(
  state: GraphBuilderState,
  rawEl: ProjectGraphSnapshot['boardElements'][number],
  data: Record<string, unknown>,
  meta: Record<string, unknown>,
): void {
  state.elementToNodeId.set(rawEl.id, rawEl.id);
  registerNode(state, {
    id: rawEl.id,
    elementId: rawEl.id,
    name: typeof data.label === 'string' && data.label ? data.label : 'Thought Bubble',
    linkCount: 0,
    kind: 'BUBBLE',
  });

  for (const docId of toStringArray(meta.linkedDocumentIds)) {
    state.deferredEdges.push({ sourceId: rawEl.id, targetId: docId, relation: 'BUBBLE_TO_DOC' });
  }
  for (const ticketId of toStringArray(meta.linkedTicketIds)) {
    state.deferredEdges.push({ sourceId: ticketId, targetId: rawEl.id, relation: 'TICKET_TO_BUBBLE' });
  }
  if (rawEl.parentId) {
    state.deferredEdges.push({
      sourceId: rawEl.parentId,
      targetId: rawEl.id,
      relation: 'BUBBLE_TO_FOKERA',
    });
  }
}

function appendArrowElement(
  state: GraphBuilderState,
  data: Record<string, unknown>,
): void {
  const startBinding = asRecord(data.startBinding);
  const endBinding = asRecord(data.endBinding);
  const startElId =
    typeof startBinding.elementId === 'string' ? startBinding.elementId : null;
  const endElId =
    typeof endBinding.elementId === 'string' ? endBinding.elementId : null;
  if (startElId && endElId) {
    state.deferredEdges.push({
      sourceId: startElId,
      targetId: endElId,
      relation: 'CANVAS_ARROW',
    });
  }
}

function appendBoardElements(
  state: GraphBuilderState,
  snapshot: ProjectGraphSnapshot,
): void {
  const fokeraByElementId = new Map<string, { id: string; name: string }>();
  for (const fokera of snapshot.fokeras) {
    const elId = fokera.elementId ?? fokera.id;
    fokeraByElementId.set(elId, fokera);
    state.elementToNodeId.set(elId, fokera.id);
    registerNode(state, {
      id: fokera.id,
      elementId: elId,
      name: fokera.name || 'Fokera Card',
      linkCount: 0,
      kind: 'FOKERA',
    });
  }

  for (const rawEl of snapshot.boardElements) {
    if (rawEl.isDeleted) {
      continue;
    }
    const data = asRecord(rawEl.data);
    const meta = asRecord(data.meta);

    if (rawEl.type === 'card') {
      appendCardElement(state, fokeraByElementId, rawEl, data, meta);
    } else if (rawEl.type === 'container' || rawEl.type === 'bubble') {
      appendBubbleElement(state, rawEl, data, meta);
    } else if (rawEl.type === 'arrow') {
      appendArrowElement(state, data);
    }
  }
}

export function assembleKnowledgeGraph(
  snapshot: ProjectGraphSnapshot,
): DocumentGraphEntity {
  const state: GraphBuilderState = {
    nodeMap: new Map(),
    edgeMap: new Map(),
    elementToNodeId: new Map(),
    deferredEdges: [],
  };

  for (const doc of snapshot.documents) {
    registerNode(state, {
      id: doc.id,
      name: doc.name || 'Untitled Document',
      linkCount: 0,
      kind: 'DOCUMENT',
    });
  }

  for (const link of snapshot.documentLinks) {
    registerEdge(state, link.sourceId, link.targetId, 'DOC_TO_DOC');
  }

  for (const ticket of snapshot.tickets) {
    registerNode(state, {
      id: ticket.id,
      name: ticket.title || 'Ticket',
      linkCount: 0,
      kind: 'TICKET',
    });
  }

  appendBoardElements(state, snapshot);

  for (const link of snapshot.ticketDocumentLinks) {
    registerEdge(state, link.ticketId, link.documentId, 'TICKET_TO_DOC');
  }
  for (const link of snapshot.ticketFokeraLinks) {
    registerEdge(state, link.ticketId, link.fokeraId, 'TICKET_TO_FOKERA');
  }
  for (const edge of state.deferredEdges) {
    const resolvedSource = state.elementToNodeId.get(edge.sourceId) ?? edge.sourceId;
    const resolvedTarget = state.elementToNodeId.get(edge.targetId) ?? edge.targetId;
    registerEdge(state, resolvedSource, resolvedTarget, edge.relation);
  }

  const edges = Array.from(state.edgeMap.values());
  const counts = new Map<string, number>();
  for (const edge of edges) {
    counts.set(edge.sourceId, (counts.get(edge.sourceId) ?? 0) + 1);
    counts.set(edge.targetId, (counts.get(edge.targetId) ?? 0) + 1);
  }

  const nodes = Array.from(state.nodeMap.values()).map((node) => ({
    ...node,
    linkCount: counts.get(node.id) ?? 0,
  }));

  return { nodes, edges };
}
