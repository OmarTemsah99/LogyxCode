'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Building2, Cloud, Loader2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useWorkspace } from '@/components/workspace-context';
import { useWorkspaceMode } from '@/hooks/use-workspace-mode';
import { authClient } from '@/lib/auth-client';
import { GetWorkspaceMembersDocument } from '@/src/gql/graphql';
import { useUIStore } from '@/store/useUIStore';

export interface WorkspaceTabProps {
  readonly isDesktop: boolean;
}

function formatRoleLabel(role: string): string {
  return role
    .split(/[_-\s]+/)
    .filter(Boolean)
    .map((part) => part[0]!.toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

export function WorkspaceTab({
  isDesktop,
}: WorkspaceTabProps): React.ReactElement {
  const { workspaceId, organizations, refreshOrganizations } = useWorkspace();
  const setSettingsSection = useUIStore((s) => s.setSettingsSection);
  const activeOrg = organizations.find((o) => o.id === workspaceId);

  const { isCollaborative } = useWorkspaceMode();

  const [nameDraft, setNameDraft] = useState(activeOrg?.name ?? '');
  const [savingName, setSavingName] = useState(false);

  useEffect(() => {
    setNameDraft(activeOrg?.name ?? '');
  }, [activeOrg?.name]);

  const { data: membersData, loading: membersLoading } = useQuery(
    GetWorkspaceMembersDocument,
    {
      variables: { workspaceId: workspaceId ?? '' },
      skip: !workspaceId || !isCollaborative,
    },
  );

  if (!activeOrg) {
    return (
      <div className="rounded-xl border border-border bg-card/50 p-6 text-center space-y-2 max-w-2xl">
        <Building2 className="h-5 w-5 mx-auto text-muted-foreground" />
        <p className="text-sm font-medium text-foreground">
          No active workspace selected
        </p>
        <p className="text-xs text-muted-foreground">
          Select or create a workspace from the sidebar switcher to manage it.
        </p>
      </div>
    );
  }

  const handleRename = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    const trimmed = nameDraft.trim();
    if (!trimmed || trimmed === activeOrg.name) return;

    setSavingName(true);
    try {
      const { error } = await authClient.organization.update({
        organizationId: activeOrg.id,
        data: { name: trimmed },
      });
      if (error) {
        toast.error(error.message || 'Failed to rename workspace');
        return;
      }
      await refreshOrganizations();
      toast.success('Workspace renamed');
    } catch {
      toast.error('Failed to rename workspace');
    } finally {
      setSavingName(false);
    }
  };

  const members = membersData?.workspaceMembers ?? [];

  return (
    <div className="space-y-6 max-w-2xl">
      <section className="rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 p-4 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Workspace Identity
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Update the visible name for{' '}
            <span className="font-medium text-foreground">
              {activeOrg.name}
            </span>
            .
          </p>
        </div>

        <form onSubmit={(e) => void handleRename(e)} className="space-y-1.5">
          <Label htmlFor="settings-workspace-name" className="text-xs">
            Workspace Name
          </Label>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <Input
              id="settings-workspace-name"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              className="h-9 flex-1 text-sm"
              required
            />
            <div className="flex items-center justify-end gap-2 shrink-0">
              {nameDraft !== activeOrg.name && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-9"
                  disabled={savingName}
                  onClick={() => setNameDraft(activeOrg.name)}
                >
                  Cancel
                </Button>
              )}
              <Button
                type="submit"
                variant="solid"
                size="sm"
                className="h-9"
                disabled={
                  savingName ||
                  !nameDraft.trim() ||
                  nameDraft.trim() === activeOrg.name
                }
              >
                {savingName && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Save Name</span>
              </Button>
            </div>
          </div>
        </form>
      </section>

      {isDesktop && !isCollaborative ? (
        <section className="rounded-xl border border-border/60 bg-muted/25 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Cloud
              className="h-4 w-4 text-muted-foreground"
              aria-hidden="true"
            />
            <span>Solo Local Workspace</span>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            This workspace runs entirely on your device. Team invites, shared
            boards, and role-based access unlock when you connect it to a local
            network (LAN) host, your own self-hosted server, or LogyxCode Cloud.
          </p>
          <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSettingsSection('sync')}
            >
              Configure Server &amp; Sync
            </Button>
          </div>
        </section>
      ) : (
        <section className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Members</span>
            </h3>
            <span className="text-[11px] text-muted-foreground">
              {members.length} total
            </span>
          </div>

          <div className="rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 divide-y divide-border/60 overflow-hidden">
            {membersLoading ? (
              <div className="flex items-center justify-center p-8">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : members.length === 0 ? (
              <p className="p-6 text-center text-xs text-muted-foreground">
                No workspace members found.
              </p>
            ) : (
              members.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {member.user?.name || member.email || member.userId}
                    </p>
                    {member.email && (
                      <p className="truncate text-xs text-muted-foreground">
                        {member.email}
                      </p>
                    )}
                  </div>
                  <Badge
                    variant="outline"
                    className="font-mono text-[10px] shrink-0"
                  >
                    {formatRoleLabel(member.role)}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
}
