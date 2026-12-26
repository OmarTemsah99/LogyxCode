import * as React from 'react';
import { Slot } from 'radix-ui';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out disabled:pointer-events-none disabled:opacity-60 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-ring/50 focus-visible:ring-[3px]",
  {
    variants: {
      variant: {
        // Solid: Filled background with primary color
        solid:
          'bg-primary text-primary-foreground hover:bg-primary/90 active:scale-[0.97] disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none disabled:opacity-100',
        // Faded: Light tinted background with primary text
        faded:
          'bg-primary/10 text-primary hover:bg-primary/20 dark:bg-primary/20 dark:hover:bg-primary/30 active:scale-[0.98]',
        // Bordered: Transparent with colored border
        bordered:
          'border-2 border-primary bg-transparent text-primary hover:bg-primary/10 dark:hover:bg-primary/20 active:scale-[0.98]',
        // Light: No background, just colored text
        light:
          'bg-transparent text-primary hover:bg-primary/10 dark:hover:bg-primary/20 active:scale-[0.98]',
        // Flat: Very subtle background tint
        flat: 'bg-primary/5 text-primary hover:bg-primary/15 dark:bg-primary/10 dark:hover:bg-primary/25 active:scale-[0.98]',
        // Ghost: Transparent, shows bg on hover
        ghost:
          'bg-transparent hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50 active:scale-[0.98]',
        // Shadow: Solid with drop shadow
        shadow:
          'bg-primary text-primary-foreground shadow-lg shadow-primary/40 hover:bg-primary/90 hover:shadow-xl hover:shadow-primary/50 active:scale-[0.97] disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none disabled:opacity-100',
        // Destructive variant
        destructive:
          'bg-destructive text-destructive-foreground hover:bg-destructive/90 shadow-sm shadow-destructive/30 active:scale-[0.98]',
        // Outline (legacy compatibility)
        outline:
          'border border-input bg-input-bg shadow-xs hover:bg-accent hover:text-accent-foreground hover:border-foreground/40 active:scale-[0.98]',
        // Secondary variant
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-secondary/90 active:scale-[0.97] disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none disabled:opacity-100',
        // Link variant
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-4 py-2 has-[>svg]:px-3',
        sm: 'h-8 gap-1.5 px-3 has-[>svg]:px-2.5',
        lg: 'h-10 px-6 has-[>svg]:px-4',
        icon: 'size-9',
        'icon-sm': 'size-8',
        'icon-lg': 'size-10',
      },
      radius: {
        none: 'rounded-none',
        sm: 'rounded-sm',
        md: 'rounded-md',
        lg: 'rounded-lg',
        full: 'rounded-full',
      },
    },
    defaultVariants: {
      variant: 'solid',
      size: 'default',
      radius: 'md',
    },
  },
);

function Button({
  className,
  variant = 'solid',
  size = 'default',
  radius = 'md',
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : 'button';

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      data-radius={radius}
      className={cn(buttonVariants({ variant, size, radius, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
