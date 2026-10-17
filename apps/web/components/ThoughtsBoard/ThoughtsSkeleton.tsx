import React from 'react';
import { Skeleton } from '@/components/ui/skeleton';

export const ThoughtsSkeleton = (): React.ReactElement => {
  return (
    <div
      data-testid="thoughts-board-skeleton"
      className="relative h-full w-full overflow-hidden bg-background select-none"
    >
      {/* Subtle 24x24 dot-grid canvas backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07] dark:opacity-[0.1]"
        style={{
          backgroundImage:
            'radial-gradient(circle, currentColor 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      {/* Top-center Excalidraw-style ToolboxIsland skeleton */}
      <div className="pointer-events-none absolute top-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-md border border-border/70 bg-card/90 p-1 shadow-sm backdrop-blur-md">
        <Skeleton className="h-8 w-8 rounded-sm" />
        <div className="mx-0.5 h-5 w-px bg-border/60" />
        {Array.from({ length: 12 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-8 rounded-sm" />
        ))}
        <div className="mx-0.5 h-5 w-px bg-border/60" />
        <Skeleton className="h-8 w-8 rounded-sm" />
        <Skeleton className="h-8 w-8 rounded-sm" />
        <Skeleton className="h-8 w-8 rounded-sm" />
      </div>

      {/* Top-right CanvasSettingsBar skeleton */}
      <div className="pointer-events-none absolute top-3.5 right-4 z-20 hidden items-center gap-1.5 rounded-md border border-border/70 bg-card/90 px-2 py-1 shadow-sm backdrop-blur-md sm:flex">
        <Skeleton className="h-6 w-14 rounded-sm" />
        <div className="h-4 w-px bg-border/60" />
        {[1, 2, 3, 4].map((swatch) => (
          <Skeleton key={swatch} className="h-4 w-4 rounded-sm" />
        ))}
        <div className="h-4 w-px bg-border/60" />
        <Skeleton className="h-6 w-16 rounded-sm" />
        <Skeleton className="h-6 w-12 rounded-sm" />
      </div>

      {/* Central hand-drawn canvas scene skeleton */}
      <div className="relative h-full w-full">
        {/* Curved connector paths between canvas elements */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full text-muted-foreground/25"
          aria-hidden="true"
        >
          <path
            d="M 45% 44% Q 56% 34%, 64% 40%"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeDasharray="6 6"
          />
          <path
            d="M 38% 60% Q 52% 68%, 66% 62%"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeDasharray="6 6"
          />
        </svg>

        {/* Thought Bubble container skeleton (dashed emerald border) */}
        <div className="absolute top-[22%] left-[12%] h-[52%] w-[44%] min-w-[280px] rounded-2xl border-2 border-dashed border-emerald-500/25 bg-emerald-500/[0.03] p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Skeleton className="h-4 w-4 rounded-sm" />
              <Skeleton className="h-4 w-36 rounded-md" />
            </div>
            <Skeleton className="h-6 w-20 rounded-md" />
          </div>
          <div className="mt-2">
            <Skeleton className="h-5 w-44 rounded-full" />
          </div>

          {/* Rounded rectangle shape inside Thought Bubble */}
          <div className="mt-6 ml-4 flex h-24 w-44 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-border/60 bg-background/60 p-4 shadow-xs">
            <Skeleton className="h-3.5 w-28 rounded-md" />
            <Skeleton className="h-3 w-20 rounded-md" />
          </div>

          {/* Fokera card inside Thought Bubble */}
          <div className="mt-5 ml-16 w-56 space-y-2.5 rounded-xl border-2 border-border/60 bg-card/75 p-4 shadow-xs">
            <Skeleton className="h-4 w-3/4 rounded-md" />
            <div className="border-b border-dashed border-border/50 pt-0.5" />
            <Skeleton className="h-3 w-full rounded-md" />
            <Skeleton className="h-3 w-4/5 rounded-md" />
          </div>
        </div>

        {/* External Diamond / Ellipse & Fokera card skeletons on the right */}
        <div className="absolute top-[28%] left-[63%] flex h-28 w-44 flex-col items-center justify-center gap-2 rounded-full border-2 border-border/60 bg-background/60 p-4 shadow-xs">
          <Skeleton className="h-3.5 w-24 rounded-md" />
          <Skeleton className="h-3 w-16 rounded-md" />
        </div>

        <div className="absolute top-[54%] left-[65%] w-64 space-y-3 rounded-xl border-2 border-border/60 bg-card/75 p-4 shadow-sm">
          <Skeleton className="h-4 w-2/3 rounded-md" />
          <div className="border-b border-dashed border-border/50" />
          <Skeleton className="h-3 w-full rounded-md" />
          <Skeleton className="h-3 w-5/6 rounded-md" />
          <Skeleton className="h-3 w-3/5 rounded-md" />
        </div>
      </div>

      {/* Bottom-left Zoom, Items, Sync Status & Share island skeleton */}
      <div className="pointer-events-none absolute bottom-4 left-4 z-20 flex items-center divide-x divide-border/60 rounded-md border border-border/70 bg-card/90 shadow-sm backdrop-blur-md">
        <div className="px-2.5 py-1.5">
          <Skeleton className="h-3.5 w-3 rounded-xs" />
        </div>
        <div className="px-2.5 py-1.5">
          <Skeleton className="h-3.5 w-10 rounded-xs" />
        </div>
        <div className="px-2.5 py-1.5">
          <Skeleton className="h-3.5 w-3 rounded-xs" />
        </div>
        <div className="px-2.5 py-1.5">
          <Skeleton className="h-3.5 w-14 rounded-xs" />
        </div>
        <div className="px-2.5 py-1.5">
          <Skeleton className="h-3.5 w-12 rounded-xs" />
        </div>
        <div className="px-2.5 py-1.5">
          <Skeleton className="h-3.5 w-11 rounded-xs" />
        </div>
      </div>
    </div>
  );
};
