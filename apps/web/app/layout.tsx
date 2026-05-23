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
  title: 'LogyxCode — Developer-First Knowledge System',
  description:
    'A local-first, encrypted knowledge system combining graph-based thinking, Kanban workflows, and AI assistance. Built by developers, for people who think in systems.',
  openGraph: {
    title: 'LogyxCode — Developer-First Knowledge System',
    description:
      'Local-first. End-to-end encrypted. AI-powered. Your knowledge, your device, your rules.',
    type: 'website',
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
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${spaceGrotesk.variable} ${firaCode.variable}`}>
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
