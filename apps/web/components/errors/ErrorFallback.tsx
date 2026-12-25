'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { RotateCcw, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LogyMascot, type LogyMood } from '@/components/mascot/LogyMascot';
import type { QueryErrorType } from '@/hooks/useQueryErrorType';
import { isTauriRuntime } from '@/lib/desktop-runtime';

interface ErrorFallbackProps {
  section: 'Documents' | 'Kanban' | 'Thoughts';
  errorType?: QueryErrorType;
  onRetry?: () => Promise<unknown> | void;
  onReturn?: () => void;
}

/**
 * ErrorFallback
 * @description Displayed when a non-authorization error occurs (e.g., network failure or server error).
 */
export const ErrorFallback = ({
  section,
  errorType,
  onRetry,
  onReturn,
}: ErrorFallbackProps) => {
  const router = useRouter();
  const [isOffline, setIsOffline] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);

  useEffect(() => {
    setIsOffline(!navigator.onLine);
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const isNetworkError = errorType === 'network' || isOffline;

  let mascotMood: LogyMood = 'error';
  if (isRetrying) {
    mascotMood = 'thinking';
  } else if (isNetworkError) {
    mascotMood = 'disconnected';
  }

  const handleRetry = async () => {
    if (!onRetry || isRetrying) return;
    setIsRetrying(true);
    try {
      await Promise.all([
        Promise.resolve(onRetry()),
        new Promise((resolve) => setTimeout(resolve, 450)),
      ]);
    } finally {
      setIsRetrying(false);
    }
  };

  const handleReturn = () => {
    if (onReturn) {
      onReturn();
    } else {
      router.push(isTauriRuntime() ? '/workspace' : '/');
    }
  };

  return (
    <div className="relative flex flex-col items-center justify-center w-full h-full min-h-[400px] bg-background overflow-hidden p-6">
      {/* Signature Dots Background */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.03] dark:opacity-[0.05]"
        style={{
          backgroundImage: `radial-gradient(circle, currentColor 1px, transparent 1px)`,
          backgroundSize: '24px 24px',
        }}
      />

      {/* Ambient Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-amber-500/5 rounded-full blur-[100px] pointer-events-none" />

      {/* Content Card */}
      <div className="relative z-10 max-w-md w-full glass-card border border-border/50 bg-background/50 backdrop-blur-xl p-8 rounded-2xl shadow-2xl flex flex-col items-center text-center">
        <LogyMascot mood={mascotMood} size={84} className="mb-4" />

        <h1 className="text-2xl font-bold tracking-tight mb-3">
          {isRetrying
            ? 'Reconnecting...'
            : isNetworkError
              ? 'Connection Interrupted'
              : 'Something Went Wrong'}
        </h1>

        <p className="text-muted-foreground mb-8 leading-relaxed">
          {isNetworkError
            ? `We lost connection while loading your ${section}. Check your network and try reconnecting.`
            : `We couldn't load your ${section}. This might be a temporary issue or a server problem.`}
        </p>

        <div className="flex flex-col gap-3 w-full">
          {onRetry && (
            <Button
              variant="solid"
              size="lg"
              disabled={isRetrying}
              onClick={() => void handleRetry()}
              className="w-full h-11 flex items-center justify-center gap-2"
            >
              <RotateCcw
                className={`w-4 h-4 ${isRetrying ? 'animate-spin' : ''}`}
              />
              {isRetrying ? 'Retrying...' : 'Try Again'}
            </Button>
          )}

          <Button
            variant="ghost"
            size="lg"
            onClick={handleReturn}
            className="w-full h-11 flex items-center justify-center gap-2 border border-border/50"
          >
            <ArrowLeft className="w-4 h-4" />
            Return to Workspace
          </Button>
        </div>
      </div>

      {/* Decorative Label */}
      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 tracking-[0.2em] text-[10px] uppercase font-medium text-muted-foreground/40 pointer-events-none">
        {isNetworkError
          ? 'LogyxCode // Network_Offline'
          : 'LogyxCode // System_Exception'}
      </div>
    </div>
  );
};
