'use client';

/**
 * @file DynamicEditor.tsx
 * @description Dynamic import wrapper for the BlockNote editor.
 * BlockNote is client-only and must not be server-side rendered.
 */

import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/ui/skeleton';

export function EditorSkeleton() {
  return (
    <div
      className="w-full space-y-4 py-2"
      role="status"
      aria-label="Loading document editor"
    >
      <div className="space-y-3">
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-[92%]" />
        <Skeleton className="h-5 w-[85%]" />
        <Skeleton className="h-5 w-[96%]" />
        <Skeleton className="h-5 w-[75%]" />
      </div>
      <div className="pt-4 space-y-3">
        <Skeleton className="h-5 w-[88%]" />
        <Skeleton className="h-5 w-[65%]" />
        <Skeleton className="h-5 w-[90%]" />
      </div>
    </div>
  );
}

const Editor = dynamic(() => import('./Editor'), {
  ssr: false,
  loading: () => <EditorSkeleton />,
});

export default Editor;
