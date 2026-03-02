import { notFound } from 'next/navigation';
import { ApolloClient, InMemoryCache, HttpLink } from '@apollo/client';
import { PublicDocumentDocument } from '@/src/gql/graphql';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ReadonlyEditorWrapper } from '@/components/mdEditor/readOnlyEditorWrapper';

const GRAPHQL_URL =
  process.env.NEXT_PUBLIC_GRAPHQL_URL ?? 'http://localhost:5000/graphql';

async function fetchPublicDocument(shareToken: string) {
  const client = new ApolloClient({
    link: new HttpLink({
      uri: GRAPHQL_URL,
      fetchOptions: { cache: 'no-store' },
    }),
    cache: new InMemoryCache(),
  });

  const { data } = await client.query({
    query: PublicDocumentDocument,
    variables: { shareToken },
    fetchPolicy: 'no-cache',
  });

  return data?.publicDocument ?? null;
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
  const doc = await fetchPublicDocument(token);
  if (!doc) return { title: 'Document not found' };
  return {
    title: `${doc.name} — LogyxCode`,
    description: 'Shared document from LogyxCode',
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
  const doc = await fetchPublicDocument(token);
  if (!doc) notFound();

  // Parse content — it may come back as a JSON string or already as an array
  const blocks = Array.isArray(doc.content)
    ? doc.content
    : JSON.parse(doc.content ?? '[]');

  return (
    <div className="min-h-screen bg-white dark:bg-gray-950">
      {/* Top bar */}
      <div className="border-b border-gray-100 dark:border-gray-800 bg-white/80 dark:bg-gray-950/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-xs font-medium text-gray-400 dark:text-gray-500 uppercase tracking-widest">
            LogyxCode
          </span>
          <span className="text-xs text-gray-400 dark:text-gray-500 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-full px-3 py-1">
            Read-only · Shared
          </span>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-14">
        <header className="mb-10 pb-8 border-b border-gray-100 dark:border-gray-800">
          <h1 className="text-4xl font-bold tracking-tight text-gray-900 dark:text-gray-50 mb-2">
            {doc.name}
          </h1>
          <p className="text-sm text-gray-400 dark:text-gray-500">
            Read-only · Shared document
          </p>
        </header>

        {/* Your actual editor, frozen. Renders everything identically —
            code blocks, task lists, tables, mentions, all custom blocks */}
        <ReadonlyEditorWrapper content={blocks} />
      </div>

      <footer className="border-t border-gray-100 dark:border-gray-800 mt-20">
        <div className="max-w-5xl mx-auto px-6 py-6 flex items-center justify-between">
          <span className="text-xs text-gray-400 dark:text-gray-600">
            Shared with LogyxCode
          </span>
          <Link
            href="/"
            className="text-xs text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
          >
            Open in LogyxCode →
          </Link>
        </div>
      </footer>
    </div>
  );
}
