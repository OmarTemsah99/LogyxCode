import type { Metadata } from 'next';
import { Space_Grotesk, Fira_Code } from 'next/font/google';
import './globals.css';
import { ApolloWrapper } from '../lib/apollo-wrapper';
import { ThemeProvider } from '@/components/theme-provider';
import { TooltipProvider } from '@/components/ui/tooltip';
import { WorkspaceProvider } from '@/components/workspace-context';

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-space-grotesk',
  display: 'swap',
});

const firaCode = Fira_Code({
  subsets: ['latin'],
  variable: '--font-fira-code',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL('https://logyxcode.dev'),
  title: 'LogyxCode — Connected Engineering & AI-Agent Workspace',
  description:
    'Unite BlockNote RFCs, Thoughts Board spatial architecture canvases, bidirectional knowledge graphs, Kanban sprint boards, and a 34-tool MCP server in one dependency graph.',
  keywords: [
    'knowledge graph',
    'developer tools',
    'kanban board',
    'thoughts board',
    'model context protocol',
    'mcp server',
    'system architecture canvas',
    'engineering rfc',
    'ai coding agent workspace',
  ],

  openGraph: {
    title: 'LogyxCode — Connected Engineering & AI-Agent Workspace',
    description:
      'Unite BlockNote RFCs, Thoughts Board spatial architecture canvases, bidirectional knowledge graphs, Kanban sprint boards, and a 34-tool MCP server.',
    url: 'https://logyxcode.dev',
    siteName: 'LogyxCode',
    images: [
      {
        url: '/app_hero_image.png',
        width: 1200,
        height: 630,
        alt: 'LogyxCode workspace dashboard illustration',
      },
    ],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'LogyxCode — Connected Engineering & AI-Agent Workspace',
    description:
      'Unite BlockNote RFCs, Thoughts Board spatial architecture canvases, bidirectional knowledge graphs, Kanban sprint boards, and a 34-tool MCP server.',
    images: ['/app_hero_image.png'],
  },
  icons: {
    icon: '/icon.svg',
    shortcut: '/icon.svg',
    apple: '/icon.svg',
  },
};

import { Toaster } from '@/components/ui/sonner';
import { NotificationListener } from '@/components/NotificationListener';
import { SettingsProvider } from '@/components/providers/settings-provider';
import { Suspense } from 'react';

import { VerifiedToast } from '@/components/auth/verified-toast';

import { CookieConsent } from '@/components/cookie-consent';

import { ShortcutsDialog } from '@/components/shortcuts-dialog';
import { Analytics } from '@vercel/analytics/next';

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'LogyxCode',
    url: 'https://logyxcode.dev',
    description:
      'Connected engineering and AI-agent workspace uniting BlockNote RFCs, Thoughts Board spatial system canvases, bidirectional knowledge graphs, Kanban delivery boards, and a 34-tool Model Context Protocol (MCP) server.',
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Web, macOS, Linux, Windows',
    browserRequirements: 'Requires JavaScript. Requires HTML5.',
    offers: [
      {
        '@type': 'Offer',
        name: 'Starter',
        price: '0',
        priceCurrency: 'USD',
      },
      {
        '@type': 'Offer',
        name: 'Pro',
        price: '12',
        priceCurrency: 'USD',
      },
      {
        '@type': 'Offer',
        name: 'Team',
        price: '18',
        priceCurrency: 'USD',
      },
    ],
  };

  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${spaceGrotesk.variable} ${firaCode.variable}`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd)
              .replace(/</g, '\\u003c')
              .replace(/>/g, '\\u003e'),
          }}
        />
        <ApolloWrapper>
          <SettingsProvider>
            <WorkspaceProvider>
              <ThemeProvider
                attribute="class"
                defaultTheme="system"
                enableSystem
                disableTransitionOnChange
              >
                <TooltipProvider delayDuration={300}>
                  <NotificationListener />
                  {children}
                  <Suspense fallback={null}>
                    <VerifiedToast />
                  </Suspense>
                  <Toaster />
                  <CookieConsent />
                  <ShortcutsDialog />
                  <Analytics />
                </TooltipProvider>
              </ThemeProvider>
            </WorkspaceProvider>
          </SettingsProvider>
        </ApolloWrapper>
      </body>
    </html>
  );
}
