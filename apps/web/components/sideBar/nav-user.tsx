'use client';

import { signOut } from '@/lib/auth-client';
import {
  AlertTriangle,
  ChevronsUpDown,
  Keyboard,
  Loader2,
  LogOut,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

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

import { useSession } from '@/lib/auth-client';
import { uploadFile } from '@/lib/upload';
import { UploadContext } from '@/src/gql/graphql';
import { useUIStore } from '@/store/useUIStore';
import { ApolloClient } from '@apollo/client';
import { useApolloClient } from '@apollo/client/react';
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
  const router = useRouter();
  const isUnverified = session?.user && !session.user.emailVerified;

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
                <span className="truncate font-medium">{user.name}</span>
                <span className="truncate text-xs">{user.email}</span>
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
                <DropdownMenuShortcut>⌘/</DropdownMenuShortcut>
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
