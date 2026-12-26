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
import { usePlatformShortcuts } from '@/hooks/use-platform';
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
  const { modKey, formatShortcut } = usePlatformShortcuts();
  const searchShortcut = formatShortcut([modKey, 'K']);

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
        <Kbd className="shrink-0 text-[10px]">{searchShortcut}</Kbd>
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

const SKIPPED_MARKDOWN_TAGS = new Set([
  'BUTTON',
  'SVG',
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
]);

const BLOCK_CONTAINER_TAGS = new Set([
  'ARTICLE',
  'ASIDE',
  'DIV',
  'FOOTER',
  'HEADER',
  'MAIN',
  'SECTION',
]);

function shouldSkipMarkdownElement(el: Element): boolean {
  if (SKIPPED_MARKDOWN_TAGS.has(el.tagName)) return true;
  if (el.getAttribute('aria-hidden') === 'true') return true;
  if (el.getAttribute('role') === 'tablist') return true;
  if (el.hasAttribute('data-copy-ignore')) return true;
  return false;
}

function serializeChildren(node: Node, insidePre: boolean): string {
  return Array.from(node.childNodes)
    .map((child) => serializeNodeToMarkdown(child, insidePre))
    .join('');
}

function serializeListToMarkdown(list: Element, ordered: boolean): string {
  const items = Array.from(list.children).filter(
    (child) => child.tagName === 'LI',
  );
  const lines = items.map((item, index) => {
    const prefix = ordered ? `${index + 1}. ` : '- ';
    const content = serializeChildren(item, false)
      .replace(/\n{2,}/g, '\n')
      .trim();
    return `${prefix}${content}`;
  });
  return lines.length > 0 ? `${lines.join('\n')}\n\n` : '';
}

function serializeTableRow(row: Element): string {
  const cells = Array.from(row.children)
    .filter((cell) => cell.tagName === 'TH' || cell.tagName === 'TD')
    .map((cell) =>
      serializeChildren(cell, false).replace(/\s+/g, ' ').trim(),
    );
  return `| ${cells.join(' | ')} |`;
}

function serializeTableToMarkdown(table: Element): string {
  const rows = Array.from(table.querySelectorAll('tr'));
  if (rows.length === 0) return '';
  const firstRow = rows[0]!;
  const colCount = Array.from(firstRow.children).filter(
    (cell) => cell.tagName === 'TH' || cell.tagName === 'TD',
  ).length;
  const headerLine = serializeTableRow(firstRow);
  const dividerLine = `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`;
  const bodyLines = rows.slice(1).map(serializeTableRow);
  return `${[headerLine, dividerLine, ...bodyLines].join('\n')}\n\n`;
}

function serializeElementToMarkdown(el: Element, insidePre: boolean): string {
  if (shouldSkipMarkdownElement(el)) return '';

  const tag = el.tagName;
  if (tag === 'PRE') {
    const code = (el.textContent ?? '').replace(/\n+$/, '');
    return code ? `\`\`\`\n${code}\n\`\`\`\n\n` : '';
  }

  if (/^H[1-6]$/.test(tag)) {
    const level = Number(tag.slice(1));
    const text = serializeChildren(el, false).replace(/\s+/g, ' ').trim();
    return text ? `${'#'.repeat(level)} ${text}\n\n` : '';
  }

  if (tag === 'P') {
    const text = serializeChildren(el, false).trim();
    return text ? `${text}\n\n` : '';
  }

  if (tag === 'UL' || tag === 'OL') {
    return serializeListToMarkdown(el, tag === 'OL');
  }

  if (tag === 'TABLE') {
    return serializeTableToMarkdown(el);
  }

  if (tag === 'BLOCKQUOTE') {
    const inner = serializeChildren(el, false).trim();
    if (!inner) return '';
    return `${inner
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n')}\n\n`;
  }

  if (tag === 'CODE' && !insidePre) {
    const text = (el.textContent ?? '').trim();
    return text ? `\`${text}\`` : '';
  }

  if (tag === 'STRONG' || tag === 'B') {
    const text = serializeChildren(el, insidePre).trim();
    return text ? `**${text}**` : '';
  }

  if (tag === 'EM' || tag === 'I') {
    const text = serializeChildren(el, insidePre).trim();
    return text ? `*${text}*` : '';
  }

  if (tag === 'A') {
    const text = serializeChildren(el, insidePre).replace(/\s+/g, ' ').trim();
    const href = el.getAttribute('href');
    if (!text) return '';
    return href ? `[${text}](${href})` : text;
  }

  if (tag === 'BR') return '\n';
  if (tag === 'HR') return '---\n\n';

  const content = serializeChildren(el, insidePre);
  if (BLOCK_CONTAINER_TAGS.has(tag)) {
    const trimmed = content.trim();
    return trimmed ? `${trimmed}\n\n` : '';
  }
  return content;
}

