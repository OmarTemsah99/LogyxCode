import { notFound } from 'next/navigation';
import { ApolloClient, InMemoryCache, HttpLink } from '@apollo/client';
import { PublicDocumentDocument } from '@/src/gql/graphql';
import type { Metadata } from 'next';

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

  if (!doc) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-3xl mx-auto px-6 py-16">
        <header className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight mb-2">{doc.name}</h1>
          <p className="text-sm text-muted-foreground">
            Read-only · Shared document
          </p>
        </header>

        <div className="prose prose-neutral dark:prose-invert max-w-none">
          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed bg-transparent border-none p-0 shadow-none">
            {doc.rawContent ?? ''}
          </pre>
        </div>
      </div>
    </div>
  );
}
