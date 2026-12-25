'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronsUpDown,
  Crown,
  ExternalLink,
  Home,
  Keyboard,
  LogOut,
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
import { DOCS_PATHS, openDocumentationLink } from '@/lib/external-docs';
import { resolveUserAvatar } from '@/lib/mascot-avatars';
import { GetWorkspacePlanStatusDocument } from '@/src/gql/graphql';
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

export function NavUser({
  user,
}: {
  user: {
    name: string;
    email: string;
    avatar: string;
  };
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

  const openSettings = (
    section?: 'account' | 'shortcuts' | 'plan',
  ): void => {
    useUIStore.getState().openSettings(section);
  };

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <div className="relative">
                <Avatar className="h-8 w-8 rounded-lg">
                  <AvatarImage src={currentAvatar} alt={user.name} />
                  <AvatarFallback className="rounded-lg">
                    {user.name.substring(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                {isUnverified && (
                  <div className="absolute -top-1 -right-1 h-3 w-3 bg-yellow-500 rounded-full border border-sidebar flex items-center justify-center">
                    <AlertTriangle className="h-2 w-2 text-warning-foreground" />
                  </div>
                )}
              </div>

              <div className="grid flex-1 text-left text-sm leading-tight">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-medium">{user.name}</span>
                  {!isDesktop && planDisplay && !planDisplay.isLocal && (
                    <span
                      data-testid="nav-user-plan-badge"
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] leading-none text-indigo-700 dark:text-indigo-300"
                    >
                      {planDisplay.isFounder ? (
                        <Crown className="h-2.5 w-2.5 text-amber-400" />
                      ) : (
                        <Sparkles className="h-2.5 w-2.5 text-indigo-400" />
                      )}
                      {planDisplay.shortBadge}
                    </span>
                  )}
                </div>
                <span className="truncate text-xs text-muted-foreground">
                  {user.email}
                </span>
              </div>
              <ChevronsUpDown className="ml-auto size-4" />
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
                    <div className="relative">
                      <Avatar
                        className="h-8 w-8 rounded-lg cursor-pointer hover:opacity-80 transition-opacity"
                        onClick={() => setAvatarPickerOpen(true)}
                      >
                        <AvatarImage src={currentAvatar} alt={user.name} />
                        <AvatarFallback className="rounded-lg">
                          {user.name.substring(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      {isUnverified && (
                        <div className="absolute -top-1 -right-1 h-3 w-3 bg-yellow-500 rounded-full border border-background flex items-center justify-center">
                          <AlertTriangle className="h-2 w-2 text-warning-foreground" />
                        </div>
                      )}
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="right">
                    Click to change avatar
                  </TooltipContent>
                </Tooltip>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">{user.name}</span>
                  <span className="truncate text-xs">{user.email}</span>
                </div>
              </div>
            </DropdownMenuLabel>

            {!isDesktop && planDisplay && !planDisplay.isLocal && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer flex items-center justify-between gap-2 rounded-md border border-indigo-500/25 bg-indigo-500/10 px-2.5 py-1.5 font-mono text-[11px] text-indigo-700 dark:text-indigo-300 focus:bg-indigo-500/20 mx-1 my-1"
                  onClick={() => openSettings('plan')}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    {planDisplay.isFounder ? (
                      <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                    )}
                    <span className="truncate">{planDisplay.fullLabel}</span>
                  </span>
                  <ShieldCheck
                    className="h-3.5 w-3.5 shrink-0 text-emerald-500"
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

      <AvatarPickerDialog
        open={avatarPickerOpen}
        onOpenChange={setAvatarPickerOpen}
        currentAvatar={currentAvatar}
        userSeed={session?.user?.id || user.email || user.name}
        userName={user.name}
        onAvatarUpdated={(newAvatar) => setOptimisticAvatar(newAvatar)}
      />
    </SidebarMenu>
  );
}
