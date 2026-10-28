'use client';

import * as React from 'react';
import { File, Paperclip } from 'lucide-react';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Kbd } from '@/components/ui/kbd';
import { DocumentNode, FolderNode, AttachmentNode } from './sideBar/fileTree';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from './ui/breadcrumb';

// Flatten the full tree into a searchable list of documents and attachments
interface FlatItem {
  id: string;
  name: string;
  type: 'document' | 'attachment';
  breadcrumb: string; // e.g. "Root / MyFolder"
}

function flattenTreeToDocuments(
  nodes: (FolderNode | DocumentNode | AttachmentNode)[],
  parentPath = 'Root',
): FlatItem[] {
  const items: FlatItem[] = [];
  for (const node of nodes) {
    if (node.type === 'document') {
      items.push({
        id: node.id,
        name: node.name || 'Untitled',
        type: 'document',
        breadcrumb: parentPath,
      });
    } else if (node.type === 'folder') {
      // Add folder's attachments
      for (const att of node.attachments) {
        items.push({
          id: att.id,
          name: att.name || 'Attachment',
          type: 'attachment',
          breadcrumb: `${parentPath} / ${node.name}`,
        });
      }
      items.push(
        ...flattenTreeToDocuments(
          [...node.children, ...node.documents],
          `${parentPath} / ${node.name}`,
        ),
      );
    } else if (node.type === 'attachment') {
      items.push({
        id: node.id,
        name: node.name || 'Attachment',
        type: 'attachment',
        breadcrumb: parentPath,
      });
    }
  }
  return items;
}

interface FileSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  treeData: (FolderNode | DocumentNode | AttachmentNode)[];
  onSelectDocument: (id: string) => void;
  onSelectAttachment?: (id: string) => void;
}

export function FileSearchDialog({
  open,
  onOpenChange,
  treeData,
  onSelectDocument,
  onSelectAttachment,
}: FileSearchDialogProps) {
  const allDocuments = React.useMemo(
    () => flattenTreeToDocuments(treeData),
    [treeData],
  );

  const handleSelect = (item: FlatItem) => {
    if (item.type === 'attachment' && onSelectAttachment) {
      onSelectAttachment(item.id);
    } else {
      onSelectDocument(item.id);
    }
    onOpenChange(false);
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Search files"
      description="Type a name to search for documents and attachments in your project."
    >
      <CommandInput
        data-testid="file-search-input"
        placeholder="Search files..."
      />
      <CommandList className="max-h-[320px] no-scrollbar">
        <CommandEmpty>No files found.</CommandEmpty>
        <CommandGroup>
          {allDocuments.map((item) => (
            <CommandItem
              key={item.id}
              data-testid={`search-item-${item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`}
              onSelect={() => handleSelect(item)}
              className="flex items-center gap-3 px-3 py-2 cursor-pointer"
              value={item.name}
            >
              {item.type === 'attachment' ? (
                <Paperclip className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              ) : (
                <File className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{item.name}</p>
                <Breadcrumb className="hidden sm:block">
                  <BreadcrumbList>
                    {item.breadcrumb.split(' / ').map((seg, i) => {
                      const isLast =
                        i === item.breadcrumb.split(' / ').length - 1;
                      return (
                        <span key={seg} className="flex items-center gap-1.5">
                          <BreadcrumbItem>
                            <BreadcrumbPage>{seg}</BreadcrumbPage>
                          </BreadcrumbItem>
                          {!isLast && (
                            <BreadcrumbSeparator>/</BreadcrumbSeparator>
                          )}
                        </span>
                      );
                    })}
                    {item.breadcrumb.split(' / ').length === 0 && (
                      <BreadcrumbItem>
                        <BreadcrumbPage className="text-muted-foreground">
                          Select a project
                        </BreadcrumbPage>
                      </BreadcrumbItem>
                    )}
                  </BreadcrumbList>
                </Breadcrumb>
              </div>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
      <div className="border-t px-3 py-2 flex gap-4 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5 font-medium">
          <Kbd>↑↓</Kbd>
          navigate
        </span>
        <span className="flex items-center gap-1.5 font-medium">
          <Kbd>↵</Kbd>
          select
        </span>
        <span className="flex items-center gap-1.5 font-medium">
          <Kbd>esc</Kbd>
          close
        </span>
      </div>
    </CommandDialog>
  );
}
