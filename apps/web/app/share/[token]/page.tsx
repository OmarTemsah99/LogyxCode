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
import { DynamicThoughtsBoardCanvas } from '@/components/ThoughtsBoard/v2/DynamicThoughtsBoardCanvas';
import { getGraphqlUrl } from '@/lib/env';

const GRAPHQL_URL = getGraphqlUrl();

type PublicContent =
  | {
      type: 'document';
      data: NonNullable<PublicDocumentQuery['publicDocument']>;
    }
  | { type: 'board'; data: NonNullable<ThoughtsBoardQuery['thoughtsBoard']> };

const isDesktopExport = process.env.NEXT_DESKTOP_EXPORT === '1';

function parseSharedDocumentContent(raw: unknown): unknown[] {
  if (Array.isArray(raw)) {
    return raw;
  }
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function generateStaticParams(): { token: string }[] {
  return isDesktopExport ? [{ token: '_desktop' }] : [];
}

async function fetchPublicContent(
  shareToken: string,
): Promise<PublicContent | null> {
  if (isDesktopExport && shareToken === '_desktop') {
    return null;
  }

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
  if (isDesktopExport && token === '_desktop') {
    return { title: 'LogyxCode' };
  }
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
  if (isDesktopExport && token === '_desktop') {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6 text-sm text-muted-foreground">
        Shared links open in LogyxCode Cloud.
      </div>
    );
  }
  const content = await fetchPublicContent(token);
  if (!content) notFound();

  const isBoard = content.type === 'board';

  return (
    <div
      className={`bg-background flex flex-col ${isBoard ? 'h-dvh' : 'min-h-dvh'}`}
    >
      {/* Top bar */}
      <div className="border-b border-border bg-background/85 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="text-xs font-medium text-muted-foreground hover:text-primary transition-colors uppercase tracking-widest flex items-center gap-2"
          >
            <span className="w-2 h-2 bg-primary rounded-full" />
            LogyxCode — Connected Engineering & AI-Agent Workspace
          </Link>
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground bg-muted border border-border rounded-md px-3 py-1 font-bold uppercase tracking-tighter">
              Read-only · Shared {isBoard ? 'Thoughts Board' : 'RFC Document'}
            </span>
            <Link
              href="/canvas-playground"
              className="hidden sm:inline-flex text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              Try Live Canvas
            </Link>
            <Link
              href="/signup?callbackURL=/workspace"
              className="inline-flex items-center gap-1 rounded-md bg-primary px-3.5 py-1 text-xs font-semibold text-primary-foreground shadow-sm hover:opacity-90 transition-opacity"
            >
              Create Free Workspace →
            </Link>
          </div>
        </div>
      </div>

      <div
        className={`flex-1 ${isBoard ? 'overflow-hidden' : 'max-w-5xl mx-auto w-full px-6 py-14'}`}
      >
        {!isBoard ? (
          <>
            <header className="mb-10 pb-8 border-b border-border">
              <h1 className="text-4xl font-bold tracking-tight text-foreground mb-2">
                {content.data.name}
              </h1>
              <p className="text-sm text-muted-foreground uppercase tracking-widest font-bold">
                Read-only · Shared document
              </p>
            </header>
            <ReadonlyEditorWrapper
              content={
                content.type === 'document'
                  ? parseSharedDocumentContent(content.data.content)
                  : []
              }
            />
          </>
        ) : (
          <div className="w-full h-full relative">
            <DynamicThoughtsBoardCanvas
              shareToken={token}
              initialData={
                content.type === 'board' ? content.data : undefined
              }
            />
          </div>
        )}
      </div>

      <footer className="border-t border-border bg-background/50 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <span className="text-xs text-muted-foreground font-medium">
            Built with LogyxCode — Where RFC specs, Thoughts Board diagrams &
            Kanban tickets share one graph.
          </span>
          <div className="flex items-center gap-4">
            <Link
              href="/canvas-playground"
              className="text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
            >
              Try Live Canvas (No Login)
            </Link>
            <Link
              href="/signup?callbackURL=/workspace"
              className="text-xs font-bold uppercase tracking-widest text-primary hover:text-primary/80 transition-colors flex items-center gap-1.5"
            >
              Start Free Workspace
              <span className="text-base">→</span>
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
