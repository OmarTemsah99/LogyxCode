'use client';

import dynamic from 'next/dynamic';
import React from 'react';

const CanvasPlaygroundSurface = dynamic(
  () => import('./CanvasPlaygroundSurface'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-svh w-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Loading canvas engine...
      </div>
    ),
  },
);

export function DynamicCanvasPlayground(): React.ReactElement {
  return <CanvasPlaygroundSurface />;
}
