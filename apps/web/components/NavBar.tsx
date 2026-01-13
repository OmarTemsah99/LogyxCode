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
    <nav className="w-full h-16 flex items-center justify-between px-6 border-b">
      {/* Left: Logo and Brand Name */}
      <Link href="/" className="flex items-center gap-4">
        <LogyxCodeLogo size={40} color="#6300ff" />
        <span className="font-bold text-xl tracking-tight">LogyxCode</span>
      </Link>

      {/* Center: Navigation Links */}
      <div className="hidden md:flex items-center gap-8">
        {['Features', 'Pricing', 'Docs'].map((item) => (
          <Link
            key={item}
            href="#"
            className="text-md font-medium text-violet-500 hover:text-gray-400 transition-colors"
          >
            {item}
          </Link>
        ))}
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-4">
        <ModeToggle />
        {session ? (
          <ProfileContainer />
        ) : (
          <>
            <Button asChild variant={'outline'}>
              <Link href="/login">Log In</Link>
            </Button>
            <Button
              asChild
              className="bg-[#6300ff] hover:bg-[#5200d6] text-white font-semibold"
            >
              <Link href="/register">Get Started</Link>
            </Button>
          </>
        )}
      </div>
    </nav>
  );
};

export default NavBar;
