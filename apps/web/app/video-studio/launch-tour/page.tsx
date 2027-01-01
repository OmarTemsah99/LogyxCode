import type { Metadata } from 'next';
import React from 'react';
import { LaunchTourStudioLoader } from '@/components/video-studio/LaunchTourStudioLoader';

export const metadata: Metadata = {
  title: 'Video Studio — Launch Tour',
  robots: {
    index: false,
    follow: false,
  },
};

export default function LaunchTourVideoStudioPage(): React.ReactElement {
  return <LaunchTourStudioLoader />;
}
