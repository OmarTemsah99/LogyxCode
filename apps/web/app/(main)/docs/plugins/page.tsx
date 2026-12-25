import type { Metadata } from 'next';
import { DesktopDocsGuard } from '../DesktopDocsGuard';
import { PluginDocsContent } from './PluginDocsContent';

export const metadata: Metadata = {
  title: 'Plugins & Marketplace | LogyxCode',
  description:
    'Build, sideload, and submit LogyxCode plugins with manifest.json, uiContributions, PluginUiView, 30 capability guards, and the 3-tier verification policy.',
  alternates: {
    canonical: '/docs/plugins',
  },
  openGraph: {
    title: 'LogyxCode Plugins & Marketplace Guide',
    description:
      'Build, sideload, and submit LogyxCode plugins with manifest.json, uiContributions, PluginUiView, 30 capability guards, and the 3-tier verification policy.',
    url: 'https://logyxcode.dev/docs/plugins',
    siteName: 'LogyxCode',
    images: [
      {
        url: '/app_hero_image.png',
        width: 1200,
        height: 630,
        alt: 'LogyxCode Plugins & Marketplace Guide',
      },
    ],
    type: 'article',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'LogyxCode Plugins & Marketplace Guide',
    description:
      'Build, sideload, and submit LogyxCode plugins with manifest.json, uiContributions, PluginUiView, 30 capability guards, and the 3-tier verification policy.',
    images: ['/app_hero_image.png'],
  },
};

export default function PluginDocsPage() {
  return (
    <>
      <DesktopDocsGuard />
      <PluginDocsContent />
    </>
  );
}
