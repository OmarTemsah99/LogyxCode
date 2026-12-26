import type { Metadata } from 'next';
import React from 'react';
import { DownloadClient } from './DownloadClient';

export const metadata: Metadata = {
  title: 'Download Desktop App',
  description:
    'Download the open-source LogyxCode Desktop app for macOS (Apple Silicon & Intel), Windows, and Linux. Local-first SQLite workspace with optional cloud sync, auto-updates, and built-in MCP.',
  alternates: {
    canonical: '/download',
  },
  openGraph: {
    title: 'Download LogyxCode Desktop',
    description:
      'Local-first engineering workspace for macOS (Apple Silicon & Intel), Windows, and Linux. Free and open source under the MIT License.',
    url: 'https://logyxcode.dev/download',
    siteName: 'LogyxCode',
    images: [
      {
        url: '/app_hero_image.png',
        width: 1200,
        height: 630,
        alt: 'LogyxCode Desktop App',
      },
    ],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Download LogyxCode Desktop',
    description:
      'Download LogyxCode Desktop for macOS (Apple Silicon & Intel), Windows, and Linux.',
    images: ['/app_hero_image.png'],
  },
};

export default function DownloadPage() {
  return <DownloadClient />;
}
