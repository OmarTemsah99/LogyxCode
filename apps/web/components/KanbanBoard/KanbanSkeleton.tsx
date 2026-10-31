import React from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import './KanbanBoard.css';

export const KanbanSkeleton = () => {
  return (
    <div className="w-full h-full relative flex flex-col overflow-hidden bg-background">
      <div className="kanban-dots-bg" />

      {/* Top Board Toolbar Skeleton */}
      <div className="relative z-20 flex items-center justify-between gap-3 px-4 sm:px-5 py-2.5 border-b border-border/40 bg-background/75 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-2">
          <div className="h-8 px-3 rounded-md border border-border bg-background/80 flex items-center gap-2">
            <Skeleton className="h-3.5 w-3.5 rounded-full" />
            <Skeleton className="h-3.5 w-28" />
          </div>
          <Skeleton className="h-7 w-16 rounded-md" />
        </div>
        <Skeleton className="h-8 w-24 rounded-md" />
      </div>

      <div className="flex-1 min-h-0 relative kanban-container">
        <div className="kanban-board h-full">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="kanban-column flex flex-col shrink-0 min-w-[280px] sm:min-w-[300px] max-w-[400px] flex-[1_0_290px]"
            >
              <div className="kanban-column-blob" />

              {/* Column Header Skeleton */}
              <div className="kanban-column-header flex items-center justify-between px-3.5 py-3 border-b border-border/15 bg-background/25">
                <div className="flex items-center gap-2">
                  <Skeleton className="h-2 w-2 rounded-full" />
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-5 w-6 rounded-md" />
                </div>
                <div className="flex items-center gap-1">
                  <Skeleton className="h-7 w-7 rounded-md" />
                </div>
              </div>

              {/* Column Body Skeleton */}
              <div className="kanban-column-body p-2.5 flex flex-col gap-2.5">
                {[1, 2, 3].map((j) => (
                  <div
                    key={j}
                    className="bg-card/90 p-3.5 rounded-xl border border-border/60 space-y-2.5 shadow-xs relative overflow-hidden"
                  >
                    <Skeleton className="absolute top-0 left-0 right-0 h-[2.5px]" />

                    {/* Row 1: Priority + Due Date */}
                    <div className="flex items-center gap-1.5">
                      <Skeleton className="h-5 w-14 rounded-md" />
                      <Skeleton className="h-5 w-16 rounded-md" />
                    </div>

                    {/* Row 2: Title */}
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-2/3" />

                    {/* Row 3: Footer */}
                    <div className="flex justify-between items-center gap-2 pt-1.5 border-t border-border/30">
                      <div className="flex items-center gap-2">
                        <Skeleton className="h-3.5 w-8 rounded-md" />
                        <Skeleton className="h-3.5 w-8 rounded-md" />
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
    </div>
  );
};
