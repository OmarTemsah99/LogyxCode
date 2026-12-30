import type { Metadata } from 'next';
import React from 'react';
import { APP_VERSION } from '@/lib/app-version';
import { loadChangelogReleases } from '@/lib/changelog-loader';
import { ChangelogClient } from './ChangelogClient';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: 'Changelog',
  description:
    'Release history for LogyxCode Web, Desktop (macOS, Windows, Linux), API, Canvas engine, Plugins, and the 51-tool MCP server.',
  alternates: {
    canonical: '/changelog',
  },
  openGraph: {
    title: 'LogyxCode Changelog',
    description:
      'Track every feature, performance improvement, and fix shipped across LogyxCode Web and Desktop.',
    url: 'https://logyxcode.dev/changelog',
    siteName: 'LogyxCode',
    images: [
      {
        url: '/app_hero_image.png',
        width: 1200,
        height: 630,
        alt: 'LogyxCode Changelog',
      },
    ],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'LogyxCode Changelog',
    description:
      'Track every feature, performance improvement, and fix shipped across LogyxCode Web and Desktop.',
    images: ['/app_hero_image.png'],
  },
};

export default function ChangelogPage(): React.ReactElement {
  const releases = loadChangelogReleases();
  return <ChangelogClient releases={releases} currentVersion={APP_VERSION} />;
}
