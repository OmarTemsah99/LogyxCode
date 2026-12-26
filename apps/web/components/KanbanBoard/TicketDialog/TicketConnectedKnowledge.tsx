'use client';

import * as React from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { ExternalLink, FileText, Loader2, Plus, X, Zap } from 'lucide-react';

export interface TicketDocumentLinkItem {
  id: string;
  document: { id: string; name?: string | null };
}

export interface TicketFokeraLinkItem {
  id: string;
  fokera: { id: string; name?: string | null };
}

export interface LinkableOption {
  id: string;
  name?: string | null;
}

export interface TicketConnectedKnowledgeProps {
  documentLinks: TicketDocumentLinkItem[];
  fokeraLinks: TicketFokeraLinkItem[];
  readOnly?: boolean;
  canRemoveItems?: boolean;
  isLinkingOpen: boolean;
  setIsLinkingOpen: (open: boolean) => void;
  activeTab: 'docs' | 'fokeras';
  setActiveTab: (tab: 'docs' | 'fokeras') => void;
  docsData?: { myDocuments: LinkableOption[] } | null;
  fokerasData?: { myFokeras: LinkableOption[] } | null;
  docsLoading: boolean;
  fokerasLoading: boolean;
  onLinkDoc: (documentId: string) => void;
  onUnlinkDoc: (documentId: string) => void | Promise<unknown>;
  onLinkFokera: (fokeraId: string) => void;
  onUnlinkFokera: (fokeraId: string) => void | Promise<unknown>;
  onNavigateToDoc: (documentId: string) => void;
  onNavigateToFokera: () => void;
}

