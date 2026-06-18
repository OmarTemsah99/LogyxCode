'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ShieldOff, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface AccessDeniedProps {
  section: 'Documents' | 'Kanban' | 'Thoughts' | 'Trash Bin';
  onReturn?: () => void;
}

/**
 * AccessDenied
 * @description A premium error component displayed when a user fails authorization
 * for a specific section (e.g., trying to access a restricted document).
 */
export const AccessDenied = ({ section, onReturn }: AccessDeniedProps) => {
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
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-primary/10 rounded-full blur-[100px] pointer-events-none" />

      {/* Content Card (Glassmorphism) */}
      <div className="relative z-10 max-w-md w-full glass-card border border-border/50 bg-background/50 backdrop-blur-xl p-8 rounded-2xl shadow-2xl flex flex-col items-center text-center">
        <div className="w-16 h-16 bg-destructive/10 rounded-2xl flex items-center justify-center mb-6 border border-destructive/20">
          <ShieldOff className="w-8 h-8 text-destructive" />
        </div>

        <h1 className="text-2xl font-bold tracking-tight mb-3">
          Access Restricted
        </h1>

        <p className="text-muted-foreground mb-8 leading-relaxed">
          You don&apos;t have permission to view this {section} resource.
          Contact your workspace administrator if you believe this is an error.
        </p>

        <Button
          variant="solid"
          size="lg"
          onClick={handleReturn}
          className="w-full h-11 flex items-center justify-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Return to Workspace
        </Button>
      </div>

      {/* Decorative Label */}
      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 tracking-[0.2em] text-[10px] uppercase font-medium text-muted-foreground/40 pointer-events-none">
        LogyxCode // Error_403
      </div>
    </div>
  );
};
