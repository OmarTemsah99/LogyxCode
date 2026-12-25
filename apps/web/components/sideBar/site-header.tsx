'use client';

import { Fragment } from 'react';
import { SidebarIcon, Search, X } from 'lucide-react';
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
import { useUIStore } from '@/store/useUIStore';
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
  trash: 'Trash Bin',
};

export function SiteHeader() {
  const { toggleSidebar } = useSidebar();
  const router = useRouter();
  const { modKey } = usePlatformShortcuts();
  const { isCollaborative } = useWorkspaceMode();
  const searchParams = useSearchParams();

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

  folderPath.forEach((folder) => {
    segments.push({ label: folder.name, key: folder.id });
  });

  if (currentDocument) {
    segments.push({ label: currentDocument.name ?? 'Untitled', key: 'doc' });
  }

  return (
    <header className="bg-background sticky top-0 z-50 flex w-full items-center border-b">
      <div className="flex h-(--header-height) w-full items-center gap-2 px-4">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              className="h-8 w-8"
              variant="ghost"
              size="icon"
              data-testid="header-toggle-sidebar"
              onClick={toggleSidebar}
              aria-label="Toggle Sidebar"
            >
              <SidebarIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right" className="flex items-center gap-2">
            Toggle Sidebar
            <div className="flex items-center gap-1">
              <Kbd>{modKey}</Kbd>
              <Kbd>B</Kbd>
            </div>
          </TooltipContent>
        </Tooltip>
        <Separator orientation="vertical" className="mr-2 h-4" />
        <div className="flex items-center justify-between w-full">
          <Breadcrumb className="hidden sm:block">
            <BreadcrumbList>
              {segments.map((seg, i) => {
                const isLast = i === segments.length - 1;
                return (
                  <Fragment key={seg.key}>
                    <BreadcrumbItem>
                      {activeViewLabel ? (
                        <button
                          type="button"
                          onClick={handleCloseView}
                          className="text-muted-foreground hover:text-foreground font-normal transition-colors cursor-pointer"
                        >
                          {seg.label}
                        </button>
                      ) : (
                        <BreadcrumbPage>{seg.label}</BreadcrumbPage>
                      )}
                    </BreadcrumbItem>
                    {(!isLast || activeViewLabel) && (
                      <BreadcrumbSeparator>/</BreadcrumbSeparator>
                    )}
                  </Fragment>
                );
              })}
              {activeViewLabel && (
                <BreadcrumbItem>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        data-testid="header-close-view"
                        onClick={handleCloseView}
                        aria-label={`Close ${activeViewLabel} and return to document`}
                        className="text-foreground hover:text-muted-foreground inline-flex items-center gap-1.5 font-normal transition-colors cursor-pointer"
                      >
                        <span>{activeViewLabel}</span>
                        <X className="h-3.5 w-3.5 shrink-0 text-muted-foreground hover:text-foreground transition-colors" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">
                      Return to document view
                    </TooltipContent>
                  </Tooltip>
                </BreadcrumbItem>
              )}
              {segments.length === 0 && !activeViewLabel && (
                <BreadcrumbItem>
                  <BreadcrumbPage className="text-muted-foreground">
                    Select a project
                  </BreadcrumbPage>
                </BreadcrumbItem>
              )}
            </BreadcrumbList>
          </Breadcrumb>
          <div className="flex items-center gap-2">
            <PluginSlotActions
              slot="workspace-header"
              projectId={currentProjectId}
              documentId={currentDocumentId}
              compact
            />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  data-testid="header-search-button"
                  className="h-8 w-8 text-muted-foreground"
                  onClick={() => useUIStore.getState().setIsSearchOpen(true)}
                  aria-label="Search Documents"
                >
                  <Search className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-2">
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
    </header>
  );
}