export function TicketConnectedKnowledge({
  documentLinks,
  fokeraLinks,
  readOnly = false,
  canRemoveItems = true,
  isLinkingOpen,
  setIsLinkingOpen,
  activeTab,
  setActiveTab,
  docsData,
  fokerasData,
  docsLoading,
  fokerasLoading,
  onLinkDoc,
  onUnlinkDoc,
  onLinkFokera,
  onUnlinkFokera,
  onNavigateToDoc,
  onNavigateToFokera,
}: TicketConnectedKnowledgeProps): React.ReactElement {
  const [pendingUnlink, setPendingUnlink] = React.useState<{
    kind: 'document' | 'fokera';
    id: string;
    name: string;
  } | null>(null);
  const [isRemoving, setIsRemoving] = React.useState(false);

  const linkedDocIds = React.useMemo(
    () => new Set(documentLinks.map((l) => l.document.id)),
    [documentLinks],
  );
  const linkedFokeraIds = React.useMemo(
    () => new Set(fokeraLinks.map((l) => l.fokera.id)),
    [fokeraLinks],
  );

  const totalCount = documentLinks.length + fokeraLinks.length;

  const handleConfirmUnlink = async () => {
    if (!pendingUnlink) return;
    setIsRemoving(true);
    try {
      if (pendingUnlink.kind === 'document') {
        await onUnlinkDoc(pendingUnlink.id);
      } else {
        await onUnlinkFokera(pendingUnlink.id);
      }
      setPendingUnlink(null);
    } catch {
      // Keep confirmation dialog open so user can retry or cancel
    } finally {
      setIsRemoving(false);
    }
  };

  return (
    <section
      aria-label="Connected Knowledge"
      className="space-y-2.5 rounded-lg border border-border bg-muted/25 p-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          <span>Connected Knowledge</span>
          <Badge
            variant="secondary"
            className="h-4 min-w-4 px-1.5 text-[10px] font-semibold tabular-nums"
          >
            {totalCount}
          </Badge>
        </h4>

        {!readOnly && (
          <Popover open={isLinkingOpen} onOpenChange={setIsLinkingOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                data-testid="ticket-add-linked-asset"
                className="h-7 gap-1 px-2 text-xs text-primary hover:bg-primary/10 hover:text-primary"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Link Doc / Fokera
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-0" align="end">
              <Tabs
                value={activeTab}
                onValueChange={(v) => setActiveTab(v as 'docs' | 'fokeras')}
                className="w-full"
              >
                <div className="border-b border-border p-2">
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger
                      value="docs"
                      data-testid="ticket-link-tab-docs"
                      className="text-xs"
                    >
                      Docs
                    </TabsTrigger>
                    <TabsTrigger
                      value="fokeras"
                      data-testid="ticket-link-tab-fokeras"
                      className="text-xs"
                    >
                      Fokeras
                    </TabsTrigger>
                  </TabsList>
                </div>

                <Command className="border-none">
                  <CommandInput
                    placeholder={`Search ${activeTab === 'docs' ? 'Documents' : 'Fokeras'}…`}
                    autoFocus
                  />
                  <CommandList
                    onWheel={(e) => e.stopPropagation()}
                    className="max-h-72 overflow-y-auto"
                  >
                    <CommandEmpty>
                      {docsLoading || fokerasLoading ? (
                        <div className="flex justify-center p-4">
                          <Loader2 className="size-4 animate-spin text-muted-foreground" />
                        </div>
                      ) : (
                        'No results found.'
                      )}
                    </CommandEmpty>
                    <CommandGroup>
                      {activeTab === 'docs' &&
                        docsData?.myDocuments
                          .filter((doc) => !linkedDocIds.has(doc.id))
                          .map((doc) => (
                            <CommandItem
                              key={doc.id}
                              value={
                                doc.name
                                  ? `${doc.name} ${doc.id}`
                                  : `untitled ${doc.id}`
                              }
                              onSelect={() => {
                                onLinkDoc(doc.id);
                                setIsLinkingOpen(false);
                              }}
                              className="flex cursor-pointer items-center gap-2.5 px-3 py-2"
                            >
                              <FileText
                                className="size-4 shrink-0 text-primary"
                                aria-hidden="true"
                              />
                              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                                {doc.name || 'Untitled Document'}
                              </span>
                              <Plus
                                className="size-3.5 shrink-0 text-muted-foreground"
                                aria-hidden="true"
                              />
                            </CommandItem>
                          ))}
                      {activeTab === 'fokeras' &&
                        fokerasData?.myFokeras
                          .filter((f) => !linkedFokeraIds.has(f.id))
                          .map((f) => (
                            <CommandItem
                              key={f.id}
                              value={
                                f.name
                                  ? `${f.name} ${f.id}`
                                  : `untitled ${f.id}`
                              }
                              onSelect={() => {
                                onLinkFokera(f.id);
                                setIsLinkingOpen(false);
                              }}
                              className="flex cursor-pointer items-center gap-2.5 px-3 py-2"
                            >
                              <Zap
                                className="size-4 shrink-0 text-warning"
                                aria-hidden="true"
                              />
                              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                                {f.name || 'Untitled Fokera'}
                              </span>
                              <Plus
                                className="size-3.5 shrink-0 text-muted-foreground"
                                aria-hidden="true"
                              />
                            </CommandItem>
                          ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </Tabs>
            </PopoverContent>
          </Popover>
        )}
      </div>

      {totalCount === 0 ? (
        <p className="text-xs italic text-muted-foreground">
          No linked RFC documents or Thoughts Board Fokeras yet.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {documentLinks.map((link) => (
            <div
              key={link.id}
              className="group inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs font-medium transition-colors hover:border-primary/40"
            >
              <button
                type="button"
                onClick={() => onNavigateToDoc(link.document.id)}
                className="inline-flex min-w-0 items-center gap-1.5 text-left hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
              >
                <FileText
                  className="size-3.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span className="max-w-[190px] truncate">
                  {link.document.name || 'Untitled Document'}
                </span>
                <ExternalLink
                  className="size-3 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </button>
              {!readOnly && canRemoveItems && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={`Unlink ${link.document.name || 'document'}`}
                      onClick={() =>
                        setPendingUnlink({
                          kind: 'document',
                          id: link.document.id,
                          name: link.document.name || 'this document',
                        })
                      }
                      className="rounded p-0.5 text-muted-foreground opacity-70 hover:bg-muted hover:text-destructive hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={6}>
                    Unlink document
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          ))}

          {fokeraLinks.map((link) => (
            <div
              key={link.id}
              className="group inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs font-medium transition-colors hover:border-primary/40"
            >
              <button
                type="button"
                onClick={onNavigateToFokera}
                className="inline-flex min-w-0 items-center gap-1.5 text-left hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
              >
                <Zap
                  className="size-3.5 shrink-0 text-warning"
                  aria-hidden="true"
                />
                <span className="max-w-[190px] truncate">
                  {link.fokera.name || 'Untitled Fokera'}
                </span>
                <ExternalLink
                  className="size-3 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </button>
              {!readOnly && canRemoveItems && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={`Unlink ${link.fokera.name || 'fokera'}`}
                      onClick={() =>
                        setPendingUnlink({
                          kind: 'fokera',
                          id: link.fokera.id,
                          name: link.fokera.name || 'this fokera',
                        })
                      }
                      className="rounded p-0.5 text-muted-foreground opacity-70 hover:bg-muted hover:text-destructive hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={6}>
                    Unlink fokera
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          ))}
        </div>
      )}

      <AlertDialog
        open={Boolean(pendingUnlink)}
        onOpenChange={(open) => {
          if (!open && !isRemoving) setPendingUnlink(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingUnlink?.kind === 'document'
                ? 'Unlink document?'
                : 'Unlink fokera?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingUnlink
                ? `Are you sure you want to unlink "${pendingUnlink.name}" from this ticket?`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRemoving}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isRemoving}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmUnlink();
              }}
            >
              {isRemoving ? 'Unlinking…' : 'Unlink'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
