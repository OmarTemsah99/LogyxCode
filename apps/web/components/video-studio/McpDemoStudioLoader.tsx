'use client';

import dynamic from 'next/dynamic';
import React from 'react';

const McpDemoStudio = dynamic(
  () =>
    import('@/components/video-studio/McpDemoStudio').then(
      (mod) => mod.McpDemoStudio,
    ),
  { ssr: false },
);

export function McpDemoStudioLoader(): React.ReactElement {
  return <McpDemoStudio />;
}
