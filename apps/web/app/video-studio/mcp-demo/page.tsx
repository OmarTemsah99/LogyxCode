import type { Metadata } from 'next';
import React from 'react';
import { McpDemoStudioLoader } from '@/components/video-studio/McpDemoStudioLoader';

export const metadata: Metadata = {
  title: 'Video Studio — MCP Demo',
  robots: {
    index: false,
    follow: false,
  },
};

export default function McpDemoVideoStudioPage(): React.ReactElement {
  return <McpDemoStudioLoader />;
}
