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
    <nav className="w-full h-14 flex items-center justify-between px-6 border-b bg-background">
      {/* Left: Logo and Brand */}
      <Link href="/" className="flex items-center gap-2">
        <LogyxCodeLogo size={40} className="text-primary" />
        <span className="font-bold text-xl tracking-tight text-primary">
          logyxCode_
        </span>
      </Link>

      {/* Center: Navigation */}
      <div className="hidden md:flex items-center gap-8">
        {['Features', 'Pricing', 'Docs'].map((item) => (
          <Button
            key={item}
            asChild
            variant="link"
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

            <Button asChild variant="default">
              <Link href="/signup">Get Started</Link>
            </Button>
          </>
        )}
      </div>
    </nav>
  );
};

export default NavBar;
