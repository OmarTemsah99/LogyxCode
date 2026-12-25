'use client';

import React, { useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { FileText, Hash } from 'lucide-react';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { DOCS_SEARCH_ITEMS, type DocsSearchItem } from './docs-nav';

interface DocsSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function groupSearchItems(
  items: readonly DocsSearchItem[],
): Array<{ heading: string; items: DocsSearchItem[] }> {
  const groups = new Map<string, DocsSearchItem[]>();
  for (const item of items) {
    const bucket = groups.get(item.group) ?? [];
    bucket.push(item);
    groups.set(item.group, bucket);
  }
  return Array.from(groups.entries()).map(([heading, entries]) => ({
    heading,
    items: entries,
  }));
}

export function DocsSearchDialog({
  open,
  onOpenChange,
}: DocsSearchDialogProps) {
  const router = useRouter();
  const groupedItems = useMemo(() => groupSearchItems(DOCS_SEARCH_ITEMS), []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenChange(!open);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onOpenChange]);

  const handleSelect = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Search Documentation"
      description="Search LogyxCode documentation pages and sections."
    >
      <CommandInput placeholder="Search docs…" />
      <CommandList>
        <CommandEmpty>No matching documentation found.</CommandEmpty>
        {groupedItems.map((group) => (
          <CommandGroup key={group.heading} heading={group.heading}>
            {group.items.map((item) => (
              <CommandItem
                key={item.id}
                value={`${item.title} ${item.description} ${item.keywords.join(' ')}`}
                onSelect={() => handleSelect(item.href)}
                className="flex items-start gap-2.5 py-2.5"
              >
                {item.href.includes('#') ? (
                  <Hash
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                ) : (
                  <FileText
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-foreground">
                    {item.title}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {item.description}
                  </div>
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  );
}
