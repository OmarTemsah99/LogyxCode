'use client';

/**
 * Dynamic wrapper around ReadonlyEditor.
 * BlockNote accesses `window` on import, so it must be excluded from SSR.
 * Import THIS component in page.tsx, not ReadonlyEditor directly.
 */

import dynamic from 'next/dynamic';
import type { PartialBlock } from '@blocknote/core';

const ReadonlyEditorClient = dynamic(
  () =>
    import('./readOnlyEditor').then((mod) => ({
      default: mod.ReadonlyEditor,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-4 animate-pulse py-4">
        <div className="h-8 bg-muted rounded w-1/2" />
        <div className="h-4 bg-muted rounded w-full" />
        <div className="h-4 bg-muted rounded w-5/6" />
        <div className="h-4 bg-muted rounded w-3/4" />
        <div className="h-4 bg-muted rounded w-full" />
        <div className="h-4 bg-muted rounded w-2/3" />
      </div>
    ),
  },
);

interface ReadonlyEditorProps {
  content: PartialBlock[] | unknown;
  rawContent?: string | null;
}

export function ReadonlyEditorWrapper({
  content,
  rawContent,
}: ReadonlyEditorProps) {
  return <ReadonlyEditorClient content={content} rawContent={rawContent} />;
}
