import type { Metadata } from 'next';
import Link from 'next/link';
import React from 'react';
import {
  FlaskConical,
  Home,
  KanbanSquare,
  LayoutDashboard,
  Palette,
  User,
} from 'lucide-react';
import LogyxCodeLogo from '@/components/logyxCodeLogo';
import { ModeToggle } from '@/components/ui/ModeToggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

export const metadata: Metadata = {
  title: 'Feature Lab & Mascot Playground',
  description:
    'Interactive sandbox for testing Logy neural mascot animations, auth reactions, empty states, and custom mascot profile pictures.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function PlaygroundLayout({
  children,
}: {
  readonly children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className="min-h-dvh w-full flex flex-col bg-background text-foreground relative selection:bg-primary/20 overflow-x-hidden">
      {/* Subtle Blueprint Dot Grid */}
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.035] dark:opacity-[0.06]"
        style={{
          backgroundImage:
            'radial-gradient(circle, currentColor 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      {/* Custom Feature Lab Header */}
      <header className="sticky top-0 z-50 border-b border-border/60 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Link
              href="/"
              className="flex items-center gap-2 font-bold tracking-tight hover:opacity-80 transition-opacity shrink-0"
            >
              <LogyxCodeLogo size={24} className="text-primary" />
              <span className="text-sm sm:text-base">LogyxCode</span>
            </Link>
            <span className="text-muted-foreground/40">/</span>
            <Badge
              variant="secondary"
              className="gap-1.5 border border-primary/25 bg-primary/10 font-mono text-[11px] sm:text-xs text-primary truncate"
            >
              <FlaskConical className="h-3.5 w-3.5 shrink-0" />
              <span>/playground</span>
            </Badge>
          </div>

          <nav className="flex items-center gap-1 sm:gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  asChild
                  className="h-8 px-2 sm:px-3 text-xs"
                >
                  <Link href="/" aria-label="Home">
                    <Home className="h-3.5 w-3.5 sm:mr-1.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Home</span>
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                Home
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  asChild
                  className="h-8 px-2 sm:px-3 text-xs"
                >
                  <Link href="/workspace" aria-label="Workspace">
                    <LayoutDashboard
                      className="h-3.5 w-3.5 sm:mr-1.5"
                      aria-hidden="true"
                    />
                    <span className="hidden sm:inline">Workspace</span>
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                Workspace
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  asChild
                  className="h-8 px-2 sm:px-3 text-xs"
                >
                  <Link href="/profile" aria-label="Profile">
                    <User className="h-3.5 w-3.5 sm:mr-1.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Profile</span>
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                Profile
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  asChild
                  className="h-8 px-2 sm:px-3 text-xs"
                >
                  <Link href="/canvas-playground" aria-label="Canvas Lab">
                    <Palette
                      className="h-3.5 w-3.5 sm:mr-1.5"
                      aria-hidden="true"
                    />
                    <span className="hidden md:inline">Canvas Lab</span>
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                Canvas Lab
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  asChild
                  className="h-8 px-2 sm:px-3 text-xs"
                >
                  <Link href="/playground/tickets" aria-label="Ticket Lab">
                    <KanbanSquare
                      className="h-3.5 w-3.5 sm:mr-1.5"
                      aria-hidden="true"
                    />
                    <span className="hidden md:inline">Ticket Lab</span>
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                Ticket UI Lab
              </TooltipContent>
            </Tooltip>
            <ModeToggle />
          </nav>
        </div>
      </header>

      <main className="relative z-10 flex-1 mx-auto w-full max-w-7xl px-3 py-6 sm:px-6 sm:py-8">
        {children}
      </main>
    </div>
  );
}
