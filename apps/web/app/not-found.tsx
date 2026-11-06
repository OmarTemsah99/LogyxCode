import Link from 'next/link';
import { ArrowLeft, Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LogyMascot } from '@/components/mascot/LogyMascot';

export default function NotFound() {
  return (
    <div className="relative flex flex-col items-center justify-center w-full min-h-screen bg-background overflow-hidden p-6">
      {/* Signature Dots Background */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.03] dark:opacity-[0.05]"
        style={{
          backgroundImage: `radial-gradient(circle, currentColor 1px, transparent 1px)`,
          backgroundSize: '24px 24px',
        }}
      />

      {/* Ambient Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] h-[520px] bg-primary/10 rounded-full blur-[110px] pointer-events-none" />

      {/* Content Card */}
      <div className="relative z-10 max-w-md w-full glass-card border border-border/50 bg-background/50 backdrop-blur-xl p-8 rounded-2xl shadow-2xl flex flex-col items-center text-center">
        <LogyMascot mood="disconnected" size={92} className="mb-4" />

        <div className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-muted/40 px-3 py-1 font-mono text-[11px] uppercase tracking-widest text-muted-foreground mb-3">
          <span>404</span>
          <span>•</span>
          <span>Signal Lost</span>
        </div>

        <h1 className="text-2xl font-bold tracking-tight mb-3">
          Node Not Found in Graph
        </h1>

        <p className="text-muted-foreground mb-8 leading-relaxed text-sm">
          The page, shared document, or board link you&apos;re looking for has
          drifted out of orbit or no longer exists.
        </p>

        <div className="flex flex-col gap-3 w-full">
          <Button
            asChild
            variant="solid"
            size="lg"
            className="w-full h-11 flex items-center justify-center gap-2"
          >
            <Link href="/workspace">
              <Compass className="w-4 h-4" />
              Open Workspace
            </Link>
          </Button>

          <Button
            asChild
            variant="ghost"
            size="lg"
            className="w-full h-11 flex items-center justify-center gap-2 border border-border/50"
          >
            <Link href="/">
              <ArrowLeft className="w-4 h-4" />
              Back to Home
            </Link>
          </Button>
        </div>
      </div>

      {/* Decorative Label */}
      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 tracking-[0.2em] text-[10px] uppercase font-medium text-muted-foreground/40 pointer-events-none">
        LogyxCode // Route_404
      </div>
    </div>
  );
}
