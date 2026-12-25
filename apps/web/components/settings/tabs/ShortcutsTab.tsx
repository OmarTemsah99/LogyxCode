'use client';

import { useMemo } from 'react';
import { Kbd } from '@/components/ui/kbd';
import { usePlatformShortcuts } from '@/hooks/use-platform';

interface ShortcutEntry {
  readonly keys: readonly string[];
  readonly label: string;
  readonly description: string;
}

interface ShortcutGroup {
  readonly category: string;
  readonly items: readonly ShortcutEntry[];
}

export function ShortcutsTab(): React.ReactElement {
  const { modKey, altKey, shiftKey } = usePlatformShortcuts();

  const groups = useMemo<readonly ShortcutGroup[]>(
    () => [
      {
        category: 'Global',
        items: [
          {
            keys: [modKey, ','],
            label: 'Open Settings',
            description: 'Toggle this unified settings window',
          },
          {
            keys: [modKey, 'P'],
            label: 'Global Search',
            description: 'Find documents, boards, and tickets',
          },
          {
            keys: [modKey, 'B'],
            label: 'Toggle Sidebar',
            description: 'Show or collapse the workspace sidebar',
          },
          {
            keys: [modKey, '/'],
            label: 'Keyboard Shortcuts',
            description: 'Open quick shortcuts overlay',
          },
          {
            keys: ['Esc'],
            label: 'Close Overlay',
            description: 'Dismiss open dialogs or search palettes',
          },
        ],
      },
      {
        category: 'Navigation & Creation',
        items: [
          {
            keys: [altKey, 'N'],
            label: 'New Document',
            description: 'Create inside the current folder',
          },
          {
            keys: [modKey, altKey, 'N'],
            label: 'New Folder',
            description: 'Create inside the current folder',
          },
          {
            keys: [modKey, shiftKey, 'G'],
            label: 'Backlinks Panel',
            description: 'Toggle graph references in the editor',
          },
        ],
      },
      {
        category: 'Editor Blocks',
        items: [
          {
            keys: ['[', '['],
            label: 'Internal Link',
            description: 'Reference another document',
          },
          {
            keys: ['>', '[', '!'],
            label: 'Tip Callout',
            description: 'Insert a callout block',
          },
          {
            keys: ['/'],
            label: 'Slash Menu',
            description: 'Browse all available editor blocks',
          },
          {
            keys: [':'],
            label: 'Emoji Picker',
            description: 'Insert an emoji inline',
          },
        ],
      },
    ],
    [modKey, altKey, shiftKey],
  );

  return (
    <div className="space-y-6 max-w-2xl">
      {groups.map((group) => (
        <section key={group.category} className="space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-1">
            {group.category}
          </h3>
          <div className="rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 divide-y divide-border/60 overflow-hidden">
            {group.items.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-4 px-4 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {item.label}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {item.description}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {item.keys.map((key, index) => (
                    <Kbd
                      key={`${item.label}-${key}-${index}`}
                      className="min-w-6 border border-border bg-muted/80 font-mono text-[11px] text-foreground"
                    >
                      {key}
                    </Kbd>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
