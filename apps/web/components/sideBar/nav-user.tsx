'use client';

import { signOut } from '@/lib/auth-client';
import {
  AlertTriangle,
  ChevronsUpDown,
  Crown,
  Home,
  Keyboard,
  Loader2,
  LogOut,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { useSession } from '@/lib/auth-client';
import { uploadFile } from '@/lib/upload';
import {
  GetWorkspacePlanStatusDocument,
  UploadContext,
} from '@/src/gql/graphql';
import { useUIStore } from '@/store/useUIStore';
import { ApolloClient } from '@apollo/client';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { VerificationNotice } from '../auth/verification-notice';

export function NavUser({
  user,
}: {
  user: {
    name: string;
    email: string;
    avatar: string;
  };
}) {
  const { isMobile } = useSidebar();
  const apolloClient = useApolloClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [optimisticAvatar, setOptimisticAvatar] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const { data: session } = useSession();
  const { workspaceId } = useWorkspace();
  const { modKey, formatShortcut } = usePlatformShortcuts();
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const router = useRouter();
  const isUnverified = session?.user && !session.user.emailVerified;

  const { data: planData } = useQuery(GetWorkspacePlanStatusDocument, {
    variables: { workspaceId: workspaceId ?? '' },
    skip: !workspaceId,
    fetchPolicy: 'cache-first',
  });
  const plan = planData?.workspacePlanStatus;

  const shortPlanBadge = plan
    ? plan.isFounderUnlimited
      ? 'Founder'
      : plan.isTrialActive
        ? `Trial · ${plan.trialDaysRemaining}d`
        : plan.tier
    : null;

  const fullPlanLabel = plan
    ? plan.isFounderUnlimited
      ? 'Founder Unlimited'
      : plan.isTrialActive
        ? `Pro Trial · ${plan.trialDaysRemaining}d left`
        : plan.tier === 'PRO' || plan.tier === 'TEAM'
          ? `${plan.tier} Plan`
          : 'Free Plan · Upgrade'
    : null;

  const handleAvatarClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
    const AVATAR_MAX = 5 * 1024 * 1024; // 5 MB

    if (!AVATAR_TYPES.includes(file.type)) {
      toast.error('Avatar must be JPEG, PNG or WebP');
      return;
    }
    if (file.size > AVATAR_MAX) {
      toast.error('Avatar must be under 5 MB');
      return;
    }

    // Optimistic update
    const reader = new FileReader();
    reader.onload = (event) => {
      setOptimisticAvatar(event.target?.result as string);
    };
    reader.readAsDataURL(file);

    setIsUploading(true);
    try {
      await uploadFile(
        apolloClient as ApolloClient,
        file,
        UploadContext.UserAvatar,
      );
      toast.success('Avatar updated');
    } catch {
      toast.error('Failed to upload avatar');
      setOptimisticAvatar(null); // Revert on failure
    } finally {
      setIsUploading(false);
    }
  };

  const currentAvatar = optimisticAvatar || user.avatar;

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
                {isUploading && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-lg">
                    <Loader2 className="h-4 w-4 animate-spin text-white" />
                  </div>
                )}
                {isUnverified && (
                  <div className="absolute -top-1 -right-1 h-3 w-3 bg-yellow-500 rounded-full border border-sidebar flex items-center justify-center">
                    <AlertTriangle className="h-2 w-2 text-black" />
                  </div>
                )}
              </div>

              <div className="grid flex-1 text-left text-sm leading-tight">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-medium">{user.name}</span>
                  {shortPlanBadge && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] leading-none text-indigo-300">
                      {plan?.isFounderUnlimited ? (
                        <Crown className="h-2.5 w-2.5 text-amber-400" />
                      ) : (
                        <Sparkles className="h-2.5 w-2.5 text-indigo-400" />
                      )}
                      {shortPlanBadge}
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
                        onClick={handleAvatarClick}
                      >
                        <AvatarImage src={currentAvatar} alt={user.name} />
                        <AvatarFallback className="rounded-lg">
                          {user.name.substring(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      {isUploading && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-lg">
                          <Loader2 className="h-4 w-4 animate-spin text-white" />
                        </div>
                      )}
                      {isUnverified && (
                        <div className="absolute -top-1 -right-1 h-3 w-3 bg-yellow-500 rounded-full border border-background flex items-center justify-center">
                          <AlertTriangle className="h-2 w-2 text-black" />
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
            {plan && fullPlanLabel && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer flex items-center justify-between gap-2 rounded-md border border-indigo-500/25 bg-indigo-500/10 px-2.5 py-1.5 font-mono text-[11px] text-indigo-300 focus:bg-indigo-500/20 focus:text-indigo-200 mx-1 my-1"
                  onClick={() => setPlanModalOpen(true)}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    {plan.isFounderUnlimited ? (
                      <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                    )}
                    <span className="truncate">{fullPlanLabel}</span>
                  </span>
                  <ShieldCheck
                    className="h-3.5 w-3.5 shrink-0 text-emerald-400"
                    aria-label="AES-256-GCM workspace encryption active"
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
              <DropdownMenuItem asChild>
                <Link href="/" className="flex w-full items-center gap-2">
                  <Home className="size-4" />
                  <span>Home Page</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link
                  href="/profile"
                  className="flex w-full items-center gap-2"
                >
                  <User className="size-4" />
                  <span>Profile</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer"
                onClick={() => useUIStore.getState().setIsShortcutsOpen(true)}
              >
                <Keyboard className="size-4" />
                <span>Keyboard Shortcuts</span>
                <DropdownMenuShortcut>
                  {formatShortcut([modKey, '/'])}
                </DropdownMenuShortcut>
              </DropdownMenuItem>
            </DropdownMenuGroup>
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
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
      {plan && (
        <Dialog open={planModalOpen} onOpenChange={setPlanModalOpen}>
          <DialogContent className="sm:max-w-[460px]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-400" />
                Workspace Plan &amp; Encryption Status
              </DialogTitle>
            </DialogHeader>

            <DialogBody className="space-y-4 py-4">
              <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-3">
                <div className="text-xs font-semibold text-emerald-300">
                  AES-256-GCM Per-Tenant Envelope Encryption Active
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  All Documents, Thoughts Board elements, Fokeras, and Kanban
                  Tickets in this workspace are encrypted at rest with an
                  isolated 256-bit Data Encryption Key bound via authenticated
                  AAD to this workspace.
                </p>
              </div>

              <div className="space-y-2 rounded-lg border border-border p-3 font-mono text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Current Tier</span>
                  <span className="font-semibold text-foreground">
                    {plan.tier}
                  </span>
                </div>
                {plan.isTrialActive && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">
                      Trial Remaining
                    </span>
                    <span className="text-indigo-400">
                      {plan.trialDaysRemaining} days
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">
                    MCP Server Write Access
                  </span>
                  <span className="text-foreground">
                    {plan.mcpWriteEnabled ? 'Enabled (34 Tools)' : 'Read-Only'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Document Quota</span>
                  <span className="text-foreground">
                    {plan.maxDocuments > 100_000
                      ? 'Unlimited'
                      : plan.maxDocuments}
                  </span>
                </div>
              </div>
            </DialogBody>

            <DialogFooter className="flex items-center justify-between gap-2">
              <Button variant="bordered" onClick={() => setPlanModalOpen(false)}>
                Close
              </Button>
              {!plan.isFounderUnlimited && (
                <Button asChild>
                  <Link href="/pricing" onClick={() => setPlanModalOpen(false)}>
                    View Pro &amp; Team Plans
                  </Link>
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        className="hidden"
        accept="image/jpeg,image/png,image/webp"
      />
    </SidebarMenu>
  );
}
