import { Skeleton } from '@/components/ui/skeleton';

export const DocumentSkeleton = () => {
  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 h-full">
      {/* Toolbar */}
      <div className="px-4 py-2.5 flex items-center justify-between border-b border-border">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-4 w-20" />
      </div>

      {/* Editor body */}
      <div className="flex-1 flex min-h-0 min-w-0">
        <div className="flex-1">
          <div className="mx-auto px-16 pb-24 pt-12 max-w-[1450px]">
            {/* Title */}
            <Skeleton className="h-10 w-1/2 mb-6" />

            {/* Fake blocks */}
            <div className="space-y-3 bg-muted/50 p-10 rounded-lg">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-[92%]" />
              <Skeleton className="h-4 w-[85%]" />
              <Skeleton className="h-4 w-[96%]" />
              <Skeleton className="h-4 w-[75%]" />
              <Skeleton className="h-4 w-[88%]" />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="px-6 py-2 flex justify-between border-t border-border">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-4 w-40" />
      </div>
    </div>
  );
};
