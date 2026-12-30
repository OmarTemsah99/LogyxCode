'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Download,
  ExternalLink,
  Link2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import {
  CHANGELOG_CATEGORIES,
  type ChangelogCategory,
  type ChangelogEntry,
  type ChangelogRelease,
} from '@/lib/changelog';
import { cn } from '@/lib/utils';

export interface ChangelogClientProps {
  readonly releases: readonly ChangelogRelease[];
  readonly currentVersion: string;
}

const RELEASES_URL = 'https://github.com/OmarTemsah99/LogyxCode/releases';

const CATEGORY_BADGE_CLASS: Readonly<Record<ChangelogCategory, string>> = {
  Added:
    'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  Changed:
    'border-primary/30 bg-primary/10 text-primary',
  Fixed:
    'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  Performance:
    'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400',
  Security:
    'border-destructive/30 bg-destructive/10 text-destructive',
};

function groupEntriesByCategory(
  entries: readonly ChangelogEntry[],
): ReadonlyArray<readonly [ChangelogCategory, readonly ChangelogEntry[]]> {
  const groups = new Map<ChangelogCategory, ChangelogEntry[]>();
  for (const entry of entries) {
    const existing = groups.get(entry.category);
    if (existing) {
      existing.push(entry);
    } else {
      groups.set(entry.category, [entry]);
    }
  }
  return CHANGELOG_CATEGORIES.filter((cat) => groups.has(cat)).map((cat) => [
    cat,
    groups.get(cat) ?? [],
  ]);
}

function matchesEntry(
  entry: ChangelogEntry,
  category: ChangelogCategory | 'All',
  scope: string,
  normalizedQuery: string,
): boolean {
  if (category !== 'All' && entry.category !== category) {
    return false;
  }
  if (scope !== 'All' && entry.scope !== scope) {
    return false;
  }
  if (!normalizedQuery) {
    return true;
  }
  const haystack = `${entry.category} ${entry.scope ?? ''} ${entry.text}`.toLowerCase();
  return haystack.includes(normalizedQuery);
}

