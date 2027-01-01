'use client';

import dynamic from 'next/dynamic';
import React from 'react';

const LaunchTourStudio = dynamic(
  () =>
    import('@/components/video-studio/LaunchTourStudio').then(
      (mod) => mod.LaunchTourStudio,
    ),
  { ssr: false },
);

export function LaunchTourStudioLoader(): React.ReactElement {
  return <LaunchTourStudio />;
}
