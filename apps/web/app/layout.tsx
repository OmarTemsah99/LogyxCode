import type { Metadata } from 'next';
import {
  Fira_Code,
  Inter,
  JetBrains_Mono,
  Plus_Jakarta_Sans,
  Space_Grotesk,
} from 'next/font/google';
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

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const firaCode = Fira_Code({
  subsets: ['latin'],
  variable: '--font-fira-code',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

const siteUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://logyxcode.dev';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'LogyxCode — Connected Engineering & AI-Agent Workspace',
    template: '%s | LogyxCode',
  },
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
  alternates: {
    canonical: '/',
    types: {
      'text/plain': [{ url: '/llms.txt', title: 'LLMs.txt' }],
    },
  },

  openGraph: {
    title: 'LogyxCode — Connected Engineering & AI-Agent Workspace',
    description:
      'Unite BlockNote RFCs, Thoughts Board spatial architecture canvases, bidirectional knowledge graphs, Kanban sprint boards, and a 34-tool MCP server.',
    url: siteUrl,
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
import { SettingsModal } from '@/components/settings/SettingsModal';
import { Analytics } from '@vercel/analytics/next';

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        name: 'LogyxCode',
        url: siteUrl,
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
      },
      {
        '@type': 'WebSite',
        name: 'LogyxCode',
        url: siteUrl,
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${siteUrl}/docs?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'Organization',
        name: 'LogyxCode',
        url: siteUrl,
        logo: `${siteUrl}/icon.svg`,
        contactPoint: [
          {
            '@type': 'ContactPoint',
            email: 'logyxcode@gmail.com',
            contactType: 'customer support',
          },
        ],
        sameAs: ['https://github.com/OmarTemsah99/LogyxCode'],
      },
    ],
  };

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${spaceGrotesk.variable} ${inter.variable} ${plusJakarta.variable} ${firaCode.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <link
          rel="alternate"
          type="text/plain"
          href="/llms.txt"
          title="LLMs.txt"
        />
      </head>
      <body>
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
                <TooltipProvider delayDuration={300} skipDelayDuration={250}>
                  <NotificationListener />
                  {children}
                  <Suspense fallback={null}>
                    <VerifiedToast />
                  </Suspense>
                  <Toaster />
                  <CookieConsent />
                  <ShortcutsDialog />
                  <SettingsModal />
                  {process.env.NEXT_PUBLIC_DESKTOP_MODE !== '1' && <Analytics />}
                </TooltipProvider>
              </ThemeProvider>
            </WorkspaceProvider>
          </SettingsProvider>
        </ApolloWrapper>
      </body>
    </html>
  );
}
