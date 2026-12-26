'use client';

import React, { useMemo } from 'react';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { usePlatformShortcuts } from '@/hooks/use-platform';
import { useUIStore } from '@/store/useUIStore';
import { Keyboard, Command } from 'lucide-react';

interface ShortcutEntry {
  keys: string[];
  altKeys?: string[];
  label: string;
  desc: string;
}

interface ShortcutGroup {
  category: string;
  items: ShortcutEntry[];
}

export function ShortcutsDialog() {
  const isShortcutsOpen = useUIStore((s) => s.isShortcutsOpen);
  const setIsShortcutsOpen = useUIStore((s) => s.setIsShortcutsOpen);
  const { modKey, altKey, shiftKey } = usePlatformShortcuts();

  const shortcuts = useMemo<ShortcutGroup[]>(
    () => [
      {
        category: 'Global',
        items: [
          {
            keys: [modKey, ','],
            label: 'Open Settings',
            desc: 'Toggle settings window',
          },
          {
            keys: [modKey, 'K'],
            altKeys: [modKey, 'P'],
            label: 'Global Search',
            desc: 'Find anything',
          },
          {
            keys: [modKey, 'B'],
            label: 'Toggle Sidebar',
            desc: 'Show or hide sidebar',
          },
          {
            keys: [modKey, '/'],
            label: 'Shortcuts',
            desc: 'Open this menu',
          },
          { keys: ['Esc'], label: 'Close', desc: 'Close modals or search' },
        ],
      },
      {
        category: 'Navigation',
        items: [
          {
            keys: [altKey, 'N'],
            label: 'New Document',
            desc: 'In current folder',
          },
          {
            keys: [modKey, altKey, 'N'],
            label: 'New Folder',
            desc: 'In current folder',
          },
          {
            keys: [modKey, shiftKey, 'G'],
            label: 'Backlinks',
            desc: 'Toggle graph references',
          },
        ],
      },
      {
        category: 'Editor Custom Blocks',
        items: [
          {
            keys: ['[', '['],
            label: 'Internal Link',
            desc: 'Reference another doc',
          },
          {
            keys: ['>', '[', '!'],
            label: 'Tip Block',
            desc: 'Create a callout',
          },
          { keys: ['/'], label: 'Slash Menu', desc: 'Show all blocks' },
          { keys: [':'], label: 'Emoji', desc: 'Insert an emoji' },
        ],
      },
    ],
    [modKey, altKey, shiftKey],
  );

  return (
    <Dialog open={isShortcutsOpen} onOpenChange={setIsShortcutsOpen}>
      <DialogContent className="sm:max-w-2xl bg-card/95 backdrop-blur-xl border-primary/20">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-2xl font-bold">
            <Keyboard className="h-6 w-6 text-primary" />
            Keyboard Shortcuts
          </DialogTitle>
        </DialogHeader>

        <DialogBody>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 py-2">
            {shortcuts.map((group) => (
              <div key={group.category} className="space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-widest text-primary/60 px-1">
                  {group.category}
                </h3>
                <div className="space-y-3">
                  {group.items.map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between gap-4 group hover:bg-primary/5 p-1 rounded-lg transition-colors"
                    >
                      <div className="flex flex-col min-w-0">
                        <span className="text-sm font-medium">{item.label}</span>
                        <span className="text-xs text-muted-foreground">
                          {item.desc}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {item.keys.map((key, i) => (
                          <kbd
                            key={`${item.label}-${key}-${i}`}
                            className="min-w-6 h-6 px-1.5 inline-flex items-center justify-center rounded border border-primary/30 bg-primary/10 text-[10px] leading-none font-mono font-bold text-primary"
                          >
                            {key}
                          </kbd>
                        ))}
                        {item.altKeys && (
                          <>
                            <span
                              className="px-0.5 text-[10px] text-muted-foreground"
                              aria-hidden="true"
                            >
                              /
                            </span>
                            {item.altKeys.map((key, i) => (
                              <kbd
                                key={`${item.label}-alt-${key}-${i}`}
                                className="min-w-6 h-6 px-1.5 inline-flex items-center justify-center rounded border border-primary/30 bg-primary/10 text-[10px] leading-none font-mono font-bold text-primary"
                              >
                                {key}
                              </kbd>
                            ))}
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </DialogBody>

        <DialogFooter className="mt-2 pt-3 border-t border-primary/10 sm:justify-center">
          <p className="text-xs text-muted-foreground flex items-center justify-center gap-2">
            <Command className="h-3 w-3" />
            Most shortcuts work anywhere in the workspace.
          </p>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
