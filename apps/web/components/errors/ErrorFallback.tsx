'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { WifiOff, RotateCcw, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ErrorFallbackProps {
  section: 'Documents' | 'Kanban' | 'Thoughts';
  onRetry?: () => void;
  onReturn?: () => void;
}

/**
 * ErrorFallback
 * @description Displayed when a non-authorization error occurs (e.g., network failure).
 */
export const ErrorFallback = ({
  section,
  onRetry,
  onReturn,
}: ErrorFallbackProps) => {
  const router = useRouter();

  const handleReturn = () => {
    if (onReturn) {
      onReturn();
    } else {
      router.push('/');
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
        <div className="w-16 h-16 bg-amber-500/10 rounded-2xl flex items-center justify-center mb-6 border border-amber-500/20">
          <WifiOff className="w-8 h-8 text-amber-500" />
        </div>

        <h1 className="text-2xl font-bold tracking-tight mb-3">
          Something Went Wrong
        </h1>

        <p className="text-muted-foreground mb-8 leading-relaxed">
          We couldn&apos;t load your {section}. This might be a temporary issue
          or a network problem.
        </p>

        <div className="flex flex-col gap-3 w-full">
          {onRetry && (
            <Button
              variant="solid"
              size="lg"
              onClick={() => onRetry()}
              className="w-full h-11 flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              Try Again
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
        LogyxCode // Connection_Error
      </div>
    </div>
  );
};
