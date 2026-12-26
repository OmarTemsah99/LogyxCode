'use client';

import React, { useEffect, useState } from 'react';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { Cookie, X } from 'lucide-react';
import Link from 'next/link';
import { isTauriRuntime } from '@/lib/desktop-runtime';

export function CookieConsent() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (
      process.env.NEXT_PUBLIC_DEMO_MODE === 'true' ||
      process.env.NEXT_PUBLIC_DESKTOP_MODE === '1' ||
      isTauriRuntime()
    ) {
      return;
    }
    const consent = localStorage.getItem('cookie-consent');
    if (!consent) {
      setIsVisible(true);
    }
  }, []);

  const handleAccept = () => {
    localStorage.setItem('cookie-consent', 'true');
    setIsVisible(false);
  };

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-6 left-6 right-6 md:left-auto md:max-w-md z-50 animate-in fade-in slide-in-from-bottom-10 duration-500">
      <Card className="bg-card/95 backdrop-blur-md border border-primary/20 rounded-2xl shadow-2xl relative overflow-hidden p-0">
        {/* Glow effect - Added pointer-events-none */}
        <div className="absolute -top-10 -right-10 w-32 h-32 bg-primary/10 blur-3xl rounded-full pointer-events-none" />

        <CardContent className="p-6">
          <div className="flex items-start gap-4">
            <div className="p-2 rounded-lg bg-primary/10">
              <Cookie className="h-6 w-6 text-primary" />
            </div>
            <div className="flex-1">
              <h3 className="font-bold text-lg mb-1">Cookies & Privacy</h3>
              <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
                We use essential cookies for authentication and local storage to
                remember your theme and workspace preferences. We do not use
                third-party advertising or analytics trackers.
              </p>
              <div className="flex flex-col sm:flex-row items-center gap-3">
                <Button
                  size="sm"
                  className="w-full sm:w-auto px-6"
                  onClick={handleAccept}
                >
                  Accept All
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  asChild
                  className="w-full sm:w-auto"
                >
                  <Link href="/cookies">Learn More</Link>
                </Button>
              </div>
            </div>
            {/* Use shadcn Button for the close button */}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setIsVisible(false)}
              className="h-8 w-8 text-muted-foreground hover:text-foreground relative z-10"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
