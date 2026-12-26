'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Menu,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { Kbd } from '@/components/ui/kbd';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import {
  DOCS_NAV_GROUPS,
  getDocsPageMeta,
  isDocsNavItemActive,
} from './docs-nav';
import { DocsSearchDialog } from './DocsSearchDialog';

interface TocHeading {
  readonly id: string;
  readonly text: string;
  readonly level: 2 | 3;
}

interface DocsSidebarHeaderProps {
  onOpenSearch: () => void;
}

function DocsSidebarHeader({ onOpenSearch }: DocsSidebarHeaderProps) {
  return (
    <div className="shrink-0 space-y-3 border-b border-border/60 px-4 py-4">
      <Link
        href="/docs"
        className="flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
          <BookOpen className="size-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold leading-tight text-foreground">
            LogyxCode Docs
          </div>
          <div className="truncate text-xs text-muted-foreground">
            Web &amp; Desktop
          </div>
        </div>
        <Badge
          variant="secondary"
          className="ml-auto shrink-0 font-mono text-[10px]"
        >
          v1.0
        </Badge>
      </Link>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onOpenSearch}
        className="w-full justify-between px-2.5 font-normal text-muted-foreground hover:text-foreground"
        aria-label="Search docs"
      >
        <span className="flex items-center gap-2 truncate">
          <Search className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">Search docs…</span>
        </span>
        <Kbd className="shrink-0 text-[10px]">⌘K</Kbd>
      </Button>
    </div>
  );
}

interface DocsSidebarNavProps {
  pathname: string;
  onNavigate?: () => void;
}

function DocsSidebarNav({ pathname, onNavigate }: DocsSidebarNavProps) {
  return (
    <ScrollArea className="min-h-0 flex-1">
      <nav aria-label="Documentation navigation" className="space-y-4 px-3 py-4">
        {DOCS_NAV_GROUPS.map((group) => (
          <Collapsible
            key={group.id}
            defaultOpen
            className="group/collapsible space-y-1"
          >
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs font-semibold tracking-tight text-foreground transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span>{group.title}</span>
                <ChevronRight
                  className="size-3.5 text-muted-foreground transition-transform duration-150 group-data-[state=open]/collapsible:rotate-90"
                  aria-hidden="true"
                />
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-1 space-y-0.5 border-l border-border/60 ml-3 pl-3">
              {group.items.map((item) => {
                const active = isDocsNavItemActive(item.href, pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      '-ml-[13px] block rounded-r-md border-l-2 py-1.5 pl-3 pr-2 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                      active
                        ? 'border-primary bg-primary/8 font-medium text-primary'
                        : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground',
                    )}
                  >
                    {item.title}
                  </Link>
                );
              })}
            </CollapsibleContent>
          </Collapsible>
        ))}
      </nav>
    </ScrollArea>
  );
}

function readHeadings(container: HTMLElement | null): TocHeading[] {
  if (!container) return [];
  const elements = Array.from(
    container.querySelectorAll<HTMLHeadingElement>('h2[id], h3[id]'),
  );
  return elements
    .map((el) => ({
      id: el.id,
      text: (el.textContent ?? '').trim(),
      level: (el.tagName === 'H3' ? 3 : 2) as 2 | 3,
    }))
    .filter((heading) => heading.id.length > 0 && heading.text.length > 0);
}

interface DocsTocProps {
  headings: readonly TocHeading[];
  hasScannedHeadings: boolean;
  activeId: string | null;
  onSelect: (id: string) => void;
}

