export type ChangelogCategory =
  | 'Added'
  | 'Changed'
  | 'Fixed'
  | 'Performance'
  | 'Security';

export const CHANGELOG_CATEGORIES: readonly ChangelogCategory[] = [
  'Added',
  'Changed',
  'Fixed',
  'Performance',
  'Security',
];

export interface ChangelogEntry {
  readonly category: ChangelogCategory;
  readonly scope: string | null;
  readonly text: string;
}

export interface ChangelogRelease {
  readonly version: string;
  readonly date: string | null;
  readonly isUnreleased: boolean;
  readonly entries: readonly ChangelogEntry[];
}

export interface ParseChangelogOptions {
  readonly includeUnreleased?: boolean;
}

const RELEASE_HEADING_RE = /^## \[([^\]]+)\](?:\s*-\s*(\d{4}-\d{2}-\d{2}))?\s*$/;
const CATEGORY_HEADING_RE = /^### (Added|Changed|Fixed|Performance|Security)\s*$/;
const BULLET_RE = /^-\s+(.*)$/;
const SCOPE_PREFIX_RE = /^(?:\*\*\[([^\]]+)\]\*\*|\[([^\]]+)\])\s+(.*)$/;

function parseBullet(
  rawBody: string,
  category: ChangelogCategory,
): ChangelogEntry {
  const trimmed = rawBody.trim();
  const scopeMatch = SCOPE_PREFIX_RE.exec(trimmed);
  if (scopeMatch) {
    const scope = (scopeMatch[1] ?? scopeMatch[2] ?? '').trim() || null;
    const text = (scopeMatch[3] ?? '').trim();
    return { category, scope, text };
  }
  return { category, scope: null, text: trimmed };
}

export function parseChangelogMarkdown(
  raw: string,
  options: ParseChangelogOptions = {},
): readonly ChangelogRelease[] {
  const { includeUnreleased = false } = options;
  const releases: ChangelogRelease[] = [];
  let currentVersion: string | null = null;
  let currentDate: string | null = null;
  let currentIsUnreleased = false;
  let currentCategory: ChangelogCategory | null = null;
  let currentEntries: ChangelogEntry[] = [];

  const flushRelease = (): void => {
    if (!currentVersion) return;
    if (currentIsUnreleased && !includeUnreleased) return;
    if (currentEntries.length === 0) return;
    releases.push({
      version: currentVersion,
      date: currentDate,
      isUnreleased: currentIsUnreleased,
      entries: currentEntries,
    });
  };

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    const releaseMatch = RELEASE_HEADING_RE.exec(line);
    if (releaseMatch) {
      flushRelease();
      currentVersion = (releaseMatch[1] ?? '').trim();
      currentDate = releaseMatch[2] ?? null;
      currentIsUnreleased = currentVersion.toLowerCase() === 'unreleased';
      currentCategory = null;
      currentEntries = [];
      continue;
    }

    if (!currentVersion) continue;

    const categoryMatch = CATEGORY_HEADING_RE.exec(line);
    if (categoryMatch) {
      currentCategory = categoryMatch[1] as ChangelogCategory;
      continue;
    }

    if (!currentCategory) continue;

    const bulletMatch = BULLET_RE.exec(line);
    if (bulletMatch && bulletMatch[1]) {
      currentEntries.push(parseBullet(bulletMatch[1], currentCategory));
    }
  }

  flushRelease();
  return releases;
}
