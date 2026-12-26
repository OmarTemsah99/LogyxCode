'use client';

import * as React from 'react';
import { BuildingIcon, Check, ChevronsUpDown, Plus } from 'lucide-react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { useWorkspace } from '@/components/workspace-context';
import { usePlatformShortcuts } from '@/hooks/use-platform';
import { useWorkspaceMode } from '@/hooks/use-workspace-mode';
import { useRouter } from 'next/navigation';
import { WorkspaceSettingsModal } from '../workspace-settings-modal';
import { CreateWorkspaceModal } from '../create-workspace-modal';
import { useNavigationStore } from '@/store/useNavigationStore';
import { useUIStore } from '@/store/useUIStore';

/**
 * WorkspaceSwitcher allows users to toggle between different organizations.
 * It integrates with `useNavigationStore` to remember and restore the
 * last active project/document for each workspace upon switching.
 */
export function WorkspaceSwitcher() {
  const { isMobile } = useSidebar();
  const { workspaceId, setWorkspaceId, organizations, loading } =
    useWorkspace();
  const { modKey, formatShortcut } = usePlatformShortcuts();
  const { isCollaborative } = useWorkspaceMode();
  const router = useRouter();
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [createOpen, setCreateOpen] = React.useState(false);
  const setActiveWorkspace = useNavigationStore((s) => s.setActiveWorkspace);
  const workspaceContexts = useNavigationStore((s) => s.workspaceContexts);
  const projectContexts = useNavigationStore((s) => s.projectContexts);

  if (loading) {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            size="lg"
            className="opacity-50 pointer-events-none"
          >
            <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
              <BuildingIcon className="w-4 h-4" />
            </div>
            <div className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-medium">Loading...</span>
              <span className="truncate text-xs">Workspaces</span>
            </div>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }

  const activeOrg =
    organizations.find((org) => org.id === workspaceId) ||
    organizations[0] ||
    null;

  const handleSwitchInfo = async (id: string) => {
    if (id === workspaceId) return;
    setWorkspaceId(id);
    setActiveWorkspace(id);

    // Look up remembered project for this workspace
    const targetProjectId = workspaceContexts[id]?.activeProjectId;
    const params = new URLSearchParams();

    if (targetProjectId) {
      params.set('projectId', targetProjectId);
      const projState = projectContexts[targetProjectId];
      if (projState?.activeDocumentId)
        params.set('documentId', projState.activeDocumentId);
      if (projState?.activeAttachmentId)
        params.set('attachmentId', projState.activeAttachmentId);
      if (projState?.splitDocumentId)
        params.set('splitDocumentId', projState.splitDocumentId);
      if (projState?.splitAttachmentId)
        params.set('splitAttachmentId', projState.splitAttachmentId);
    }

    router.push(`${window.location.pathname}?${params.toString()}`);
  };

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton
                size="lg"
                className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              >
                <div className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground overflow-hidden">
                  {activeOrg?.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeOrg.logo}
                      alt={activeOrg.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <BuildingIcon className="size-4" aria-hidden="true" />
                  )}
                </div>
                <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">
                    {activeOrg?.name ?? 'Select Workspace'}
                  </span>
                  <span className="truncate text-xs">
                    {activeOrg ? 'Workspace' : 'No workspace active'}
                  </span>
                </div>
                <ChevronsUpDown
                  className="ml-auto shrink-0"
                  aria-hidden="true"
                />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
              align="start"
              side={isMobile ? 'bottom' : 'right'}
              sideOffset={4}
            >
              <DropdownMenuLabel className="text-xs text-muted-foreground">
                Workspaces
              </DropdownMenuLabel>
              {organizations.map((org, index) => (
                <DropdownMenuItem
                  key={org.id}
                  onClick={() => handleSwitchInfo(org.id)}
                  className="gap-2 p-2"
                >
                  <div className="flex size-6 shrink-0 items-center justify-center rounded-sm border overflow-hidden">
                    {org.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={org.logo}
                        alt={org.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <BuildingIcon className="size-4" aria-hidden="true" />
                    )}
                  </div>
                  <span className="flex-1 min-w-0 truncate">{org.name}</span>
                  <DropdownMenuShortcut className="shrink-0">
                    {formatShortcut([modKey, String(index + 1)])}
                  </DropdownMenuShortcut>
                  {activeOrg && org.id === activeOrg.id && (
                    <Check
                      className="h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="gap-2 p-2 cursor-pointer disabled:opacity-50"
                onClick={() => {
                  if (!isCollaborative) {
                    useUIStore.getState().openSettings('workspace');
                    return;
                  }
                  setSettingsOpen(true);
                }}
                disabled={!activeOrg}
              >
                <div className="flex size-6 shrink-0 items-center justify-center rounded-md border bg-background">
                  <BuildingIcon className="size-4" aria-hidden="true" />
                </div>
                <div className="font-medium text-muted-foreground">
                  Workspace Settings
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="gap-2 p-2 cursor-pointer"
                onClick={() => setCreateOpen(true)}
              >
                <div className="flex size-6 shrink-0 items-center justify-center rounded-md border bg-background">
                  <Plus className="size-4" aria-hidden="true" />
                </div>
                <div className="font-medium text-muted-foreground">
                  Add workspace
                </div>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>

      <WorkspaceSettingsModal
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
      />
      <CreateWorkspaceModal open={createOpen} onOpenChange={setCreateOpen} />
    </>
  );
}
