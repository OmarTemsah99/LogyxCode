import type { ApolloClient } from '@apollo/client';
import {
  ApplyBoardOpsDocument,
  BoardElementsDocument,
  CreateDocumentDocument,
  CreateFolderDocument,
  CreateKanbanTicketDocument,
  DocumentGraphDocument,
  GetKanbanColumnsDocument,
  GetKanbanTicketsDocument,
  GetMyDocumentsDocument,
  GetMyFoldersDocument,
  GetMyProjectsDocument,
  LinkDocumentToTicketDocument,
  SyncDocumentLinksDocument,
  ThoughtsBoardDocument,
  TicketPriority,
  UpdateDocumentDocument,
} from '@/src/gql/graphql';
import {
  buildStarterBoardOps,
  getStarterTemplate,
  resolveDocumentBlocks,
  resolveKanbanColumnId,
  type StarterDocumentRef,
  type StarterTemplateDefinition,
  type StarterTemplateId,
  type StarterTicketPriority,
} from './starter-templates';

export interface SeedStarterTemplateOptions {
  readonly apolloClient: ApolloClient;
  readonly workspaceId: string;
  readonly projectId: string;
  readonly templateId: StarterTemplateId;
  readonly onProgress?: (stage: string) => void;
}

export interface SeedStarterTemplateResult {
  readonly initialDocumentId: string | null;
  readonly folderCount: number;
  readonly documentCount: number;
  readonly boardElementCount: number;
  readonly ticketCount: number;
}

const PRIORITY_MAP: Readonly<Record<StarterTicketPriority, TicketPriority>> = {
  URGENT: TicketPriority.Urgent,
  HIGH: TicketPriority.High,
  MEDIUM: TicketPriority.Medium,
  LOW: TicketPriority.Low,
};

async function seedFolders(
  apolloClient: ApolloClient,
  projectId: string,
  template: StarterTemplateDefinition,
): Promise<Map<string, string>> {
  const folderMap = new Map<string, string>();
  for (const folder of template.folders) {
    const parentId = folder.parentKey
      ? (folderMap.get(folder.parentKey) ?? null)
      : null;
    const res = await apolloClient.mutate({
      mutation: CreateFolderDocument,
      variables: {
        createFolderInput: {
          name: folder.name,
          projectId,
          parentId,
        },
      },
    });
    const createdId = res.data?.createFolder?.id;
    if (createdId) {
      folderMap.set(folder.key, createdId);
    }
  }
  return folderMap;
}

async function seedDocumentsAndLinks(
  apolloClient: ApolloClient,
  projectId: string,
  template: StarterTemplateDefinition,
  folderMap: ReadonlyMap<string, string>,
): Promise<Map<string, StarterDocumentRef>> {
  const docMap = new Map<string, StarterDocumentRef>();

  for (const doc of template.documents) {
    const folderId = doc.folderKey
      ? (folderMap.get(doc.folderKey) ?? null)
      : null;
    const stubContent = [
      {
        id: `${doc.key}-init`,
        type: 'heading',
        props: { level: 1 },
        content: [{ type: 'text', text: doc.name, styles: {} }],
        children: [],
      },
    ];
    const res = await apolloClient.mutate({
      mutation: CreateDocumentDocument,
      variables: {
        createDocumentInput: {
          name: doc.name,
          projectId,
          folderId,
          content: stubContent,
        },
      },
    });
    const created = res.data?.createDocument;
    if (created?.id) {
      docMap.set(doc.key, { id: created.id, name: doc.name });
    }
  }

  for (const doc of template.documents) {
    const ref = docMap.get(doc.key);
    if (!ref) {
      continue;
    }
    const folderId = doc.folderKey
      ? (folderMap.get(doc.folderKey) ?? null)
      : null;
    const { content, linkedDocIds } = resolveDocumentBlocks(
      doc.key,
      doc.blocks,
      docMap,
    );
    await apolloClient.mutate({
      mutation: UpdateDocumentDocument,
      variables: {
        updateDocumentInput: {
          id: ref.id,
          projectId,
          folderId,
          content,
        },
      },
    });
    if (linkedDocIds.length > 0) {
      await apolloClient.mutate({
        mutation: SyncDocumentLinksDocument,
        variables: {
          sourceId: ref.id,
          projectId,
          newTargetIds: linkedDocIds,
        },
      });
    }
  }

  return docMap;
}

