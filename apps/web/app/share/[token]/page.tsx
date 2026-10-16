import { notFound } from 'next/navigation';
import { ApolloClient, InMemoryCache, HttpLink } from '@apollo/client';
import {
  PublicDocumentDocument,
  ThoughtsBoardDocument,
  PublicDocumentQuery,
  ThoughtsBoardQuery,
} from '@/src/gql/graphql';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ReadonlyEditorWrapper } from '@/components/mdEditor/readOnlyEditorWrapper';
import { ThoughtsBoard } from '@/components/ThoughtsBoard/ThoughtsBoard';
import { DynamicThoughtsBoardCanvas } from '@/components/ThoughtsBoard/v2/DynamicThoughtsBoardCanvas';
import { getGraphqlUrl } from '@/lib/env';

const GRAPHQL_URL = getGraphqlUrl();

type PublicContent =
  | {
      type: 'document';
      data: NonNullable<PublicDocumentQuery['publicDocument']>;
    }
  | { type: 'board'; data: NonNullable<ThoughtsBoardQuery['thoughtsBoard']> };

async function fetchPublicContent(
  shareToken: string,
): Promise<PublicContent | null> {
  const client = new ApolloClient({
    link: new HttpLink({
      uri: GRAPHQL_URL,
      fetchOptions: { cache: 'no-store' },
    }),
    cache: new InMemoryCache(),
  });

  // Try document first
  const { data: docData } = await client.query<PublicDocumentQuery>({
    query: PublicDocumentDocument,
    variables: { shareToken },
    fetchPolicy: 'no-cache',
    errorPolicy: 'ignore',
  });

  if (docData?.publicDocument) {
    return { type: 'document', data: docData.publicDocument };
  }

  // Try thoughts board
  const { data: boardData } = await client.query<ThoughtsBoardQuery>({
    query: ThoughtsBoardDocument,
    variables: { shareToken },
    fetchPolicy: 'no-cache',
    errorPolicy: 'ignore',
  });

  if (boardData?.thoughtsBoard) {
    return { type: 'board', data: boardData.thoughtsBoard };
  }

  return null;
}

// ---------------------------------------------------------------------------
// Metadata
// ---------------------------------------------------------------------------

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  const content = await fetchPublicContent(token);
  if (!content) return { title: 'Content not found' };

  let name = '';
  if (content.type === 'document') {
    name = content.data.name;
  } else {
    const board = content.data;
    name = board.type === 'PERSONAL' ? 'Personal Thoughts' : 'Team Thoughts';
  }

  return {
    title: `${name} — LogyxCode`,
    description: `Shared ${content.type} from LogyxCode`,
  };
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default async function SharePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const content = await fetchPublicContent(token);
  if (!content) notFound();

  const isBoard = content.type === 'board';

  return (
    <div
      className={`bg-white dark:bg-gray-950 flex flex-col ${isBoard ? 'h-screen' : 'min-h-screen'}`}
    >
      {/* Top bar */}
      <div className="border-b border-gray-100 dark:border-gray-800 bg-white/80 dark:bg-gray-950/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-xs font-medium text-gray-400 dark:text-gray-500 uppercase tracking-widest flex items-center gap-2">
            <span className="w-2 h-2 bg-primary rounded-full" />
            LogyxCode
          </span>
          <span className="text-xs text-gray-400 dark:text-gray-500 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-full px-3 py-1 font-bold uppercase tracking-tighter">
            Read-only · Shared {isBoard ? 'Board' : 'Document'}
          </span>
        </div>
      </div>

      <div
        className={`flex-1 ${isBoard ? 'overflow-hidden' : 'max-w-5xl mx-auto w-full px-6 py-14'}`}
      >
        {!isBoard ? (
          <>
            <header className="mb-10 pb-8 border-b border-gray-100 dark:border-gray-800">
              <h1 className="text-4xl font-bold tracking-tight text-gray-900 dark:text-gray-50 mb-2">
                {content.data.name}
              </h1>
              <p className="text-sm text-gray-400 dark:text-gray-500 uppercase tracking-widest font-bold">
                Read-only · Shared document
              </p>
            </header>
            <ReadonlyEditorWrapper
              content={
                content.type === 'document'
                  ? Array.isArray(content.data.content)
                    ? content.data.content
                    : JSON.parse(content.data.content ?? '[]')
                  : []
              }
            />
          </>
        ) : (
          <div className="w-full h-full relative">
            {process.env.NEXT_PUBLIC_THOUGHTS_BOARD_V2 === 'false' ? (
              <ThoughtsBoard
                shareToken={token}
                initialData={
                  content.type === 'board' ? content.data : undefined
                }
              />
            ) : (
              <DynamicThoughtsBoardCanvas
                shareToken={token}
                initialData={
                  content.type === 'board' ? content.data : undefined
                }
              />
            )}
          </div>
        )}
      </div>

      <footer className="border-t border-gray-100 dark:border-gray-800 bg-background/50 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <span className="text-xs text-gray-400 dark:text-gray-600 font-medium">
            Shared via LogyxCode
          </span>
          <Link
            href="/"
            className="text-xs font-bold uppercase tracking-widest text-primary hover:text-primary/80 transition-colors flex items-center gap-2"
          >
            Create your own board
            <span className="text-lg">→</span>
          </Link>
        </div>
      </footer>
    </div>
  );
}
