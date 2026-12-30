import fs from 'node:fs';
import path from 'node:path';
import {
  parseChangelogMarkdown,
  type ChangelogRelease,
} from './changelog';

function resolveChangelogPath(): string | null {
  const candidates = [
    path.resolve(process.cwd(), '../../CHANGELOG.md'),
    path.resolve(process.cwd(), 'CHANGELOG.md'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function loadChangelogReleases(): readonly ChangelogRelease[] {
  const changelogPath = resolveChangelogPath();
  if (!changelogPath) {
    return [];
  }
  const raw = fs.readFileSync(changelogPath, 'utf8');
  return parseChangelogMarkdown(raw, { includeUnreleased: false });
}