async function seedThoughtsBoard(
  apolloClient: ApolloClient,
  projectId: string,
  templateId: StarterTemplateId,
): Promise<{ boardId: string | null; elementCount: number }> {
  try {
    const boardRes = await apolloClient.query({
      query: ThoughtsBoardDocument,
      variables: { projectId },
      fetchPolicy: 'network-only',
    });
    const boardId = boardRes.data?.thoughtsBoard?.id ?? null;
    if (!boardId) {
      return { boardId: null, elementCount: 0 };
    }
    const ops = buildStarterBoardOps(templateId);
    await apolloClient.mutate({
      mutation: ApplyBoardOpsDocument,
      variables: { boardId, ops },
    });
    return { boardId, elementCount: ops.length };
  } catch {
    return { boardId: null, elementCount: 0 };
  }
}

async function seedKanbanTickets(
  apolloClient: ApolloClient,
  projectId: string,
  template: StarterTemplateDefinition,
  docMap: ReadonlyMap<string, StarterDocumentRef>,
): Promise<number> {
  try {
    const colRes = await apolloClient.query({
      query: GetKanbanColumnsDocument,
      variables: { projectId },
      fetchPolicy: 'network-only',
    });
    const columns = colRes.data?.kanbanColumns ?? [];
    let createdCount = 0;

    for (const ticket of template.tickets) {
      const status = resolveKanbanColumnId(ticket.column, columns);
      const dueDate =
        typeof ticket.dueInDays === 'number'
          ? new Date(Date.now() + ticket.dueInDays * 86_400_000)
          : undefined;
      const ticketRes = await apolloClient.mutate({
        mutation: CreateKanbanTicketDocument,
        variables: {
          input: {
            projectId,
            title: ticket.title,
            description: ticket.description,
            priority: PRIORITY_MAP[ticket.priority],
            ...(status ? { status } : {}),
            ...(dueDate ? { dueDate } : {}),
          },
        },
      });
      const ticketId = ticketRes.data?.createKanbanTicket?.id;
      if (!ticketId) {
        continue;
      }
      createdCount += 1;
      for (const docKey of ticket.linkedDocKeys) {
        const docRef = docMap.get(docKey);
        if (!docRef) {
          continue;
        }
        await apolloClient.mutate({
          mutation: LinkDocumentToTicketDocument,
          variables: {
            ticketId,
            documentId: docRef.id,
          },
        });
      }
    }
    return createdCount;
  } catch {
    return 0;
  }
}

async function refetchProjectCaches(
  apolloClient: ApolloClient,
  workspaceId: string,
  projectId: string,
  boardId: string | null,
): Promise<void> {
  const queries: Array<Promise<unknown>> = [
    apolloClient.query({
      query: GetMyProjectsDocument,
      variables: { workspaceId },
      fetchPolicy: 'network-only',
    }),
    apolloClient.query({
      query: GetMyFoldersDocument,
      variables: { projectId },
      fetchPolicy: 'network-only',
    }),
    apolloClient.query({
      query: GetMyDocumentsDocument,
      variables: { workspaceId, projectId },
      fetchPolicy: 'network-only',
    }),
    apolloClient.query({
      query: DocumentGraphDocument,
      variables: { workspaceId, projectId },
      fetchPolicy: 'network-only',
    }),
    apolloClient.query({
      query: GetKanbanColumnsDocument,
      variables: { projectId },
      fetchPolicy: 'network-only',
    }),
    apolloClient.query({
      query: GetKanbanTicketsDocument,
      variables: { projectId },
      fetchPolicy: 'network-only',
    }),
  ];
  if (boardId) {
    queries.push(
      apolloClient.query({
        query: BoardElementsDocument,
        variables: { boardId },
        fetchPolicy: 'network-only',
      }),
    );
  }
  await Promise.allSettled(queries);
}

export async function seedStarterTemplate(
  options: SeedStarterTemplateOptions,
): Promise<SeedStarterTemplateResult> {
  const { apolloClient, workspaceId, projectId, templateId, onProgress } =
    options;
  const template = getStarterTemplate(templateId);

  onProgress?.('Creating folders...');
  const folderMap = await seedFolders(apolloClient, projectId, template);

  onProgress?.('Writing linked documents...');
  const docMap = await seedDocumentsAndLinks(
    apolloClient,
    projectId,
    template,
    folderMap,
  );

  onProgress?.('Drawing Thoughts Board...');
  const { boardId, elementCount } = await seedThoughtsBoard(
    apolloClient,
    projectId,
    templateId,
  );

  onProgress?.('Populating Kanban board...');
  const ticketCount = await seedKanbanTickets(
    apolloClient,
    projectId,
    template,
    docMap,
  );

  await refetchProjectCaches(apolloClient, workspaceId, projectId, boardId);

  return {
    initialDocumentId: docMap.get(template.initialDocumentKey)?.id ?? null,
    folderCount: folderMap.size,
    documentCount: docMap.size,
    boardElementCount: elementCount,
    ticketCount,
  };
}
