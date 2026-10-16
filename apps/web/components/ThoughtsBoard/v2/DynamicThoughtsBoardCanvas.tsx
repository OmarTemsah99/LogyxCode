'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import { ThoughtsSkeleton } from '../ThoughtsSkeleton';
import type { ThoughtsBoardCanvasProps } from './ThoughtsBoardCanvas';

const LazyThoughtsBoardCanvas = dynamic(
  () =>
    import('./ThoughtsBoardCanvas').then((mod) => mod.ThoughtsBoardCanvas),
  {
    ssr: false,
    loading: () => <ThoughtsSkeleton />,
  },
);

export function DynamicThoughtsBoardCanvas(
  props: ThoughtsBoardCanvasProps,
): React.ReactElement {
  return <LazyThoughtsBoardCanvas {...props} />;
}
