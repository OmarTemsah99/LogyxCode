'use client';

import React from 'react';
import Link from 'next/link';
import { useSession } from '@/lib/auth-client';
import ProfileContainer from './NavBar/ProfileContainer';
import LogyxCodeLogo from './logyxCodeLogo';
import { Button } from './ui/button';
import { ModeToggle } from './ui/ModeToggle';

const NavBar = () => {
  const { data: session } = useSession();

  return (
    <nav className="fixed top-0 z-50 w-full flex items-center justify-center h-14 px-6 border-b bg-background/80 backdrop-blur-md">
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

        {/* Center: Navigation */}
        <div className="hidden md:flex items-center gap-8">
          {['Features', 'Pricing', 'Docs'].map((item) => (
            <Button
              key={item}
              asChild
              variant="ghost"
              className="text-sm font-bold"
            >
              <Link
                href="#"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                {item}
              </Link>
            </Button>
          ))}
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-4">
          <ModeToggle />

          {session ? (
            <ProfileContainer />
          ) : (
            <>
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
    </nav>
  );
};

export default NavBar;
