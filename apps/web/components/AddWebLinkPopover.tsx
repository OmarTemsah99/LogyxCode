'use client';

import * as React from 'react';
import { Link2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { normalizeWebLinkUrl } from '@/lib/attachment-types';
import { cn } from '@/lib/utils';

export interface AddWebLinkPopoverProps {
  readonly onAddLink: (url: string, title?: string) => Promise<void> | void;
  readonly disabled?: boolean;
  readonly variant?: 'icon' | 'pill';
  readonly tooltip?: string;
  readonly label?: string;
  readonly triggerClassName?: string;
  readonly align?: 'start' | 'center' | 'end';
}

export function AddWebLinkPopover({
  onAddLink,
  disabled = false,
  variant = 'icon',
  tooltip = 'Add web link',
  label = 'Link',
  triggerClassName,
  align = 'end',
}: AddWebLinkPopoverProps): React.ReactElement {
  const [open, setOpen] = React.useState(false);
  const [url, setUrl] = React.useState('');
  const [title, setTitle] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const urlId = React.useId();
  const titleId = React.useId();

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setError(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    try {
      const normalized = normalizeWebLinkUrl(url);
      setIsSubmitting(true);
      await onAddLink(normalized, title.trim() || undefined);
      setUrl('');
      setTitle('');
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid URL.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const trigger =
    variant === 'pill' ? (
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        className={cn(
          'h-8 gap-1.5 text-xs font-normal text-muted-foreground hover:text-foreground',
          triggerClassName,
        )}
      >
        <Link2 className="size-3.5" aria-hidden="true" />
        <span>{label}</span>
      </Button>
    ) : (
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={disabled}
        aria-label={tooltip}
        className={cn(
          'size-6 text-muted-foreground hover:text-primary',
          triggerClassName,
        )}
      >
        <Link2 className="size-3.5" aria-hidden="true" />
      </Button>
    );

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      {variant === 'icon' ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>{trigger}</PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            {tooltip}
          </TooltipContent>
        </Tooltip>
      ) : (
        <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      )}
      <PopoverContent align={align} className="w-72 p-3">
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor={urlId} className="text-xs font-medium">
              Web URL
            </Label>
            <Input
              id={urlId}
              type="text"
              autoFocus
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (error) setError(null);
              }}
              placeholder="https://example.com/spec"
              className="h-8 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={titleId} className="text-xs font-medium">
              Title <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id={titleId}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Auto-detected from URL"
              className="h-8 text-xs"
            />
          </div>
          {error && (
            <p role="alert" className="text-[11px] text-destructive">
              {error}
            </p>
          )}
          <div className="flex items-center justify-end gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              disabled={isSubmitting}
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="h-7 gap-1.5 text-xs"
              disabled={!url.trim() || isSubmitting}
            >
              {isSubmitting && (
                <Loader2 className="size-3 animate-spin" aria-hidden="true" />
              )}
              Add Link
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
