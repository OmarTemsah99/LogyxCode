import React from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import './KanbanBoard.css';

export const KanbanSkeleton = () => {
  return (
    <div className="w-full h-full relative flex flex-col overflow-hidden bg-background">
      <div className="kanban-dots-bg" />

      {/* Floating Controls (Skeletons) */}
      <div className="absolute top-6 left-6 flex items-center gap-3 z-20">
        <div className="glass-card px-4 py-2 rounded-full border border-border bg-background/80 backdrop-blur-md shadow-xl flex items-center gap-2">
          <Skeleton className="h-4 w-4 rounded-full" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>

      <div className="absolute top-6 right-6 z-20">
        <div className="h-9 w-9 p-0 rounded-full border border-border bg-background/80 backdrop-blur-md shadow-xl flex items-center justify-center">
          <Skeleton className="h-4 w-4 rounded-full" />
        </div>
      </div>

      <div className="flex-1 min-h-0 relative pt-20 pb-16 kanban-container">
        <div className="kanban-board h-full">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="kanban-column flex flex-col">
              <div className="kanban-column-blob" />

              {/* Column Header Skeleton */}
              <div className="kanban-column-header flex items-center justify-between p-4 border-b border-border/10">
                <div className="flex items-center gap-2">
                  <Skeleton className="h-2 w-2 rounded-full" />
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="h-4 w-6 rounded-full" />
                </div>
                <div className="flex items-center gap-1">
                  <Skeleton className="h-7 w-7 rounded-md" />
                </div>
              </div>

              {/* Column Body Skeleton */}
              <div className="kanban-column-body p-3 flex flex-col gap-3">
                {[1, 2, 3].map((j) => (
                  <div
                    key={j}
                    className="bg-card p-3 rounded-xl border border-border/50 space-y-3 shadow-sm relative overflow-hidden"
                  >
                    {/* Priority bar skeleton */}
                    <Skeleton className="absolute top-0 left-0 right-0 h-[3px] rounded-t-xl" />

                    {/* Title */}
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-2/3" />

                    {/* Meta row */}
                    <div className="flex justify-between items-center gap-2 pt-1">
                      <div className="flex items-center gap-1.5">
                        <Skeleton className="h-3.5 w-12 rounded-lg" />
                        <Skeleton className="h-3.5 w-8 rounded-lg" />
                      </div>
                      <div className="flex -space-x-1.5">
                        <Skeleton className="h-[22px] w-[22px] rounded-full border border-background" />
                        <Skeleton className="h-[22px] w-[22px] rounded-full border border-background" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Manual Helper Skeleton */}
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20">
        <div className="glass-card px-4 py-1.5 rounded-full border border-border bg-background/80 backdrop-blur-md shadow-xl">
          <Skeleton className="h-3 w-64" />
        </div>
      </div>
    </div>
  );
};
