'use client';

import { Fragment, useEffect, useState } from 'react';
import { Download, Loader2, SidebarIcon, Search, X } from 'lucide-react';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { useSidebar } from '@/components/ui/sidebar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Kbd } from '@/components/ui/kbd';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@apollo/client/react';
import {
  GetMyProjectsDocument,
  GetMyFoldersDocument,
  GetMyDocumentsDocument,
} from '@/src/gql/graphql';
import { useActiveDocumentStore } from '@/store/useActiveDocumentStore';
import { useDesktopUpdateStore } from '@/store/useDesktopUpdateStore';
import { useUIStore } from '@/store/useUIStore';
import { isTauriRuntime } from '@/lib/desktop-runtime';
import { ModeToggle } from '../ui/ModeToggle';
import { useWorkspace } from '@/components/workspace-context';
import { NotificationsDropdown } from '@/components/notifications-dropdown';
import { usePlatformShortcuts } from '@/hooks/use-platform';
import { useWorkspaceMode } from '@/hooks/use-workspace-mode';
import { PluginSlotActions } from '@/components/plugins/PluginSlotActions';

const VIEW_LABEL_MAP: Record<string, string> = {
  graph: 'Knowledge Graph',
  thoughts: 'Team Thoughts',
  'personal-thoughts': 'Personal Thoughts',
  'shared-thoughts': 'Shared Board',
  kanban: 'Kanban Board',
  attachments: 'Attachments',
  trash: 'Trash Bin',
};

