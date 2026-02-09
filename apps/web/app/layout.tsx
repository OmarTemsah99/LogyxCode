import type { Metadata } from 'next';
import { Space_Grotesk, Fira_Code } from 'next/font/google';
import './globals.css';
import { ApolloWrapper } from '../lib/apollo-wrapper';
import { ThemeProvider } from '@/components/theme-provider';
import Squares from '@/components/Squares';
import NavBar from '@/components/NavBar';
import Footer from '@/components/home/Footer';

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
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${spaceGrotesk.variable} ${firaCode.variable}`}>
        <ApolloWrapper>
          <ThemeProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
          >
            <Squares speed={0.2} direction="diagonal" />
            <NavBar />
            {children}
            <Footer />
          </ThemeProvider>
        </ApolloWrapper>
      </body>
    </html>
  );
}
