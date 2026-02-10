import React from 'react';
import { cn } from '@/lib/utils';
import { AspectRatio } from '@/components/ui/aspect-ratio';

interface MacWindowProps {
  children: React.ReactNode;
  className?: string;
  title?: string;
  ratio?: number;
}

const MacWindow: React.FC<MacWindowProps> = ({
  children,
  className,
  title,
  ratio,
}) => {
  const content = ratio ? (
    <AspectRatio ratio={ratio}>{children}</AspectRatio>
  ) : (
    children
  );

  return (
    <div
      className={cn(
        'relative rounded-xl border bg-background shadow-xl overflow-hidden',
        className,
      )}
    >
      {/* Window Title Bar */}
      <div className="flex items-center px-4 py-3 bg-muted/50 border-b">
        {/* Window Controls */}
        <div className="flex items-center gap-2">
          <div className="h-3 w-3 rounded-full bg-[#FF5F56] border border-[#E0443E]" />
          <div className="h-3 w-3 rounded-full bg-[#FFBD2E] border border-[#DEA123]" />
          <div className="h-3 w-3 rounded-full bg-[#27C93F] border border-[#1AAB29]" />
        </div>

        {/* Title (Optional) */}
        {title && (
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground select-none">
            {title}
          </div>
        )}
      </div>

      {/* Content */}
      <div className="relative w-full h-full bg-background">{content}</div>
    </div>
  );
};

export default MacWindow;
