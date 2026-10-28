'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useWorkspace } from '@/components/workspace-context';
import {
  ClearBoardDocument,
  GetKanbanTicketsDocument,
  GetMyProjectsDocument,
  ImportFromPersonalBoardDocument,
  LinkFokeraToTicketDocument,
  ToggleBoardPublicDocument,
} from '@/src/gql/graphql';
import { useMutation, useQuery } from '@apollo/client/react';
import {
  bumpElementVersion,
  exportSceneToJson,
  exportSceneToSvg,
  parseSceneFromJson,
  zoomStoreToFit,
  type Camera,
  type CanvasElement,
  type CanvasTheme,
  type SceneStore,
} from '@logyx/canvas-core';
import type { CanvasMenuActionItem } from '@logyx/canvas-react';
import { Import, Link2, Loader2, Maximize2 } from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmationDialog } from '../ConfirmationDialog';
import type { BoardData } from './ThoughtsBoardCanvas';

export interface BoardDomainActionsParams {
  readonly store: SceneStore;
  readonly boardData: BoardData;
  readonly projectId?: string;
  readonly isPersonal: boolean;
  readonly isReadOnly: boolean;
  readonly visibleElements: readonly CanvasElement[];
  readonly selectedIds: ReadonlySet<string>;
  readonly onRefreshBoard: () => Promise<void>;
}

export interface BoardDomainActionsResult {
  readonly menuActions: readonly CanvasMenuActionItem[];
  readonly dialogs: React.ReactElement;
}