export function ChangelogClient({
  releases,
  currentVersion,
}: ChangelogClientProps): React.ReactElement {
  const [selectedCategory, setSelectedCategory] = useState<
    ChangelogCategory | 'All'
  >('All');
  const [selectedScope, setSelectedScope] = useState<string>('All');
  const [query, setQuery] = useState<string>('');
  const [copiedVersion, setCopiedVersion] = useState<string | null>(null);

  const availableCategories = useMemo((): readonly ChangelogCategory[] => {
    const found = new Set<ChangelogCategory>();
    for (const release of releases) {
      for (const entry of release.entries) {
        found.add(entry.category);
      }
    }
    return CHANGELOG_CATEGORIES.filter((cat) => found.has(cat));
  }, [releases]);

  const availableScopes = useMemo((): readonly string[] => {
    const found = new Set<string>();
    for (const release of releases) {
      for (const entry of release.entries) {
        if (entry.scope) found.add(entry.scope);
      }
    }
    return Array.from(found).sort();
  }, [releases]);

  const filteredReleases = useMemo((): readonly ChangelogRelease[] => {
    const normalizedQuery = query.trim().toLowerCase();
    const out: ChangelogRelease[] = [];
    for (const release of releases) {
      const versionHit =
        normalizedQuery.length > 0 &&
        (`v${release.version}`.toLowerCase().includes(normalizedQuery) ||
          (release.date ?? '').includes(normalizedQuery));
      const entries = versionHit
        ? release.entries.filter((entry) =>
            matchesEntry(entry, selectedCategory, selectedScope, ''),
          )
        : release.entries.filter((entry) =>
            matchesEntry(entry, selectedCategory, selectedScope, normalizedQuery),
          );
      if (entries.length > 0) {
        out.push({ ...release, entries });
      }
    }
    return out;
  }, [query, releases, selectedCategory, selectedScope]);

  const hasActiveFilters =
    selectedCategory !== 'All' ||
    selectedScope !== 'All' ||
    query.trim().length > 0;

  const resetFilters = (): void => {
    setSelectedCategory('All');
    setSelectedScope('All');
    setQuery('');
  };

  const handleCopyAnchor = async (version: string): Promise<void> => {
    const anchor = `#v${version}`;
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/changelog${anchor}`
        : `https://logyxcode.dev/changelog${anchor}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedVersion(version);
      setTimeout(() => {
        setCopiedVersion((prev) => (prev === version ? null : prev));
      }, 1600);
    } catch {
      if (typeof window !== 'undefined') {
        window.location.hash = anchor;
      }
    }
  };

  return (
    <main className="relative z-10 mx-auto w-full max-w-4xl px-6 pt-28 pb-16">
      <header className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className="font-mono text-xs tabular-nums">
            v{currentVersion}
          </Badge>
          <Badge
            variant="outline"
            className="gap-1 border-primary/30 bg-primary/10 text-xs text-primary"
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Open Beta
          </Badge>
        </div>

        <div className="space-y-3">
          <h1 className="text-4xl font-bold tracking-tight text-foreground md:text-5xl">
            Changelog
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">
            One unified release stream across LogyxCode Web, Desktop (macOS,
            Windows &amp; Linux), Canvas engine, API, Plugins, and our 51-tool
            MCP server.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button asChild size="sm" className="gap-1.5">
            <Link href="/download">
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download Desktop
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <a href={RELEASES_URL} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              GitHub Releases
            </a>
          </Button>
        </div>
      </header>

      <Separator className="my-8" />

      <section aria-label="Filter releases" className="mb-8 space-y-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search releases, features, fixes, or version (e.g. 0.1.7)..."
            aria-label="Search changelog"
            className="pr-9 pl-9"
          />
          {query && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Clear search"
              onClick={() => setQuery('')}
              className="absolute top-1/2 right-1 h-7 w-7 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by category">
            {(['All', ...availableCategories] as const).map((cat) => (
              <Button
                key={cat}
                type="button"
                size="sm"
                variant={selectedCategory === cat ? 'solid' : 'outline'}
                onClick={() => setSelectedCategory(cat)}
                className="h-7 rounded-full px-3 text-xs"
              >
                {cat}
              </Button>
            ))}
          </div>

          {availableScopes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by scope">
              {(['All', ...availableScopes] as const).map((scope) => (
                <button
                  key={scope}
                  type="button"
                  onClick={() => setSelectedScope(scope)}
                  className={cn(
                    'cursor-pointer rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors',
                    selectedScope === scope
                      ? 'border-primary/40 bg-primary/15 text-foreground'
                      : 'border-border bg-muted/40 text-muted-foreground hover:text-foreground',
                  )}
                >
                  {scope}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {filteredReleases.length === 0 ? (
        <Card className="bg-card/60 py-12 text-center backdrop-blur-sm">
          <CardContent className="space-y-3">
            <p className="text-sm font-medium text-foreground">
              No changelog entries match your filters.
            </p>
            <p className="text-xs text-muted-foreground">
              Try a different keyword or reset the category and scope filters.
            </p>
            {hasActiveFilters && (
              <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                Reset filters
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="relative space-y-6 before:absolute before:top-3 before:bottom-3 before:left-[7px] before:hidden before:w-px before:bg-border sm:before:block">
          {filteredReleases.map((release) => {
            const grouped = groupEntriesByCategory(release.entries);
            const isCurrent = release.version === currentVersion;
            const anchorId = `v${release.version}`;
            return (
              <article
                key={release.version}
                id={anchorId}
                className="relative scroll-mt-24 sm:pl-8"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute top-5 left-0 hidden h-3.5 w-3.5 rounded-full border-2 sm:block',
                    isCurrent
                      ? 'border-primary bg-primary'
                      : 'border-border bg-background',
                  )}
                />
                <Card className="bg-card/65 backdrop-blur-sm transition-colors hover:border-primary/30">
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="font-mono text-xl font-bold tracking-tight text-foreground">
                          v{release.version}
                        </h2>
                        {isCurrent && (
                          <Badge variant="secondary" className="text-[10px] uppercase tracking-wider">
                            Latest
                          </Badge>
                        )}
                        {release.date && (
                          <time
                            dateTime={release.date}
                            className="font-mono text-xs text-muted-foreground"
                          >
                            {release.date}
                          </time>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleCopyAnchor(release.version)}
                        aria-label={`Copy link to version ${release.version}`}
                        className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                      >
                        {copiedVersion === release.version ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                            #{anchorId}
                          </>
                        )}
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {grouped.map(([category, entries]) => (
                      <div key={category} className="space-y-2">
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[10px] font-semibold uppercase tracking-wider',
                            CATEGORY_BADGE_CLASS[category],
                          )}
                        >
                          {category}
                        </Badge>
                        <ul className="space-y-1.5 text-sm leading-relaxed text-foreground/95">
                          {entries.map((entry, idx) => (
                            <li
                              key={`${category}-${idx}-${entry.text.slice(0, 16)}`}
                              className="flex items-start gap-2"
                            >
                              <span
                                aria-hidden="true"
                                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-muted-foreground/50"
                              />
                              <span>
                                {entry.scope && (
                                  <span className="mr-1.5 inline-flex rounded border border-border bg-muted/60 px-1.5 py-0.5 align-middle font-mono text-[10px] font-medium text-muted-foreground">
                                    {entry.scope}
                                  </span>
                                )}
                                {entry.text}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
