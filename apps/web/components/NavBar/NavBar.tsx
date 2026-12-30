'use client';

import React from 'react';
import Link from 'next/link';
import { useSession, signOut } from '@/lib/auth-client';
import { resolveUserAvatar } from '@/lib/mascot-avatars';
import ProfileContainer from '@/components/NavBar/ProfileContainer';
import LogyxCodeLogo from '@/components/logyxCodeLogo';
import { Button } from '@/components/ui/button';
import { ModeToggle } from '@/components/ui/ModeToggle';
import { Menu } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useRouter } from 'next/navigation';
import { VerificationNotice } from '../auth/verification-notice';
import { AlertTriangle } from 'lucide-react';

const NavBar = () => {
  const { data: session } = useSession();
  const router = useRouter();

  return (
    <nav className="fixed top-0 z-50 w-full flex items-center justify-center h-14 pl-6 pr-[calc(1.5rem+var(--removed-body-scroll-bar-size,0px))] border-b bg-background/80 backdrop-blur-xs">
      <div className="w-full max-w-7xl flex items-center justify-between">
        {/* Left: Logo and Brand */}
        <Link href="/" className="flex items-center gap-2 group">
          <LogyxCodeLogo
            size={36}
            className="
      text-primary
    transition-transform duration-200 ease-out
    group-hover:scale-110
    origin-left
  "
          />
          <span
            className="
    font-bold text-xl tracking-tight text-primary
    transition-transform duration-200 ease-out
    group-hover:scale-110
    origin-left
  "
          >
            logyxCode_
          </span>
        </Link>

        <div className="hidden md:flex items-center gap-8">
          {['Features', 'Download', 'Changelog', 'Docs'].map((item) => (
            <Button
              key={item}
              asChild
              variant="ghost"
              className="text-sm font-bold"
            >
              <Link
                href={`/${item.toLowerCase()}`}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                {item}
              </Link>
            </Button>
          ))}
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-4">
          {/* Mobile Menu */}
          <div className="md:hidden">
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Open menu"
                    >
                      <Menu className="h-5 w-5" aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  Open menu
                </TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="end" className="w-56">
                {session && (
                  <>
                    <DropdownMenuLabel>
                      <div className="flex items-center gap-2">
                        <div className="relative">
                          <Avatar className="h-8 w-8">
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
                              {session?.user?.name?.[0] || 'U'}
                            </AvatarFallback>
                          </Avatar>
                          {session?.user && !session.user.emailVerified && (
                            <div className="absolute -top-1 -right-1 h-3 w-3 bg-yellow-500 rounded-full border border-background flex items-center justify-center">
                              <AlertTriangle className="h-2 w-2 text-warning-foreground" />
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col">
                          <span className="truncate max-w-30">
                            {session?.user?.name}
                          </span>
                          <span className="text-xs font-normal text-muted-foreground truncate max-w-30">
                            {session?.user?.email}
                          </span>
                        </div>
                      </div>
                    </DropdownMenuLabel>
                    {session?.user && !session.user.emailVerified && (
                      <div className="px-2 py-1.5">
                        <VerificationNotice email={session.user.email} />
                      </div>
                    )}
                    <DropdownMenuSeparator />
                  </>
                )}
                {['Features', 'Download', 'Changelog', 'Docs'].map((item) => (
                  <DropdownMenuItem key={item} asChild>
                    <Link
                      href={`/${item.toLowerCase()}`}
                      className="w-full cursor-pointer"
                    >
                      {item}
                    </Link>
                  </DropdownMenuItem>
                ))}
                {!session && (
                  <>
                    <DropdownMenuItem asChild>
                      <Link href="/login" className="w-full cursor-pointer">
                        Sign In
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href="/signup" className="w-full cursor-pointer">
                        Get Started
                      </Link>
                    </DropdownMenuItem>
                  </>
                )}
                {session && (
                  <>
                    <DropdownMenuItem asChild>
                      <Link href="/workspace" className="w-full cursor-pointer">
                        Workspace
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href="/profile" className="w-full cursor-pointer">
                        Profile
                      </Link>
                    </DropdownMenuItem>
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
                      Sign Out
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div className="hidden md:flex items-center gap-4">
            {session ? (
              <div className="flex items-center gap-4">
                <Button asChild variant="ghost" className="hidden lg:flex">
                  <Link href="/workspace">Workspace</Link>
                </Button>
                <ModeToggle />
                <ProfileContainer />
              </div>
            ) : (
              <>
                <ModeToggle />
                <Button asChild variant="outline">
                  <Link
                    href="/login"
                    className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Sign In
                  </Link>
                </Button>

                <Button asChild variant="solid">
                  <Link href="/signup">Get Started</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
};

export default NavBar;
