import * as React from 'react';
import { cva } from 'class-variance-authority';

import { cn } from '@/lib/utils';

export type CalloutVariant =
  | 'default'
  | 'info'
  | 'warning'
  | 'destructive'
  | 'success';

const calloutVariants = cva(
  'flex flex-col gap-2 rounded-xl border px-4 py-3.5 text-sm text-foreground',
  {
    variants: {
      variant: {
        default: 'border-border bg-card text-foreground',
        info: 'border-blue-500/25 bg-blue-500/8 text-foreground',
        warning: 'border-amber-500/30 bg-amber-500/10 text-foreground',
        destructive: 'border-destructive/30 bg-destructive/10 text-foreground',
        success: 'border-emerald-500/30 bg-emerald-500/10 text-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

const calloutTitleVariants = cva(
  'flex items-center gap-2 font-semibold leading-snug',
  {
    variants: {
      variant: {
        default: 'text-foreground',
        info: 'text-blue-700 dark:text-blue-300',
        warning: 'text-amber-800 dark:text-amber-300',
        destructive: 'text-destructive',
        success: 'text-emerald-800 dark:text-emerald-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface CalloutProps extends Omit<React.ComponentProps<'div'>, 'title'> {
  variant?: CalloutVariant;
  icon?: React.ReactNode;
  title?: React.ReactNode;
}

export function Callout({
  variant = 'default',
  icon,
  title,
  className,
  children,
  role,
  ...props
}: CalloutProps): React.ReactElement {
  const resolvedRole = role ?? (variant === 'destructive' ? 'alert' : 'note');

  return (
    <div
      data-slot="callout"
      data-variant={variant}
      role={resolvedRole}
      className={cn(calloutVariants({ variant }), className)}
      {...props}
    >
      {title ? (
        <>
          <div className={calloutTitleVariants({ variant })}>
            {icon ? (
              <span className="shrink-0 [&>svg]:size-4" aria-hidden="true">
                {icon}
              </span>
            ) : null}
            <span className="min-w-0">{title}</span>
          </div>
          {children ? (
            <div className="min-w-0 space-y-1 text-foreground/90">
              {children}
            </div>
          ) : null}
        </>
      ) : icon ? (
        <div className="flex items-start gap-2.5">
          <span
            className={cn(
              'mt-0.5 shrink-0 [&>svg]:size-4',
              calloutTitleVariants({ variant }),
            )}
            aria-hidden="true"
          >
            {icon}
          </span>
          <div className="min-w-0 flex-1 space-y-1 text-foreground/90">
            {children}
          </div>
        </div>
      ) : (
        <div className="min-w-0 space-y-1 text-foreground/90">{children}</div>
      )}
    </div>
  );
}
