import React from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { useSession, signOut } from '@/lib/auth-client';
import { resolveUserAvatar } from '@/lib/mascot-avatars';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { VerificationNotice } from '../auth/verification-notice';
import { AlertTriangle, User } from 'lucide-react';

const ProfileContainer = () => {
  const { data: session } = useSession();
  const router = useRouter();

  const trimmedName = session?.user?.name?.trim() ?? '';
  const userInitial = trimmedName ? Array.from(trimmedName)[0] : '';

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Open profile menu"
          className="relative cursor-pointer rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <Avatar className="h-10 w-10">
            <AvatarImage
              src={resolveUserAvatar(
                session?.user?.image,
                session?.user?.id ||
                  session?.user?.email ||
                  session?.user?.name,
              )}
              alt={session?.user?.name || ''}
            />
            <AvatarFallback>
              {userInitial || (
                <User
                  className="h-4 w-4 text-muted-foreground"
                  aria-hidden="true"
                />
              )}
            </AvatarFallback>
          </Avatar>
          {session?.user && !session.user.emailVerified && (
            <div className="absolute -top-1 -right-1 h-4 w-4 bg-yellow-500 rounded-full border-2 border-background flex items-center justify-center">
              <AlertTriangle className="h-2.5 w-2.5 text-warning-foreground" />
            </div>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>
          <div className="flex flex-col">
            <span>{session?.user?.name}</span>
            <span className="text-xs font-normal text-muted-foreground">
              {session?.user?.email}
            </span>
          </div>
        </DropdownMenuLabel>
        {session?.user && !session.user.emailVerified && (
          <>
            <DropdownMenuSeparator />
            <div className="px-2 py-1.5">
              <VerificationNotice email={session.user.email} />
            </div>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/workspace">Workspace</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/profile">Profile</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {session ? (
          <DropdownMenuItem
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
            Sign Out
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem asChild>
            <Link href="/login">Sign In</Link>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default ProfileContainer;
