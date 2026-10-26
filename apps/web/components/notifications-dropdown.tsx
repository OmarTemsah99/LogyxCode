'use client';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useWorkspace } from '@/components/workspace-context';
import { authClient, useSession } from '@/lib/auth-client';
import {
  MarkAllNotificationsAsReadDocument,
  MarkNotificationAsReadDocument,
} from '@/src/gql/graphql';
import { useNotificationStore } from '@/store/useNotificationStore';
import { useMutation } from '@apollo/client/react';
import { Bell, Building2, Check, Loader2, X } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { Badge } from './ui/badge';

type InvitationResponse = {
  invitation?: { id: string; role: string; status: string };
  organization?: { id: string; name: string };
  id?: string;
  status?: string;
  role?: string;
  organizationName?: string;
  organizationId?: string;
};

export function NotificationsDropdown() {
  const { data: session } = useSession();
  const { refreshOrganizations, setWorkspaceId } = useWorkspace();
  const events = useNotificationStore((state) => state.events);
  const markAsRead = useNotificationStore((state) => state.markAsRead);
  const markAllAsRead = useNotificationStore((state) => state.markAllAsRead);
  const invitationRefreshTick = useNotificationStore(
    (state) => state.invitationRefreshTick,
  );

  const [markRead] = useMutation(MarkNotificationAsReadDocument);
  const [markAllRead, { loading: isMarkingAllRead }] = useMutation(MarkAllNotificationsAsReadDocument);
  const [invitations, setInvitations] = React.useState<InvitationResponse[]>(
    [],
  );
  const [loading, setLoading] = React.useState(true);
  const [actionLoadingId, setActionLoadingId] = React.useState<string | null>(
    null,
  );

  const unreadEvents = events.filter(
    (e) => !e.read && e.type !== 'INVITATION',
  );

  const fetchInvitations = React.useCallback(async () => {
    if (!session?.user?.id) {
      setInvitations([]);
      setLoading(false);
      return;
    }
    try {
      const { data, error } =
        await authClient.organization.listUserInvitations();
      if (!error && data) {
        const pending = data.filter((item: unknown) => {
          const i = item as InvitationResponse;
          return (i.invitation?.status || i.status) === 'pending';
        });
        setInvitations(pending as InvitationResponse[]);
      }
    } catch (err) {
      console.error('Failed to fetch invitations:', err);
    } finally {
      setLoading(false);
    }
  }, [session?.user?.id]);

  React.useEffect(() => {
    void fetchInvitations();
  }, [fetchInvitations, invitationRefreshTick]);

  const handleAccept = async (e: React.MouseEvent, invitationId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setActionLoadingId(invitationId);
    try {
      const { data, error } = await authClient.organization.acceptInvitation({
        invitationId,
      });
      if (error) {
        toast.error(error.message || 'Failed to accept invitation');
      } else {
        toast.success('Invitation accepted!');
        await refreshOrganizations();
        const targetOrgId =
          (data as Record<string, unknown>)?.organizationId ||
          (
            (data as Record<string, unknown>)?.organization as Record<
              string,
              unknown
            >
          )?.id;
        if (typeof targetOrgId === 'string') setWorkspaceId(targetOrgId);
        await fetchInvitations();
      }
    } catch {
      toast.error('An unexpected error occurred');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleReject = async (e: React.MouseEvent, invitationId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setActionLoadingId(invitationId);
    try {
      const { error } = await authClient.organization.rejectInvitation({
        invitationId,
      });
      if (error) {
        toast.error(error.message || 'Failed to reject invitation');
      } else {
        toast.success('Invitation rejected');
        await fetchInvitations();
      }
    } catch {
      toast.error('An unexpected error occurred');
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open) {
          void fetchInvitations();
        }
      }}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="relative rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
              aria-label="Open notifications"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {(invitations.length > 0 || unreadEvents.length > 0) && (
                <span className="absolute top-1 right-1 flex h-1.5 w-1.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-red-500" />
                </span>
              )}
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>Notifications</TooltipContent>
      </Tooltip>

      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-96 p-0 overflow-hidden rounded-xl border border-border/60 shadow-lg"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-3 border-b border-border/60">
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="h-[15px] w-[15px] text-foreground shrink-0" />
            <span className="text-[13px] font-medium">Notifications</span>
            {invitations.length + unreadEvents.length > 0 && (
              <Badge variant="outline">
                {invitations.length + unreadEvents.length} active
              </Badge>
            )}
          </div>

          {unreadEvents.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-[11px] font-medium shrink-0"
              disabled={isMarkingAllRead}
              onClick={async () => {
                if (session?.user?.id) {
                  try {
                    await markAllRead({ variables: { userId: session.user.id } });
                    markAllAsRead();
                    toast.success('All notifications marked as read');
                  } catch {
                    toast.error('Failed to mark all as read');
                  }
                }
              }}
            >
              {isMarkingAllRead ? (
                <>
                  <Loader2 className="mr-1.5 h-3 w-3 animate-spin" aria-hidden="true" />
                  Marking read...
                </>
              ) : (
                'Mark all read'
              )}
            </Button>
          )}
        </div>

        {/* Body */}
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        ) : invitations.length === 0 && unreadEvents.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-8 px-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted">
              <Bell className="h-4 w-4 text-muted-foreground" />
            </div>
            <p className="text-sm text-muted-foreground text-center">
              No pending notifications
            </p>
          </div>
        ) : (
          <div className="max-h-96 overflow-y-auto divide-y divide-border/50">
            {unreadEvents.map((event) => (
              <div
                key={event.id}
                className="relative group/event p-4 transition-all hover:bg-white/3 border-b border-white/5 last:border-0 bg-white/5"
                onClick={async () => {
                  await markRead({ variables: { id: event.id } });
                  markAsRead(event.id);
                }}
              >
                <div className="flex items-start gap-3">
                  <div className="flex-1 flex flex-col gap-1.5">
                    {/* Format: User A {action} {Title} */}
                    <p className="text-[13px] leading-snug">
                      <span className="font-semibold ">{event.actorName}</span>{' '}
                      <span className="text-muted-foreground">
                        {event.message ||
                          `${event.action || 'performed an action'} ${event.ticketTitle || event.docName || 'Untitled Item'}`}
                      </span>
                    </p>

                    <div className="flex items-center gap-2">
                      {/* Badge + Priority */}
                      <span
                        className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[9px] font-bold border shadow-sm ${
                          event.type.includes('DOC')
                            ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20'
                            : event.type.includes('BOARD') ||
                                event.type.includes('FOKERA')
                              ? 'bg-primary/10 text-primary border-primary/20'
                              : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                        }`}
                      >
                        {event.type.includes('DOC')
                          ? 'document'
                          : event.type.includes('BOARD') ||
                              event.type.includes('FOKERA')
                            ? 'thoughtsBoard'
                            : 'kanban'}
                        {event.priority && (
                          <>
                            <span className="mx-1 h-2 w-px bg-white/20" />
                            <span
                              className={
                                event.priority === 'URGENT'
                                  ? 'text-red-400'
                                  : event.priority === 'HIGH'
                                    ? 'text-orange-400'
                                    : 'text-muted-foreground'
                              }
                            >
                              {event.priority}
                            </span>
                          </>
                        )}
                      </span>

                      <span className="h-1 w-1 rounded-full bg-white/10" />

                      <time className="text-[10px] font-medium text-muted-foreground/40 tabular-nums">
                        {new Date(event.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: false,
                        })}
                      </time>
                    </div>
                  </div>

                  {!event.read && (
                    <Button
                      variant={'light'}
                      size="icon"
                      className="h-7 w-7 rounded-full text-green-400 bg-green-500/10 hover:bg-green-500/20!"
                      aria-label="Mark notification as read"
                      onClick={async (e) => {
                        e.stopPropagation();
                        await markRead({ variables: { id: event.id } });
                        markAsRead(event.id);
                      }}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  )}
                  {event.read && (
                    <div className="h-7 w-7 flex items-center justify-center shrink-0">
                      <div className="h-1.5 w-1.5 rounded-full bg-white/10" />
                    </div>
                  )}
                </div>
              </div>
            ))}

            {/* Invitations */}
            {invitations.map((item) => {
              const inv = (item.invitation || item) as {
                id: string;
                role: string;
              };
              const org = (item.organization || {
                name: item.organizationName || 'A Workspace',
              }) as { name: string };
              const isLoading = actionLoadingId === inv.id;

              return (
                <div key={inv.id} className="p-3 flex flex-col gap-3">
                  {/* Workspace info */}
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background">
                      <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-sm font-medium leading-none truncate">
                        {org.name}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Invited as{' '}
                        <span className="font-medium text-foreground/70 capitalize">
                          {inv.role}
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* Action buttons — constrained to full width of the card */}
                  <div className="grid grid-cols-2 gap-2 w-full">
                    <Button
                      size="sm"
                      className="h-7 text-xs w-full"
                      onClick={(e) => handleAccept(e, inv.id)}
                      disabled={isLoading}
                    >
                      {isLoading ? (
                        <Loader2
                          className="h-3 w-3 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <>
                          <Check
                            className="h-3 w-3 mr-1.5"
                            aria-hidden="true"
                          />
                          Accept
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs w-full"
                      onClick={(e) => handleReject(e, inv.id)}
                      disabled={isLoading}
                    >
                      {isLoading ? (
                        <Loader2
                          className="h-3 w-3 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <>
                          <X className="h-3 w-3 mr-1.5" aria-hidden="true" />
                          Decline
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