function DocsToc({
  headings,
  hasScannedHeadings,
  activeId,
  onSelect,
}: DocsTocProps) {
  return (
    <aside
      aria-label="On this page"
      className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-56 shrink-0 flex-col py-10 pl-4 pr-6 xl:flex"
    >
      <p className="mb-3 text-xs font-semibold tracking-tight text-foreground">
        On this page
      </p>
      {headings.length > 0 ? (
        <nav
          aria-label="Table of contents"
          className="min-h-0 flex-1 overflow-y-auto"
        >
          <ul className="space-y-1 text-xs">
            {headings.map((heading) => {
              const isActive = activeId === heading.id;
              return (
                <li key={heading.id}>
                  <a
                    href={`#${heading.id}`}
                    onClick={(event) => {
                      event.preventDefault();
                      onSelect(heading.id);
                    }}
                    className={cn(
                      'block border-l py-1 leading-snug transition-colors',
                      heading.level === 3 ? 'pl-5' : 'pl-3',
                      isActive
                        ? 'border-l-2 border-primary font-medium text-foreground'
                        : 'border-border/60 text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {heading.text}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : hasScannedHeadings ? (
        <p className="text-xs text-muted-foreground">No subsections</p>
      ) : (
        <div className="min-h-12" aria-hidden="true" />
      )}

      <Separator className="my-5" />

      <div className="space-y-2 text-xs text-muted-foreground">
        <a
          href="mailto:logyxcode@gmail.com"
          className="flex items-center justify-between transition-colors hover:text-foreground"
        >
          <span>Give feedback</span>
          <ArrowUpRight className="size-3" aria-hidden="true" />
        </a>
        <Link
          href="/features"
          className="flex items-center justify-between transition-colors hover:text-foreground"
        >
          <span>Explore Features</span>
          <ArrowUpRight className="size-3" aria-hidden="true" />
        </Link>
        <a
          href="https://github.com/OmarTemsah99/LogyxCode"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between transition-colors hover:text-foreground"
        >
          <span>View on GitHub</span>
          <ArrowUpRight className="size-3" aria-hidden="true" />
        </a>
      </div>
    </aside>
  );
}

export function DocsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '/docs';
  const articleRef = useRef<HTMLElement>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [copiedPage, setCopiedPage] = useState(false);
  const [headings, setHeadings] = useState<TocHeading[]>([]);
  const [hasScannedHeadings, setHasScannedHeadings] = useState(false);
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(null);

  const { currentPage, prevPage, nextPage } = getDocsPageMeta(pathname);

  useEffect(() => {
    const extracted = readHeadings(articleRef.current);
    setHeadings(extracted);
    setHasScannedHeadings(true);
    setActiveHeadingId(extracted[0]?.id ?? null);

    if (
      extracted.length === 0 ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting);
        if (visible?.target.id) {
          setActiveHeadingId(visible.target.id);
        }
      },
      { rootMargin: '-80px 0px -70% 0px', threshold: 0.1 },
    );

    for (const heading of extracted) {
      const node = document.getElementById(heading.id);
      if (node) observer.observe(node);
    }

    return () => observer.disconnect();
  }, [pathname]);

  const handleHeadingClick = useCallback((id: string) => {
    setActiveHeadingId(id);
    const target = document.getElementById(id);
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      window.history.replaceState(null, '', `#${id}`);
    }
  }, []);

  const handleCopyPage = useCallback(async () => {
    const node = articleRef.current;
    const text = (node?.innerText || node?.textContent || '').trim();
    if (!text) return;

    try {
      await navigator.clipboard.writeText(text);
      setCopiedPage(true);
      toast.success('Copied page to clipboard');
      setTimeout(() => setCopiedPage(false), 2000);
    } catch {
      toast.error('Unable to copy page');
    }
  }, []);

  const openSearchFromMobile = useCallback(() => {
    setMobileNavOpen(false);
    setSearchOpen(true);
  }, []);

  return (
    <div className="relative z-10 min-h-dvh bg-background pt-14">
      {/* Mobile Sub-header */}
      <div className="sticky top-14 z-20 flex items-center justify-between gap-2 border-b border-border/60 bg-background/95 px-4 py-2 backdrop-blur-sm lg:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open documentation menu"
              >
                <Menu className="size-4" aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              Menu
            </TooltipContent>
          </Tooltip>
          <span className="truncate text-sm font-medium text-foreground">
            {currentPage.title}
          </span>
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setSearchOpen(true)}
              aria-label="Search documentation"
            >
              <Search className="size-4" aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            Search docs
          </TooltipContent>
        </Tooltip>
      </div>

      {/* Mobile Navigation Sheet */}
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          className="flex w-72 flex-col gap-0 p-0"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>LogyxCode Docs</SheetTitle>
            <SheetDescription>Documentation navigation menu</SheetDescription>
          </SheetHeader>
          <DocsSidebarHeader onOpenSearch={openSearchFromMobile} />
          <DocsSidebarNav
            pathname={pathname}
            onNavigate={() => setMobileNavOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <div className="mx-auto flex w-full max-w-[1600px] items-start">
        {/* Left Sticky Sidebar */}
        <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-64 shrink-0 flex-col border-r border-border/60 bg-background lg:flex">
          <DocsSidebarHeader onOpenSearch={() => setSearchOpen(true)} />
          <DocsSidebarNav pathname={pathname} />
        </aside>

        {/* Center Reading Column */}
        <main className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-5xl px-6 py-10 sm:px-8 lg:px-12 xl:px-14">
            <div className="mb-8 flex items-center justify-between gap-4">
              <nav
                aria-label="Breadcrumb"
                className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground"
              >
                <Link
                  href="/docs"
                  className="shrink-0 transition-colors hover:text-foreground"
                >
                  Docs
                </Link>
                <ChevronRight
                  className="size-3.5 shrink-0 text-muted-foreground/70"
                  aria-hidden="true"
                />
                <span className="truncate font-medium text-foreground">
                  {currentPage.title}
                </span>
              </nav>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => void handleCopyPage()}
                    aria-label={copiedPage ? 'Page copied' : 'Copy page'}
                  >
                    {copiedPage ? (
                      <Check
                        className="size-4 text-emerald-500"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy className="size-4" aria-hidden="true" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  {copiedPage ? 'Copied' : 'Copy page'}
                </TooltipContent>
              </Tooltip>
            </div>

            <article ref={articleRef} data-docs-article className="min-w-0">
              {children}
            </article>

            <Separator className="my-10" />

            <nav
              aria-label="Pagination"
              className="grid grid-cols-1 gap-4 sm:grid-cols-2"
            >
              {prevPage ? (
                <Link
                  href={prevPage.href}
                  className="group flex flex-col gap-1 rounded-xl border border-border/70 p-4 transition-colors hover:border-primary/40 hover:bg-muted/30"
                >
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <ChevronLeft className="size-3.5" aria-hidden="true" />
                    Previous
                  </span>
                  <span className="text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
                    {prevPage.title}
                  </span>
                </Link>
              ) : null}

              {nextPage ? (
                <Link
                  href={nextPage.href}
                  className={cn(
                    'group flex flex-col gap-1 rounded-xl border border-border/70 p-4 transition-colors hover:border-primary/40 hover:bg-muted/30 sm:items-end sm:text-right',
                    !prevPage && 'sm:col-start-2',
                  )}
                >
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    Next
                    <ChevronRight className="size-3.5" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
                    {nextPage.title}
                  </span>
                </Link>
              ) : null}
            </nav>
          </div>
        </main>

        {/* Right Sticky Rail */}
        <DocsToc
          headings={headings}
          hasScannedHeadings={hasScannedHeadings}
          activeId={activeHeadingId}
          onSelect={handleHeadingClick}
        />
      </div>

      <DocsSearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}
