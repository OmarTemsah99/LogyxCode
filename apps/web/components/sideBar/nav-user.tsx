'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronsUpDown,
  Crown,
  Download,
  ExternalLink,
  History,
  Home,
  Keyboard,
  LogOut,
  MessageSquare,
  Settings,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@apollo/client/react';

import { AvatarPickerDialog } from '@/components/mascot/AvatarPickerDialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useWorkspace } from '@/components/workspace-context';
import { usePlatformShortcuts } from '@/hooks/use-platform';
import { signOut, useSession } from '@/lib/auth-client';
import { isTauriRuntime } from '@/lib/desktop-runtime';
import {
  DOCS_PATHS,
  GITHUB_ISSUES_URL,
  openDocumentationLink,
  openExternalSupportUrl,
} from '@/lib/external-docs';
import { resolveUserAvatar } from '@/lib/mascot-avatars';
import { GetWorkspacePlanStatusDocument } from '@/src/gql/graphql';
import { useDesktopUpdateStore } from '@/store/useDesktopUpdateStore';
import { useUIStore } from '@/store/useUIStore';
import { VerificationNotice } from '../auth/verification-notice';

interface PlanDisplay {
  readonly shortBadge: string;
  readonly fullLabel: string;
  readonly isLocal: boolean;
  readonly isFounder: boolean;
}

function getPlanDisplay(plan: {
  tier: string;
  isFounderUnlimited: boolean;
  isTrialActive: boolean;
  trialDaysRemaining: number;
}): PlanDisplay {
  if (plan.tier === 'LOCAL_UNLIMITED') {
    return {
      shortBadge: 'Local',
      fullLabel: 'Local Unlimited · Free Forever',
      isLocal: true,
      isFounder: false,
    };
  }
  if (plan.isFounderUnlimited) {
    return {
      shortBadge: 'Founder',
      fullLabel: 'Founder Unlimited',
      isLocal: false,
      isFounder: true,
    };
  }
  if (plan.isTrialActive) {
    return {
      shortBadge: `Trial · ${plan.trialDaysRemaining}d`,
      fullLabel: `Pro Trial · ${plan.trialDaysRemaining}d left`,
      isLocal: false,
      isFounder: false,
    };
  }
  const fullLabel =
    plan.tier === 'PRO' || plan.tier === 'TEAM'
      ? `${plan.tier} Plan`
      : 'Free Plan · Upgrade';
  return {
    shortBadge: plan.tier,
    fullLabel,
    isLocal: false,
    isFounder: false,
  };
}

