'use client';

import * as React from 'react';
import { toast } from 'sonner';
import { useQuery, useMutation } from '@apollo/client/react';
import {
  Loader2,
  Mail,
  ShieldAlert,
  MoreHorizontal,
  UserMinus,
} from 'lucide-react';

import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useWorkspace } from '@/components/workspace-context';
import { useWorkspaceMode } from '@/hooks/use-workspace-mode';
import { authClient, useSession } from '@/lib/auth-client';
import { GetWorkspaceMembersDocument } from '@/src/gql/graphql';
import { graphql } from '@/src/gql';

const DELETE_WORKSPACE_MUTATION = graphql(`
  mutation DeleteOrganization($workspaceId: String!) {
    deleteOrganization(workspaceId: $workspaceId) {
      id
    }
  }
`);
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DeleteModal } from '@/components/delete-modal';

export function WorkspaceSettingsModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { workspaceId, organizations } = useWorkspace();
  const { isDesktop, isCollaborative, cloudUserId } = useWorkspaceMode();
  const [inviteEmail, setInviteEmail] = React.useState('');
  const [inviteRole, setInviteRole] = React.useState('member');
  const [isInviting, setIsInviting] = React.useState(false);
  const [updateName, setUpdateName] = React.useState('');
  const [isUpdatingOrg, setIsUpdatingOrg] = React.useState(false);
  const [memberToRemove, setMemberToRemove] = React.useState<{
    id: string;
    email: string;
  } | null>(null);
  const [isRemoving, setIsRemoving] = React.useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);

  const [deleteWorkspace, { loading: isDeletingOrg }] = useMutation(
    DELETE_WORKSPACE_MUTATION,
  );

  const { data: session } = useSession();

  const activeOrg = organizations.find((o) => o.id === workspaceId);
  const activeOrgId = activeOrg?.id;
  const activeOrgName = activeOrg?.name;

  const {
    data: membersData,
    loading: membersLoading,
    refetch: refetchMembers,
  } = useQuery(GetWorkspaceMembersDocument, {
    variables: { workspaceId: workspaceId ?? '' },
    skip: !workspaceId || !open || !isCollaborative,
  });

  const currentMember = React.useMemo(() => {
    const sessionUserId = session?.user?.id;
    const effectiveUserId =
      isDesktop && cloudUserId ? cloudUserId : sessionUserId;
    if ((!effectiveUserId && !sessionUserId) || !membersData?.workspaceMembers)
      return null;
    return membersData.workspaceMembers.find(
      (m) =>
        (effectiveUserId && m.userId === effectiveUserId) ||
        (sessionUserId && m.userId === sessionUserId),
    );
  }, [session, isDesktop, cloudUserId, membersData]);

  const isOwner = currentMember?.role === 'owner';
  const isAdmin = currentMember?.role === 'admin';
  const canManageWorkspace = isOwner || isAdmin;

  React.useEffect(() => {
    if (open && activeOrgId !== undefined && activeOrgName !== undefined) {
      setUpdateName(activeOrgName);
    }
  }, [open, activeOrgId, activeOrgName]);

  React.useEffect(() => {
    setInviteEmail('');
  }, [activeOrgId]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail || !workspaceId) return;

    setIsInviting(true);
    const { error } = await authClient.organization.inviteMember({
      email: inviteEmail,
      role: inviteRole as unknown as 'member' | 'admin' | 'owner',
      organizationId: workspaceId,
    });

    setIsInviting(false);

    if (error) {
      toast.error(error.message || 'Failed to send invite');
    } else {
      toast.success('Invitation sent successfully');
      setInviteEmail('');
      refetchMembers();
    }
  };

  const handleUpdateRole = async (memberId: string, newRole: string) => {
    if (!workspaceId) return;
    const toastId = toast.loading('Updating role...');
    const { error } = await authClient.organization.updateMemberRole({
      memberId,
      role: newRole as unknown as 'member' | 'admin' | 'owner',
      organizationId: workspaceId,
    });

    if (error) {
      toast.error(error.message || 'Failed to update role', { id: toastId });
    } else {
      toast.success('Role updated', { id: toastId });
      refetchMembers();
    }
  };

  const handleRemoveMemberConfirm = async () => {
    if (!workspaceId || !memberToRemove) return;
    setIsRemoving(true);
    const toastId = toast.loading('Removing member...');
    const { error } = await authClient.organization.removeMember({
      memberIdOrEmail: memberToRemove.id,
      organizationId: workspaceId,
    });

    setIsRemoving(false);
    setMemberToRemove(null);

    if (error) {
      toast.error(error.message || 'Failed to remove member', { id: toastId });
    } else {
      toast.success('Member removed', { id: toastId });
      refetchMembers();
    }
  };

  const handleUpdateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = updateName.trim();
    if (!workspaceId || !trimmedName || trimmedName === activeOrg?.name) return;

    setIsUpdatingOrg(true);
    const { error } = await authClient.organization.update({
      organizationId: workspaceId,
      data: {
        name: trimmedName,
      },
    });
    setIsUpdatingOrg(false);

    if (error) {
      toast.error(error.message || 'Failed to update workspace');
    } else {
      toast.success('Workspace updated successfully');
      // A full reload or context update would be needed to reflect name change globally immediately
      window.location.reload();
    }
  };

  const handleDeleteWorkspace = async () => {
    if (!workspaceId) return;
    try {
      await deleteWorkspace({
        variables: { workspaceId },
      });
      toast.success('Workspace deleted successfully');
      setDeleteConfirmOpen(false);
      onOpenChange(false);
      localStorage.removeItem('logyxcode_active_workspace');
      window.location.href = '/';
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to delete workspace';
      toast.error(message);
    }
  };

  if (!activeOrg) return null;

  const members = membersData?.workspaceMembers ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            Workspace Settings
          </DialogTitle>
          <DialogDescription>
            Manage your workspace details, members, and access control.
          </DialogDescription>
        </DialogHeader>

        <Tabs
          key={isCollaborative ? 'collaborative' : 'solo'}
          defaultValue={isCollaborative ? 'members' : 'general'}
          className="w-full flex flex-col flex-1 min-h-0 mt-2"
        >
          {isCollaborative && (
            <TabsList className="grid w-full grid-cols-2 sm:max-w-100 shrink-0">
              <TabsTrigger value="members">Members</TabsTrigger>
              <TabsTrigger value="general">General</TabsTrigger>
            </TabsList>
          )}

          <DialogBody className="mt-4">
            {isCollaborative && (
              <TabsContent value="members" className="mt-0 space-y-6">
              {/* Invite Form (Owner & Admin only) */}
              {canManageWorkspace && (
                <div className="bg-muted/50 p-4 rounded-lg border">
                  <label
                    htmlFor="invite-email"
                    className="block text-sm font-medium mb-3"
                  >
                    Invite New Member{' '}
                    <span className="text-red-500" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <form
                    onSubmit={handleInvite}
                    className="flex flex-col sm:flex-row gap-3"
                  >
                    <div className="relative flex-1 min-w-0">
                      <Mail
                        className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <Input
                        id="invite-email"
                        type="email"
                        placeholder="email@example.com"
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        className="pl-9"
                        required
                        aria-label="Invite email address"
                      />
                    </div>
                    <Select value={inviteRole} onValueChange={setInviteRole}>
                      <SelectTrigger
                        className="w-full sm:w-32 shrink-0"
                        aria-label="Role for invite"
                      >
                        <SelectValue placeholder="Role" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="viewer">Viewer</SelectItem>
                        <SelectItem value="member">Member</SelectItem>
                        <SelectItem value="admin">Admin</SelectItem>
                        {isOwner && (
                          <SelectItem value="owner">Owner</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                    <Button
                      type="submit"
                      disabled={isInviting || !inviteEmail}
                      className="w-full sm:w-auto shrink-0"
                    >
                      {isInviting && (
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                      )}
                      {isInviting ? 'Inviting…' : 'Invite'}
                    </Button>
                  </form>
                </div>
              )}

              {/* Members List */}
              <div className="space-y-4">
                <h3 className="text-sm font-medium">Workspace Members</h3>
                {membersLoading ? (
                  <div className="flex items-center justify-center p-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : members.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No members found.
                  </p>
                ) : (
                  <div className="rounded-md border divide-y">
                    {members.map((member) => {
                      const isTargetOwner = member.role === 'owner';
                      const canModifyTarget =
                        canManageWorkspace && (!isTargetOwner || isOwner);

                      return (
                        <div
                          key={member.id}
                          className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex flex-col gap-1 min-w-0 flex-1">
                            {member.user?.name ? (
                              <>
                                <span className="text-sm font-medium truncate">
                                  {member.user.name}
                                </span>
                                <span className="text-xs text-muted-foreground wrap-anywhere">
                                  {member.email}
                                </span>
                              </>
                            ) : (
                              <span className="text-sm font-medium wrap-anywhere">
                                {member.email}
                              </span>
                            )}
                            <span className="text-xs text-muted-foreground tabular-nums">
                              Joined:{' '}
                              {new Date(member.createdAt).toLocaleString()}
                            </span>
                            {!canManageWorkspace && (
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-muted-foreground capitalize bg-muted px-2 py-0.5 rounded-md">
                                  {member.role}
                                </span>
                              </div>
                            )}
                          </div>

                          {canManageWorkspace && (
                            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                              <Select
                                value={member.role as string}
                                disabled={!canModifyTarget}
                                onValueChange={(val: string) =>
                                  handleUpdateRole(member.id, val)
                                }
                              >
                                <SelectTrigger
                                  className="w-28 h-8 text-xs shrink-0"
                                  aria-label={`Role for ${member.email}`}
                                >
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="viewer">Viewer</SelectItem>
                                  <SelectItem value="member">Member</SelectItem>
                                  <SelectItem value="admin">Admin</SelectItem>
                                  {(isOwner || isTargetOwner) && (
                                    <SelectItem
                                      value="owner"
                                      disabled={!isOwner}
                                    >
                                      Owner
                                    </SelectItem>
                                  )}
                                </SelectContent>
                              </Select>

                              {canModifyTarget && (
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 shrink-0"
                                      aria-label={`Actions for ${member.email}`}
                                    >
                                      <MoreHorizontal
                                        className="h-4 w-4"
                                        aria-hidden="true"
                                      />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem
                                      className="text-destructive focus:text-destructive gap-2"
                                      onClick={() =>
                                        setMemberToRemove({
                                          id: member.id,
                                          email: member.email || '',
                                        })
                                      }
                                    >
                                      <UserMinus
                                        className="h-4 w-4"
                                        aria-hidden="true"
                                      />
                                      Remove Member
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </TabsContent>
            )}

            <TabsContent value="general" className="mt-0 space-y-6">
              <div className="space-y-4 border p-4 rounded-lg">
                <div className="space-y-2">
                  <label
                    htmlFor="workspace-name"
                    className="text-sm font-medium"
                  >
                    Workspace Name{' '}
                    <span className="text-red-500" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <p className="text-xs text-muted-foreground">
                    This is your workspace&apos;s visible name across the app.
                  </p>
                </div>
                <form
                  onSubmit={handleUpdateOrg}
                  className="flex flex-col sm:flex-row gap-3 sm:max-w-sm"
                >
                  <Input
                    id="workspace-name"
                    value={updateName}
                    onChange={(e) => setUpdateName(e.target.value)}
                    placeholder="Workspace Name"
                    required
                    disabled={!canManageWorkspace}
                    aria-label="Workspace Name"
                    className="flex-1 min-w-0"
                  />
                  <Button
                    type="submit"
                    disabled={
                      !canManageWorkspace ||
                      isUpdatingOrg ||
                      !updateName.trim() ||
                      updateName.trim() === activeOrg.name
                    }
                    className="shrink-0"
                  >
                    {isUpdatingOrg && (
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                    )}
                    {isUpdatingOrg ? 'Saving…' : 'Save'}
                  </Button>
                </form>
              </div>

              <div className="space-y-4 border border-destructive/20 p-4 rounded-lg bg-destructive/5">
                <div className="flex items-start gap-3 text-destructive">
                  <ShieldAlert
                    className="h-5 w-5 mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="text-sm font-medium">Delete Workspace</h3>
                    <p className="text-xs opacity-90 mt-1">
                      Once you delete a workspace, there is no going back. All
                      projects, folders, documents, and data will be permanently
                      purged.
                    </p>
                  </div>
                </div>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      tabIndex={isOwner ? undefined : 0}
                      className={`ml-8 inline-flex ${isOwner ? '' : 'cursor-not-allowed'}`}
                    >
                      <Button
                        variant="destructive"
                        disabled={!isOwner}
                        onClick={() => setDeleteConfirmOpen(true)}
                        className={isOwner ? '' : 'pointer-events-none'}
                      >
                        Delete Workspace
                      </Button>
                    </span>
                  </TooltipTrigger>
                  {!isOwner && (
                    <TooltipContent>
                      <p>Only workspace owners can delete this workspace.</p>
                    </TooltipContent>
                  )}
                </Tooltip>
              </div>
            </TabsContent>
          </DialogBody>
        </Tabs>
      </DialogContent>

      <DeleteModal
        isOpen={!!memberToRemove}
        onClose={() => !isRemoving && setMemberToRemove(null)}
        onConfirm={handleRemoveMemberConfirm}
        itemName={memberToRemove?.email || ''}
        title="Remove Member"
        isLoading={isRemoving}
      />
      <DeleteModal
        isOpen={deleteConfirmOpen}
        onClose={() => !isDeletingOrg && setDeleteConfirmOpen(false)}
        onConfirm={handleDeleteWorkspace}
        itemName={activeOrg.name}
        title="Delete Workspace"
        isLoading={isDeletingOrg}
      />
    </Dialog>
  );
}