function serializeNodeToMarkdown(node: Node, insidePre: boolean): string {
  if (node.nodeType === Node.TEXT_NODE) {
    const raw = node.nodeValue ?? '';
    return insidePre ? raw : raw.replace(/\s+/g, ' ');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  return serializeElementToMarkdown(node as Element, insidePre);
}

function serializeArticleToMarkdown(container: HTMLElement | null): string {
  if (!container) return '';
  return serializeChildren(container, false)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface TocHeadingPosition {
  readonly id: string;
  readonly top: number;
}

export interface TocScrollState {
  readonly activeId: string | null;
  readonly visibleIds: Set<string>;
}

const TOC_HEADER_OFFSET_PX = 96;
const TOC_VIEWPORT_BOTTOM_PADDING_PX = 32;
const TOC_ACTIVE_BOTTOM_MARGIN_PX = 64;
const TOC_BOTTOM_ZONE_RATIO = 0.45;
const TOC_CLICK_LOCK_MS = 800;

export function computeTocState(
  headings: ReadonlyArray<TocHeadingPosition>,
  scrollY: number,
  viewportHeight: number,
  scrollHeight: number,
): TocScrollState {
  const visibleIds = new Set<string>();
  if (headings.length === 0) {
    return { activeId: null, visibleIds };
  }

  const viewTop = scrollY + TOC_HEADER_OFFSET_PX;
  const viewBottom = Math.max(
    viewTop,
    scrollY + viewportHeight - TOC_VIEWPORT_BOTTOM_PADDING_PX,
  );

  for (let i = 0; i < headings.length; i += 1) {
    const start = headings[i]!.top;
    const end = headings[i + 1]?.top ?? Math.max(scrollHeight, start);
    if (end > viewTop && start < viewBottom) {
      visibleIds.add(headings[i]!.id);
    }
  }

  const maxScroll = Math.max(0, scrollHeight - viewportHeight);
  if (maxScroll <= 0) {
    return { activeId: headings[0]!.id, visibleIds };
  }

  const remaining = Math.max(0, maxScroll - scrollY);
  if (remaining <= 2) {
    return { activeId: headings[headings.length - 1]!.id, visibleIds };
  }

  const bottomZone = Math.min(
    viewportHeight * TOC_BOTTOM_ZONE_RATIO,
    maxScroll,
  );
  const bottomProgress =
    bottomZone > 0 && remaining < bottomZone ? 1 - remaining / bottomZone : 0;
  const readingLineY =
    scrollY +
    TOC_HEADER_OFFSET_PX +
    bottomProgress *
      Math.max(
        0,
        viewportHeight - TOC_HEADER_OFFSET_PX - TOC_ACTIVE_BOTTOM_MARGIN_PX,
      );

  let activeId = headings[0]!.id;
  for (const heading of headings) {
    if (heading.top <= readingLineY) {
      activeId = heading.id;
    } else {
      break;
    }
  }

  return { activeId, visibleIds };
}

interface DocsTocProps {
  headings: readonly TocHeading[];
  hasScannedHeadings: boolean;
  activeId: string | null;
  visibleIds: ReadonlySet<string>;
  onSelect: (id: string) => void;
}

function DocsToc({
  headings,
  hasScannedHeadings,
  activeId,
  visibleIds,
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
              const isVisible = !isActive && visibleIds.has(heading.id);
              return (
                <li key={heading.id}>
                  <a
                    href={`#${heading.id}`}
                    aria-current={isActive ? 'location' : undefined}
                    onClick={(event) => {
                      event.preventDefault();
                      onSelect(heading.id);
                    }}
                    className={cn(
                      'block border-l py-1 leading-snug transition-colors',
                      heading.level === 3 ? 'pl-5' : 'pl-3',
                      isActive
                        ? 'border-l-2 border-primary font-medium text-foreground'
                        : isVisible
                          ? 'border-l-2 border-primary/40 text-foreground/85 hover:text-foreground'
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
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lockedTargetRef = useRef<{ id: string; until: number } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [copiedPage, setCopiedPage] = useState(false);
  const [headings, setHeadings] = useState<TocHeading[]>([]);
  const [hasScannedHeadings, setHasScannedHeadings] = useState(false);
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(null);
  const [visibleHeadingIds, setVisibleHeadingIds] = useState<Set<string>>(
    () => new Set(),
  );

  const { currentPage, prevPage, nextPage } = getDocsPageMeta(pathname);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current !== null) {
        clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    lockedTargetRef.current = null;
    const extracted = readHeadings(articleRef.current);
    setHeadings(extracted);
    setHasScannedHeadings(true);

    if (extracted.length === 0) {
      setActiveHeadingId(null);
      setVisibleHeadingIds(new Set());
      return undefined;
    }

    let rafId: number | null = null;
    const syncActiveHeading = () => {
      const scrollY = window.scrollY || 0;
      const viewportHeight = window.innerHeight || 0;
      const scrollHeight = Math.max(
        document.documentElement?.scrollHeight ?? 0,
        document.body?.scrollHeight ?? 0,
      );
      const positions: TocHeadingPosition[] = [];
      for (const heading of extracted) {
        const node = document.getElementById(heading.id);
        if (!node) continue;
        positions.push({
          id: heading.id,
          top: scrollY + node.getBoundingClientRect().top,
        });
      }

      const nextState = computeTocState(
        positions,
        scrollY,
        viewportHeight,
        scrollHeight,
      );
      setVisibleHeadingIds(nextState.visibleIds);

      const lock = lockedTargetRef.current;
      if (lock && Date.now() < lock.until) {
        setActiveHeadingId(lock.id);
        return;
      }
      if (lock) {
        lockedTargetRef.current = null;
      }
      setActiveHeadingId(nextState.activeId);
    };

    const scheduleSync = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        syncActiveHeading();
      });
    };

    const releaseClickLock = () => {
      lockedTargetRef.current = null;
    };

    const handleNavKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'ArrowUp' ||
        event.key === 'ArrowDown' ||
        event.key === 'PageUp' ||
        event.key === 'PageDown' ||
        event.key === 'Home' ||
        event.key === 'End' ||
        event.key === ' '
      ) {
        releaseClickLock();
      }
    };

    syncActiveHeading();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && articleRef.current) {
      resizeObserver = new ResizeObserver(() => {
        scheduleSync();
      });
      resizeObserver.observe(articleRef.current);
    }

    window.addEventListener('scroll', scheduleSync, { passive: true });
    window.addEventListener('resize', scheduleSync, { passive: true });
    window.addEventListener('wheel', releaseClickLock, { passive: true });
    window.addEventListener('touchstart', releaseClickLock, { passive: true });
    window.addEventListener('keydown', handleNavKeyDown);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      resizeObserver?.disconnect();
      window.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('wheel', releaseClickLock);
      window.removeEventListener('touchstart', releaseClickLock);
      window.removeEventListener('keydown', handleNavKeyDown);
    };
  }, [pathname]);

  const handleHeadingClick = useCallback((id: string) => {
    lockedTargetRef.current = { id, until: Date.now() + TOC_CLICK_LOCK_MS };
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
    const markdown = serializeArticleToMarkdown(articleRef.current);
    if (!markdown) return;

    try {
      await navigator.clipboard.writeText(markdown);
      setCopiedPage(true);
      toast.success('Copied page to clipboard');
      if (copyTimeoutRef.current !== null) {
        clearTimeout(copyTimeoutRef.current);
      }
      copyTimeoutRef.current = setTimeout(() => {
        setCopiedPage(false);
        copyTimeoutRef.current = null;
      }, 2000);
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
          visibleIds={visibleHeadingIds}
          onSelect={handleHeadingClick}
        />
      </div>

      <DocsSearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}