function getUserInitials(name: string, email: string): string {
  const source = name.trim() || email.trim();
  if (!source) return '';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function NavUser({
  user,
  isLoading = false,
}: {
  user: {
    name: string;
    email: string;
    avatar: string;
  };
  isLoading?: boolean;
}): React.ReactElement {
  const { isMobile } = useSidebar();
  const [optimisticAvatar, setOptimisticAvatar] = useState<string | null>(null);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState<boolean>(false);
  const [mounted, setMounted] = useState<boolean>(false);
  const { data: session } = useSession();
  const { workspaceId } = useWorkspace();
  const { modKey, formatShortcut } = usePlatformShortcuts();
  const router = useRouter();

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDesktop = mounted && isTauriRuntime();
  const isUnverified = !isDesktop && Boolean(session?.user && !session.user.emailVerified);
  const updateStatus = useDesktopUpdateStore((s) => s.status);
  const updateVersion = useDesktopUpdateStore((s) => s.updateInfo?.version ?? null);
  const hasAvailableUpdate = isDesktop && updateStatus === 'available';

  const { data: planData } = useQuery(GetWorkspacePlanStatusDocument, {
    variables: { workspaceId: workspaceId ?? '' },
    skip: !workspaceId,
    fetchPolicy: 'cache-first',
  });
  const plan = planData?.workspacePlanStatus;
  const planDisplay = plan ? getPlanDisplay(plan) : null;

  const currentAvatar = resolveUserAvatar(
    optimisticAvatar || session?.user?.image || user.avatar,
    session?.user?.id || user.email || user.name,
  );
  const initials = getUserInitials(user.name, user.email);

  const openSettings = (
    section?: 'account' | 'shortcuts' | 'plan' | 'updates',
  ): void => {
    useUIStore.getState().openSettings(section);
  };

  if (isLoading) {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton size="lg" type="button" disabled aria-busy="true">
            <Skeleton className="h-8 w-8 shrink-0 rounded-lg" />
            <div className="grid flex-1 gap-1.5 text-left">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-3 w-32" />
            </div>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton
                type="button"
                size="lg"
                className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              >
                <div className="relative shrink-0">
                  <Avatar className="h-8 w-8 rounded-lg">
                    <AvatarImage src={currentAvatar} alt={user.name} />
                    <AvatarFallback className="rounded-lg">
                      {initials || (
                        <User className="size-4" aria-hidden="true" />
                      )}
                    </AvatarFallback>
                  </Avatar>
                  {isUnverified && (
                    <div className="absolute -top-1 -right-1 h-3 w-3 bg-yellow-500 rounded-full border border-sidebar flex items-center justify-center">
                      <AlertTriangle
                        className="h-2 w-2 text-warning-foreground"
                        aria-hidden="true"
                      />
                    </div>
                  )}
                  {hasAvailableUpdate && (
                    <span
                      aria-label="Update available"
                      className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-sidebar"
                    />
                  )}
                </div>

                <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">
                    {user.name || user.email}
                  </span>
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                      {user.email}
                    </span>
                    {!isDesktop && planDisplay && !planDisplay.isLocal && (
                      <span
                        data-testid="nav-user-plan-badge"
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] leading-none text-primary"
                      >
                        {planDisplay.isFounder ? (
                          <Crown
                            className="h-2.5 w-2.5 text-amber-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <Sparkles
                            className="h-2.5 w-2.5 text-primary"
                            aria-hidden="true"
                          />
                        )}
                        {planDisplay.shortBadge}
                      </span>
                    )}
                  </div>
                </div>
                <ChevronsUpDown
                  className="ml-auto size-4 shrink-0"
                  aria-hidden="true"
                />
              </SidebarMenuButton>
            </DropdownMenuTrigger>

          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side={isMobile ? 'bottom' : 'right'}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label="Change avatar"
                      className="relative rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => setAvatarPickerOpen(true)}
                    >
                      <Avatar className="h-8 w-8 rounded-lg hover:opacity-80 transition-opacity">
                        <AvatarImage src={currentAvatar} alt={user.name} />
                        <AvatarFallback className="rounded-lg">
                          {initials || (
                            <User className="size-4" aria-hidden="true" />
                          )}
                        </AvatarFallback>
                      </Avatar>
                      {isUnverified && (
                        <div className="absolute -top-1 -right-1 h-3 w-3 bg-warning rounded-full border border-background flex items-center justify-center">
                          <AlertTriangle
                            className="h-2 w-2 text-warning-foreground"
                            aria-hidden="true"
                          />
                        </div>
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={6}>
                    Click to change avatar
                  </TooltipContent>
                </Tooltip>
                <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">
                    {user.name || user.email}
                  </span>
                  <span className="truncate text-xs">{user.email}</span>
                </div>
              </div>
            </DropdownMenuLabel>

            {!isDesktop && planDisplay && !planDisplay.isLocal && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer flex items-center justify-between gap-2 rounded-md border border-primary/25 bg-primary/10 px-2.5 py-1.5 font-mono text-[11px] text-primary focus:bg-primary/15 mx-1 my-1"
                  onClick={() => openSettings('plan')}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    {planDisplay.isFounder ? (
                      <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" />
                    )}
                    <span className="truncate">{planDisplay.fullLabel}</span>
                  </span>
                  <ShieldCheck
                    className="h-3.5 w-3.5 shrink-0 text-success"
                    aria-label="Workspace encryption active"
                  />
                </DropdownMenuItem>
              </>
            )}

            {isUnverified && (
              <>
                <DropdownMenuSeparator />
                <div className="px-2 py-1.5">
                  <VerificationNotice email={user.email} />
                </div>
              </>
            )}

            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {!isDesktop && (
                <DropdownMenuItem asChild>
                  <Link href="/" className="flex w-full items-center gap-2">
                    <Home className="size-4" />
                    <span>Home Page</span>
                  </Link>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                className="cursor-pointer"
                onClick={() => openSettings('account')}
              >
                <User className="size-4" />
                <span>Profile</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer"
                onClick={() => openSettings()}
              >
                <Settings className="size-4" />
                <span>Settings</span>
                <DropdownMenuShortcut>
                  {formatShortcut([modKey, ','])}
                </DropdownMenuShortcut>
              </DropdownMenuItem>
              {isDesktop && (
                <DropdownMenuItem
                  className={
                    hasAvailableUpdate
                      ? 'cursor-pointer text-primary focus:text-primary'
                      : 'cursor-pointer'
                  }
                  onClick={() => openSettings('updates')}
                >
                  <Download className="size-4" />
                  <span>
                    {hasAvailableUpdate && updateVersion
                      ? `Update Available (v${updateVersion})`
                      : 'Check for Updates'}
                  </span>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                className="cursor-pointer"
                onClick={() => setAvatarPickerOpen(true)}
              >
                <Sparkles className="size-4" />
                <span>Customize Avatar</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer"
                onClick={() => openSettings('shortcuts')}
              >
                <Keyboard className="size-4" />
                <span>Keyboard Shortcuts</span>
                <DropdownMenuShortcut>
                  {formatShortcut([modKey, '/'])}
                </DropdownMenuShortcut>
              </DropdownMenuItem>
              {isDesktop ? (
                <DropdownMenuItem
                  className="cursor-pointer"
                  onClick={() => {
                    void openDocumentationLink(DOCS_PATHS.home, true).catch(
                      () => undefined,
                    );
                  }}
                >
                  <BookOpen className="size-4" />
                  <span>Documentation</span>
                  <ExternalLink
                    className="ml-auto size-3.5 text-muted-foreground"
                    aria-hidden="true"
                  />
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem asChild>
                  <Link href="/docs" className="flex w-full items-center gap-2">
                    <BookOpen className="size-4" />
                    <span>Documentation</span>
                  </Link>
                </DropdownMenuItem>
              )}
              {isDesktop ? (
                <DropdownMenuItem
                  className="cursor-pointer"
                  onClick={() => {
                    void openDocumentationLink(
                      DOCS_PATHS.changelog,
                      true,
                    ).catch(() => undefined);
                  }}
                >
                  <History className="size-4" />
                  <span>What&apos;s New</span>
                  <ExternalLink
                    className="ml-auto size-3.5 text-muted-foreground"
                    aria-hidden="true"
                  />
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem asChild>
                  <Link
                    href="/changelog"
                    className="flex w-full items-center gap-2"
                  >
                    <History className="size-4" />
                    <span>What&apos;s New</span>
                  </Link>
                </DropdownMenuItem>
              )}
              {isDesktop ? (
                <DropdownMenuItem
                  className="cursor-pointer"
                  onClick={() => {
                    void openExternalSupportUrl(GITHUB_ISSUES_URL, true).catch(
                      () => undefined,
                    );
                  }}
                >
                  <MessageSquare className="size-4" />
                  <span>Report Bug / Feedback</span>
                  <ExternalLink
                    className="ml-auto size-3.5 text-muted-foreground"
                    aria-hidden="true"
                  />
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem asChild>
                  <a
                    href={GITHUB_ISSUES_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center gap-2"
                  >
                    <MessageSquare className="size-4" />
                    <span>Report Bug / Feedback</span>
                  </a>
                </DropdownMenuItem>
              )}
            </DropdownMenuGroup>

            {!isDesktop && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer"
                  onClick={async () => {
                    await signOut({
                      fetchOptions: {
                        onSuccess: () => {
                          router.push('/login');
                        },
                      },
                    });
                  }}
                >
                  <LogOut className="size-4" />
                  <span>Log out</span>
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>

      <AvatarPickerDialog
        open={avatarPickerOpen}
        onOpenChange={setAvatarPickerOpen}
        currentAvatar={currentAvatar}
        userSeed={session?.user?.id || user.email || user.name}
        userName={user.name}
        onAvatarUpdated={(newAvatar) => setOptimisticAvatar(newAvatar)}
      />
    </>
  );
}
