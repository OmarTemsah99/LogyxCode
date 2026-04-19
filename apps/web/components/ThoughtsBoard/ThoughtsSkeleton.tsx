import { Skeleton } from '@/components/ui/skeleton';

export const ThoughtsSkeleton = () => {
  return (
    <div className="h-full flex flex-col p-8 space-y-8 overflow-hidden bg-background">
      <div className="flex justify-between items-center">
        <div className="space-y-3">
          <Skeleton className="h-10 w-64 rounded-lg" />
          <Skeleton className="h-4 w-48" />
        </div>
        <div className="flex gap-4">
          <Skeleton className="h-10 w-32 rounded-full" />
          <Skeleton className="h-10 w-10 rounded-full" />
        </div>
      </div>

      <div className="relative flex-1 rounded-2xl border border-border/50 bg-muted/5 p-8 overflow-hidden">
        {/* Fake bubbles */}
        {[
          { t: 10, l: 15, w: 200, h: 100 },
          { t: 40, l: 60, w: 220, h: 120 },
          { t: 70, l: 20, w: 250, h: 150 },
          { t: 25, l: 45, w: 180, h: 90 },
          { t: 60, l: 75, w: 210, h: 110 },
        ].map((s, i) => (
          <div
            key={i}
            className="absolute rounded-3xl border border-border bg-background/50 backdrop-blur-sm p-6 shadow-lg"
            style={{
              top: `${s.t}%`,
              left: `${s.l}%`,
              width: `${s.w}px`,
              height: `${s.h}px`,
            }}
          >
            <div className="space-y-4">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-[85%]" />
              <div className="flex justify-between items-center pt-2">
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="h-6 w-6 rounded-full" />
              </div>
            </div>
          </div>
        ))}

        {/* Dots background emulation for skeleton */}
        <div
          className="absolute inset-0 pointer-events-none opacity-[0.03]"
          style={{
            backgroundImage: `radial-gradient(circle, currentColor 1px, transparent 1px)`,
            backgroundSize: '24px 24px',
          }}
        />
      </div>
    </div>
  );
};