export function SiteHeader() {
  const { toggleSidebar } = useSidebar();
  const router = useRouter();
  const { modKey } = usePlatformShortcuts();
  const { isCollaborative } = useWorkspaceMode();
  const searchParams = useSearchParams();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDesktop = mounted && isTauriRuntime();
  const updateStatus = useDesktopUpdateStore((s) => s.status);
  const updateVersion = useDesktopUpdateStore((s) => s.updateInfo?.version ?? null);
  const updatePercent = useDesktopUpdateStore((s) => s.progress?.percent ?? null);

  const currentProjectId = searchParams.get('projectId');
  const { workspaceId } = useWorkspace();
  const currentFolderId = searchParams.get('folderId');
  const urlDocumentId = searchParams.get('documentId');
  const splitDocumentId = searchParams.get('splitDocumentId');
  const currentView = searchParams.get('view');
  const activeViewLabel =
    currentView === 'thoughts'
      ? isCollaborative
        ? 'Team Thoughts'
        : 'Project Thoughts'
      : currentView
        ? VIEW_LABEL_MAP[currentView]
        : undefined;
  const activeDocumentId = useActiveDocumentStore((s) => s.activeDocumentId);

  const handleCloseView = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('view');
    params.delete('token');
    router.push(`?${params.toString()}`);
  };

  let currentDocumentId = urlDocumentId;
  if (
    activeDocumentId === urlDocumentId ||
    activeDocumentId === splitDocumentId
  ) {
    currentDocumentId = activeDocumentId;
  }

  const { data: projectsData } = useQuery(GetMyProjectsDocument, {
    variables: { workspaceId: workspaceId ?? '' },
    skip: !workspaceId,
  });

  const { data: foldersData } = useQuery(GetMyFoldersDocument, {
    variables: { projectId: currentProjectId ?? '' },
    skip: !currentProjectId,
  });

  const { data: documentsData } = useQuery(GetMyDocumentsDocument, {
    variables: { workspaceId: workspaceId ?? '', projectId: currentProjectId },
    skip: !currentProjectId || !workspaceId,
  });

  const projects = projectsData?.myProjects ?? [];
  const folders = foldersData?.myFolders ?? [];
  const documents = documentsData?.myDocuments ?? [];

  const currentProject = projects.find((p) => p.id === currentProjectId);
  const currentDocument = documents.find((d) => d.id === currentDocumentId);

  // Walk up the folder tree to build ancestry: [root, ..., immediate parent]
  const getFolderPath = (
    folderId: string | null | undefined,
  ): typeof folders => {
    if (!folderId) return [];
    const path: typeof folders = [];
    let current = folders.find((f) => f.id === folderId);
    while (current) {
      path.unshift(current);
      current = current.parentId
        ? folders.find((f) => f.id === current!.parentId)
        : undefined;
    }
    return path;
  };

  // The folder context: either explicit folderId param, or the document's folderId
  const contextFolderId = currentFolderId ?? currentDocument?.folderId;
  const folderPath = getFolderPath(contextFolderId);

  // Build breadcrumb segments: [project, ...folders, doc?]
  const segments: { label: string; key: string }[] = [];

  if (currentProject) {
    segments.push({ label: currentProject.name, key: 'project' });
  }

  if (!activeViewLabel) {
    folderPath.forEach((folder) => {
      segments.push({ label: folder.name, key: folder.id });
    });

    if (currentDocument) {
      segments.push({ label: currentDocument.name ?? 'Untitled', key: 'doc' });
    }
  }

  return (
    <header className="bg-background sticky top-0 z-50 flex w-full items-center border-b">
      <div className="flex h-(--header-height) w-full min-w-0 flex-nowrap items-center gap-2 px-4">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              className="shrink-0"
              variant="ghost"
              size="icon-sm"
              data-testid="header-toggle-sidebar"
              onClick={toggleSidebar}
              aria-label="Toggle Sidebar"
            >
              <SidebarIcon className="h-4 w-4" aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent
            side="bottom"
            sideOffset={6}
            className="flex items-center gap-2"
          >
            Toggle Sidebar
            <div className="flex items-center gap-1">
              <Kbd>{modKey}</Kbd>
              <Kbd>B</Kbd>
            </div>
          </TooltipContent>
        </Tooltip>
        <Separator orientation="vertical" className="mr-1 h-4 shrink-0" />
        <div className="flex min-w-0 flex-1 flex-nowrap items-center justify-between gap-2">
          <Breadcrumb className="min-w-0 flex-1">
            <BreadcrumbList className="min-w-0 flex-nowrap overflow-hidden">
              {segments.map((seg, i) => {
                const isLast = i === segments.length - 1;
                const hideOnMobile = Boolean(activeViewLabel) || !isLast;
                return (
                  <Fragment key={seg.key}>
                    <BreadcrumbItem
                      className={
                        hideOnMobile
                          ? 'hidden min-w-0 sm:inline-flex'
                          : 'min-w-0'
                      }
                    >
                      {activeViewLabel ? (
                        <button
                          type="button"
                          onClick={handleCloseView}
                          className="truncate text-muted-foreground hover:text-foreground font-normal transition-colors cursor-pointer"
                        >
                          {seg.label}
                        </button>
                      ) : (
                        <BreadcrumbPage className="truncate">
                          {seg.label}
                        </BreadcrumbPage>
                      )}
                    </BreadcrumbItem>
                    {(!isLast || activeViewLabel) && (
                      <BreadcrumbSeparator
                        className={
                          hideOnMobile ? 'hidden sm:list-item' : undefined
                        }
                      >
                        /
                      </BreadcrumbSeparator>
                    )}
                  </Fragment>
                );
              })}
              {activeViewLabel && (
                <BreadcrumbItem className="min-w-0">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        data-testid="header-close-view"
                        onClick={handleCloseView}
                        aria-label={`Close ${activeViewLabel} and return to document`}
                        className="text-foreground hover:text-muted-foreground inline-flex min-w-0 max-w-full items-center gap-1.5 font-normal transition-colors cursor-pointer"
                      >
                        <span className="truncate">{activeViewLabel}</span>
                        <X
                          className="h-3.5 w-3.5 shrink-0 text-muted-foreground hover:text-foreground transition-colors"
                          aria-hidden="true"
                        />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" sideOffset={6}>
                      Return to document view
                    </TooltipContent>
                  </Tooltip>
                </BreadcrumbItem>
              )}
              {segments.length === 0 && !activeViewLabel && (
                <BreadcrumbItem className="min-w-0">
                  <BreadcrumbPage className="truncate text-muted-foreground">
                    Select a project
                  </BreadcrumbPage>
                </BreadcrumbItem>
              )}
            </BreadcrumbList>
          </Breadcrumb>
          <div className="flex shrink-0 flex-nowrap items-center gap-1">
            <PluginSlotActions
              slot="workspace-header"
              projectId={currentProjectId}
              documentId={currentDocumentId}
              compact
            />
            <Separator
              orientation="vertical"
              decorative={false}
              className="mx-1 h-4"
            />
            <div
              role="group"
              aria-label="Workspace actions"
              className="flex shrink-0 flex-nowrap items-center gap-1"
            >
              {isDesktop &&
                (updateStatus === 'available' ||
                  updateStatus === 'installing') && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-testid="header-update-pill"
                        onClick={() => useUIStore.getState().openSettings('updates')}
                        className="h-7 gap-1.5 border-primary/40 bg-primary/10 px-2.5 text-xs font-medium text-primary hover:bg-primary/15"
                      >
                        {updateStatus === 'installing' ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                            <span className="tabular-nums">
                              Updating {updatePercent ?? 0}%
                            </span>
                          </>
                        ) : (
                          <>
                            <Download className="h-3 w-3" aria-hidden="true" />
                            <span>
                              Update{updateVersion ? ` v${updateVersion}` : ''}
                            </span>
                          </>
                        )}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" sideOffset={6}>
                      Open Updates &amp; About
                    </TooltipContent>
                  </Tooltip>
                )}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    data-testid="header-search-button"
                    className="text-muted-foreground hover:text-foreground"
                    onClick={() => useUIStore.getState().setIsSearchOpen(true)}
                    aria-label="Search Documents"
                  >
                    <Search className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent
                  side="bottom"
                  sideOffset={6}
                  className="flex items-center gap-2"
                >
                  Search
                  <div className="flex items-center gap-1">
                    <Kbd>{modKey}</Kbd>
                    <Kbd>P</Kbd>
                  </div>
                </TooltipContent>
              </Tooltip>
              <NotificationsDropdown />
              <ModeToggle />
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