function ExportToTeamDialog(props: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly workspaceId: string;
  readonly selectedCount: number;
  readonly isTransferring: boolean;
  readonly onSelectProject: (projectId: string) => Promise<void>;
}): React.ReactElement {
  const {
    open,
    onOpenChange,
    workspaceId,
    selectedCount,
    isTransferring,
    onSelectProject,
  } = props;
  const [exportingId, setExportingId] = useState<string | null>(null);
  const { data, loading } = useQuery(GetMyProjectsDocument, {
    variables: { workspaceId },
    skip: !open || !workspaceId,
  });
  const handleChoose = async (id: string): Promise<void> => {
    setExportingId(id);
    try {
      await onSelectProject(id);
    } finally {
      setExportingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Import className="h-5 w-5 rotate-180 text-indigo-500" />
            Export to Team Board
          </DialogTitle>
        </DialogHeader>
        <DialogBody className="py-4">
          <p className="mb-4 text-sm text-muted-foreground">
            Select a project to export{' '}
            {selectedCount > 0 ? 'the selected' : 'all'} items.
            <span className="mt-1.5 block font-semibold text-destructive">
              Exported items are moved from your personal board to the team
              board.
            </span>
          </p>
          <ScrollArea className="h-[200px] rounded-md border p-2">
            {loading ? (
              <div className="py-4 text-center text-xs text-muted-foreground">
                Loading...
              </div>
            ) : (
              <div className="space-y-1">
                {(data?.myProjects ?? []).map((proj) => (
                  <Button
                    key={proj.id}
                    variant="ghost"
                    className="w-full justify-start"
                    disabled={isTransferring}
                    onClick={() => void handleChoose(proj.id)}
                  >
                    {exportingId === proj.id && (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    )}
                    {proj.name}
                  </Button>
                ))}
              </div>
            )}
          </ScrollArea>
        </DialogBody>
        <DialogFooter>
          <Button variant="bordered" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LinkFokeraTicketDialog(props: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly projectId: string;
  readonly onSelectTicket: (ticketId: string) => Promise<void>;
}): React.ReactElement {
  const { open, onOpenChange, projectId, onSelectTicket } = props;
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const { data, loading } = useQuery(GetKanbanTicketsDocument, {
    variables: { projectId },
    skip: !open || !projectId,
  });
  const handleChoose = async (ticketId: string): Promise<void> => {
    setLinkingId(ticketId);
    try {
      await onSelectTicket(ticketId);
    } finally {
      setLinkingId(null);
    }
  };
  const tickets = data?.kanbanTickets ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="h-5 w-5 text-indigo-500" />
            Link Fokera to Kanban Ticket
          </DialogTitle>
        </DialogHeader>
        <DialogBody className="py-4">
          <ScrollArea className="h-[220px] rounded-md border p-2">
            {loading ? (
              <div className="py-4 text-center text-xs text-muted-foreground">
                Loading...
              </div>
            ) : tickets.length === 0 ? (
              <div className="py-4 text-center text-xs text-muted-foreground">
                No Kanban tickets found in this project.
              </div>
            ) : (
              <div className="space-y-1">
                {tickets.map((ticket) => (
                  <Button
                    key={ticket.id}
                    variant="ghost"
                    className="w-full justify-between text-left"
                    disabled={Boolean(linkingId)}
                    onClick={() => void handleChoose(ticket.id)}
                  >
                    <span className="truncate">{ticket.title}</span>
                    {linkingId === ticket.id ? (
                      <Loader2 className="ml-2 h-4 w-4 animate-spin" />
                    ) : (
                      <span className="ml-2 text-[10px] uppercase text-muted-foreground">
                        {ticket.priority}
                      </span>
                    )}
                  </Button>
                ))}
              </div>
            )}
          </ScrollArea>
        </DialogBody>
        <DialogFooter>
          <Button variant="bordered" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function useBoardDomainActions(
  params: BoardDomainActionsParams,
): BoardDomainActionsResult {
  const {
    store,
    boardData,
    projectId,
    isPersonal,
    isReadOnly,
    visibleElements,
    selectedIds,
    onRefreshBoard,
  } = params;
  const { workspaceId } = useWorkspace();
  const [exportOpen, setExportOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [ticketOpen, setTicketOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const triggerBlobDownload = (content: string, mimeType: string, filename: string): void => {
    if (typeof window === 'undefined') return;
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadSvg = (): void => {
    const allElements = Array.from(store.getState().elements.values());
    const svg = exportSceneToSvg(allElements, { selectedIds });
    triggerBlobDownload(svg, 'image/svg+xml;charset=utf-8', `thoughts-board-${boardData.id.slice(0, 8)}.svg`);
    toast.success('Exported board as SVG (collapsed bubbles expanded)');
  };

  const handleDownloadJson = (): void => {
    const { elements, camera } = store.getState();
    const json = exportSceneToJson(Array.from(elements.values()), { camera, selectedIds });
    triggerBlobDownload(json, 'application/json', `thoughts-board-${boardData.id.slice(0, 8)}.json`);
    toast.success('Exported board scene as JSON');
  };

  const handleImportJsonChange = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const snapshot = parseSceneFromJson(text);
      if (snapshot.elements.length === 0) {
        toast.error('Selected JSON file contains no canvas elements');
        return;
      }
      const bumped = snapshot.elements.map((el) => bumpElementVersion(el, {}));
      store.upsertElements(bumped, { label: 'Import JSON scene' });
      toast.success(`Imported ${bumped.length} canvas elements`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to import scene JSON');
    }
  };

  const [toggleBoardPublic] = useMutation(ToggleBoardPublicDocument);
  const [importFromPersonal, { loading: isTransferring }] = useMutation(
    ImportFromPersonalBoardDocument,
  );
  const [clearBoard, { loading: isClearing }] = useMutation(ClearBoardDocument);
  const [linkFokeraToTicket] = useMutation(LinkFokeraToTicketDocument);

  const selectedCard = useMemo((): CanvasElement | null => {
    if (selectedIds.size !== 1) return null;
    return (
      visibleElements.find(
        (el) => selectedIds.has(el.id) && el.type === 'card',
      ) ?? null
    );
  }, [selectedIds, visibleElements]);

  const handleShareToggle = async (): Promise<void> => {
    try {
      const nextPublic = !boardData.isPublic;
      const res = await toggleBoardPublic({
        variables: { boardId: boardData.id, isPublic: nextPublic },
      });
      const token = res.data?.toggleBoardPublic?.shareToken;
      if (nextPublic && token && typeof window !== 'undefined') {
        await navigator.clipboard.writeText(
          `${window.location.origin}/share/${token}`,
        );
        toast.success('Public share link copied to clipboard');
      } else {
        toast.success(
          nextPublic ? 'Board sharing enabled' : 'Board sharing disabled',
        );
      }
      await onRefreshBoard();
    } catch {
      toast.error('Failed to update board sharing settings');
    }
  };

  const handleExport = async (targetProjectId: string): Promise<void> => {
    const chosenIds = Array.from(selectedIds);
    try {
      await importFromPersonal({
        variables: {
          projectId: targetProjectId,
          fokeraIds: chosenIds.length > 0 ? chosenIds : undefined,
        },
      });
      store.deleteElements(
        chosenIds.length > 0 ? chosenIds : visibleElements.map((e) => e.id),
      );
      await onRefreshBoard();
      setExportOpen(false);
      toast.success('Exported items to team project board');
    } catch {
      toast.error('Failed to export items to team board');
    }
  };

  const handleImport = async (): Promise<void> => {
    if (!projectId) return;
    try {
      await importFromPersonal({ variables: { projectId } });
      await onRefreshBoard();
      toast.success('Imported items from your personal board');
    } catch {
      toast.error('Failed to import from personal board');
    }
  };

  const handleClear = async (): Promise<void> => {
    try {
      await clearBoard({ variables: { boardId: boardData.id } });
      store.deleteElements(visibleElements.map((e) => e.id));
      await onRefreshBoard();
      setClearOpen(false);
      toast.success('Board cleared');
    } catch {
      toast.error('Failed to clear board');
    }
  };

  const handleLinkTicket = async (ticketId: string): Promise<void> => {
    const metaId =
      typeof selectedCard?.meta?.fokeraId === 'string'
        ? selectedCard.meta.fokeraId
        : null;
    const matched = boardData.fokeras.find(
      (f) => f.elementId === selectedCard?.id || (metaId && f.id === metaId),
    );
    const fokeraId = matched?.id ?? metaId;
    if (!fokeraId) {
      toast.error('Please wait a moment for the Fokera card to finish saving');
      return;
    }
    try {
      await linkFokeraToTicket({ variables: { ticketId, fokeraId } });
      toast.success('Linked Fokera card to Kanban ticket');
      setTicketOpen(false);
    } catch {
      toast.error('Failed to link Fokera to ticket');
    }
  };

  const menuActions: readonly CanvasMenuActionItem[] = isReadOnly
    ? []
    : [
        ...(isPersonal
          ? [
              {
                id: 'export-to-team',
                label:
                  selectedIds.size > 0
                    ? `Export (${selectedIds.size}) to Team Board`
                    : 'Export to Team Board',
                disabled: visibleElements.length === 0,
                onSelect: () => setExportOpen(true),
              },
              {
                id: 'toggle-share',
                label: boardData.isPublic
                  ? 'Disable Public Share Link'
                  : 'Share Public Link',
                onSelect: () => void handleShareToggle(),
              },
            ]
          : []),
        ...(!isPersonal && projectId
          ? [
              {
                id: 'import-personal',
                label: 'Import from Personal Board',
                disabled: isTransferring,
                onSelect: () => void handleImport(),
              },
              ...(selectedCard
                ? [
                    {
                      id: 'link-ticket',
                      label: 'Link Fokera to Kanban Ticket',
                      onSelect: () => {
                        void onRefreshBoard();
                        setTicketOpen(true);
                      },
                    },
                  ]
                : []),
            ]
          : []),
        ...(visibleElements.length > 0
          ? [
              {
                id: 'export-svg',
                label:
                  selectedIds.size > 0
                    ? `Export Selection as SVG (${selectedIds.size})`
                    : 'Export Board as SVG',
                onSelect: handleDownloadSvg,
              },
              {
                id: 'export-json',
                label:
                  selectedIds.size > 0
                    ? `Export Selection as JSON (${selectedIds.size})`
                    : 'Export Board as JSON',
                onSelect: handleDownloadJson,
              },
            ]
          : []),
        {
          id: 'import-json',
          label: 'Import Scene from JSON...',
          onSelect: () => fileInputRef.current?.click(),
        },
        ...(visibleElements.length > 0
          ? [
              {
                id: 'clear-board',
                label: 'Clear Board',
                destructive: true,
                onSelect: () => setClearOpen(true),
              },
            ]
          : []),
      ];

  const dialogs = (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-label="Import canvas scene JSON file"
        onChange={(e) => void handleImportJsonChange(e)}
      />
      <ConfirmationDialog
        isOpen={clearOpen}
        onClose={() => setClearOpen(false)}
        title="Clear Thoughts Board"
        description="Are you sure you want to clear all elements from this board? This action cannot be undone."
        confirmText="Clear Board"
        isLoading={isClearing}
        variant="destructive"
        onConfirm={() => void handleClear()}
      />
      <ExportToTeamDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        workspaceId={workspaceId || ''}
        selectedCount={selectedIds.size}
        isTransferring={isTransferring}
        onSelectProject={handleExport}
      />
      <LinkFokeraTicketDialog
        open={ticketOpen}
        onOpenChange={setTicketOpen}
        projectId={projectId || ''}
        onSelectTicket={handleLinkTicket}
      />
    </>
  );

  return { menuActions, dialogs };
}

export function BoardStatusPill(props: {
  readonly store: SceneStore;
  readonly theme: CanvasTheme;
  readonly camera: Camera;
  readonly visibleCount: number;
  readonly isReadOnly: boolean;
  readonly syncState: 'idle' | 'syncing' | 'error';
  readonly collaboratorsCount?: number;
}): React.ReactElement {
  const {
    store,
    theme,
    camera,
    visibleCount,
    isReadOnly,
    syncState,
    collaboratorsCount = 0,
  } = props;
  return (
    <div
      style={{
        background:
          theme === 'dark'
            ? 'rgba(28, 27, 33, 0.88)'
            : 'rgba(255, 255, 255, 0.94)',
        color: theme === 'dark' ? '#d8d8d8' : '#334155',
        borderColor:
          theme === 'dark'
            ? 'rgba(97, 85, 245, 0.24)'
            : 'rgba(15, 14, 19, 0.12)',
      }}
      className="pointer-events-auto absolute bottom-4 left-4 z-20 flex items-stretch divide-x divide-primary/20 rounded-[10px] border font-mono text-xs shadow-lg backdrop-blur-md"
    >
      <button
        type="button"
        onClick={() =>
          store.setCamera({
            ...camera,
            zoom: Math.max(0.1, Number((camera.zoom - 0.1).toFixed(2))),
          })
        }
        className="cursor-pointer px-2.5 py-1.5 opacity-80 hover:opacity-100"
        aria-label="Zoom out"
      >
        -
      </button>
      <button
        type="button"
        onClick={() => store.setCamera({ scrollX: 0, scrollY: 0, zoom: 1 })}
        className="cursor-pointer px-2.5 py-1.5 opacity-80 hover:opacity-100"
        aria-label="Reset zoom"
      >
        {Math.round(camera.zoom * 100)}%
      </button>
      <button
        type="button"
        onClick={() =>
          store.setCamera({
            ...camera,
            zoom: Math.min(5, Number((camera.zoom + 0.1).toFixed(2))),
          })
        }
        className="cursor-pointer px-2.5 py-1.5 opacity-80 hover:opacity-100"
        aria-label="Zoom in"
      >
        +
      </button>
      <button
        type="button"
        onClick={(e) => {
          const surface = e.currentTarget.parentElement?.parentElement;
          const width =
            surface?.clientWidth ||
            (typeof window !== 'undefined' ? window.innerWidth : 1280);
          const height =
            surface?.clientHeight ||
            (typeof window !== 'undefined' ? window.innerHeight : 800);
          zoomStoreToFit(store, { width, height }, 'smart');
        }}
        className="flex cursor-pointer items-center px-2.5 py-1.5 opacity-80 hover:opacity-100"
        aria-label="Zoom to fit"
        title="Zoom to fit (Shift+1 all / Shift+2 selection)"
      >
        <Maximize2 className="h-3.5 w-3.5" />
      </button>
      <span className="flex items-center px-2.5 py-1.5">
        Items: {visibleCount}
      </span>
      {collaboratorsCount > 0 && (
        <span className="flex items-center px-2.5 py-1.5 text-emerald-400">
          Online: {collaboratorsCount + 1}
        </span>
      )}
      {!isReadOnly && (
        <span className="flex items-center px-2.5 py-1.5">
          {syncState === 'syncing'
            ? 'Saving...'
            : syncState === 'error'
              ? 'Sync error'
              : 'Saved'}
        </span>
      )}
    </div>
  );
}
