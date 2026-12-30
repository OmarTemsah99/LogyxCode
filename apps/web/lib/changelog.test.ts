import { parseChangelogMarkdown } from './changelog';
import { loadChangelogReleases } from './changelog-loader';

describe('changelog parser & root CHANGELOG.md', () => {
  const sample = `# Changelog

## [Unreleased]

### Added
- **[Web]** Upcoming preview feature.

## [0.2.0] - 2026-12-30

### Added
- **[Desktop]** Signed update checker.
- [API] Health endpoint details.
- Plain unscoped note.

### Performance
- **[Canvas]** Zero-rerender local dragging.

## [0.1.9] - 2026-12-20

### Fixed
- **[MCP]** Handled empty filter arguments cleanly.
`;

  it('parses releases, categories, and optional scopes while omitting Unreleased by default', () => {
    const releases = parseChangelogMarkdown(sample);
    expect(releases).toHaveLength(2);
    expect(releases[0]).toEqual({
      version: '0.2.0',
      date: '2026-12-30',
      isUnreleased: false,
      entries: [
        { category: 'Added', scope: 'Desktop', text: 'Signed update checker.' },
        { category: 'Added', scope: 'API', text: 'Health endpoint details.' },
        { category: 'Added', scope: null, text: 'Plain unscoped note.' },
        {
          category: 'Performance',
          scope: 'Canvas',
          text: 'Zero-rerender local dragging.',
        },
      ],
    });
    expect(releases[1]?.version).toBe('0.1.9');
    expect(releases[1]?.entries).toEqual([
      {
        category: 'Fixed',
        scope: 'MCP',
        text: 'Handled empty filter arguments cleanly.',
      },
    ]);
  });

  it('includes non-empty Unreleased section when includeUnreleased is true', () => {
    const releases = parseChangelogMarkdown(sample, {
      includeUnreleased: true,
    });
    expect(releases).toHaveLength(3);
    expect(releases[0]?.isUnreleased).toBe(true);
    expect(releases[0]?.version).toBe('Unreleased');
    expect(releases[0]?.entries[0]).toEqual({
      category: 'Added',
      scope: 'Web',
      text: 'Upcoming preview feature.',
    });
  });

  it('loads the repository CHANGELOG.md with v0.1.0 through v0.1.7 present', () => {
    const releases = loadChangelogReleases();
    const versions = releases.map((release) => release.version);
    for (const expected of [
      '0.1.7',
      '0.1.6',
      '0.1.5',
      '0.1.4',
      '0.1.3',
      '0.1.2',
      '0.1.1',
      '0.1.0',
    ]) {
      expect(versions).toContain(expected);
    }
    for (const release of releases) {
      expect(release.isUnreleased).toBe(false);
      expect(release.entries.length).toBeGreaterThan(0);
    }
  });
});
