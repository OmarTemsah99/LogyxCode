'use client';

import * as React from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Link2,
  MoreVertical,
  Trash2,
  X,
} from 'lucide-react';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Kbd } from '@/components/ui/kbd';
import { Separator } from '@/components/ui/separator';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export interface TicketHeaderBarProps {
  projectName?: string;
  statusLabel: string;
  statusColor: string;
  isCreateMode: boolean;
  readOnly?: boolean;
  ticketId?: string;
  watcherCount: number;
  isWatching: boolean;
  canDelete?: boolean;
  leadingAction?: React.ReactNode;
  titleSlot?: React.ReactNode;
  saveIndicator?: 'idle' | 'saving' | 'saved';
  onProjectClick?: () => void;
  onStatusClick?: () => void;
  onCopyLink?: () => void;
  onCopyId?: () => void;
  onToggleWatch?: () => void;
  onDuplicate?: () => void;
  onRequestDelete?: () => void;
  onClose: () => void;
}

export function TicketHeaderBar({
  projectName = 'Project',
  statusLabel,
  statusColor,
  isCreateMode,
  readOnly = false,
  ticketId,
  watcherCount,
  isWatching,
  canDelete = false,
  leadingAction,
  titleSlot,
  saveIndicator = 'idle',
  onProjectClick,
  onStatusClick,
  onCopyLink,
  onCopyId,
  onToggleWatch,
  onDuplicate,
  onRequestDelete,
  onClose,
}: TicketHeaderBarProps): React.ReactElement {
  const [linkCopied, setLinkCopied] = React.useState(false);
  const copyTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyLinkClick = () => {
    onCopyLink?.();
    setLinkCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setLinkCopied(false);
    }, 1500);
  };

  const hasOverflowItems =
    Boolean(ticketId && onCopyId) ||
    (!readOnly && Boolean(onDuplicate)) ||
    (!readOnly && canDelete && Boolean(onRequestDelete));

  return (
    <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-2.5 border-b border-border bg-background shrink-0 min-w-0">
      {titleSlot}

      {/* Left: optional leading action + ShadCN Breadcrumb */}
      <div className="flex items-center gap-1.5 min-w-0 flex-1 text-xs">
        {leadingAction}
        <Breadcrumb className="min-w-0">
          <BreadcrumbList className="flex-nowrap gap-1 sm:gap-1.5 text-xs min-w-0">
            <BreadcrumbItem className="min-w-0">
              {onProjectClick ? (
                <BreadcrumbLink asChild>
                  <button
                    type="button"
                    onClick={onProjectClick}
                    className="truncate font-medium text-muted-foreground transition-colors hover:text-foreground max-w-[160px]"
                  >
                    {projectName}
                  </button>
                </BreadcrumbLink>
              ) : (
                <span className="truncate font-medium text-muted-foreground max-w-[160px]">
                  {projectName}
                </span>
              )}
            </BreadcrumbItem>
            <BreadcrumbSeparator className="shrink-0 text-muted-foreground/60" />
            <BreadcrumbItem className="min-w-0">
              {isCreateMode ? (
                <BreadcrumbPage className="truncate font-semibold text-foreground">
                  New Ticket
                </BreadcrumbPage>
              ) : !readOnly && onStatusClick ? (
                <button
                  type="button"
                  data-testid="ticket-header-status-breadcrumb"
                  onClick={onStatusClick}
                  className="inline-flex min-w-0 items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[11px] font-medium transition-opacity hover:opacity-85"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${statusColor} 14%, transparent)`,
                    borderColor: `color-mix(in srgb, ${statusColor} 38%, transparent)`,
                    color: `color-mix(in srgb, ${statusColor} 68%, var(--foreground))`,
                  }}
                >
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: statusColor }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{statusLabel}</span>
                </button>
              ) : (
                <span
                  className="inline-flex min-w-0 items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[11px] font-medium"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${statusColor} 14%, transparent)`,
                    borderColor: `color-mix(in srgb, ${statusColor} 38%, transparent)`,
                    color: `color-mix(in srgb, ${statusColor} 68%, var(--foreground))`,
                  }}
                >
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: statusColor }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{statusLabel}</span>
                </span>
              )}
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      {/* Right: save indicator + grouped ticket actions + divider + close chrome */}
      <div className="flex shrink-0 items-center gap-1">
        {!isCreateMode && saveIndicator !== 'idle' && (
          <span
            role="status"
            aria-live="polite"
            data-testid="ticket-save-indicator"
            className="hidden sm:inline mr-1.5 text-[11px] text-muted-foreground tabular-nums"
          >
            {saveIndicator === 'saving' ? 'Saving…' : 'Saved'}
          </span>
        )}
        {!isCreateMode && (
          <>
            <div
              role="group"
              aria-label="Ticket actions"
              className="flex items-center gap-1"
            >
              {onCopyLink && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      data-testid="ticket-copy-link-button"
                      onClick={handleCopyLinkClick}
                      aria-label="Copy ticket link"
                      className="size-7 text-muted-foreground hover:text-foreground"
                    >
                      {linkCopied ? (
                        <Check
                          className="size-3.5 text-success"
                          aria-hidden="true"
                        />
                      ) : (
                        <Link2 className="size-3.5" aria-hidden="true" />
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={6}>
                    {linkCopied ? 'Copied!' : 'Copy ticket link'}
                  </TooltipContent>
                </Tooltip>
              )}

              {onToggleWatch && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      data-testid="ticket-header-watch-button"
                      aria-label={
                        isWatching ? 'Stop watching ticket' : 'Watch ticket'
                      }
                      aria-pressed={isWatching}
                      onClick={onToggleWatch}
                      className={cn(
                        'h-7 gap-1 px-2 text-xs tabular-nums',
                        isWatching
                          ? 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {isWatching ? (
                        <EyeOff className="size-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="size-3.5" aria-hidden="true" />
                      )}
                      <span>{watcherCount}</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent
                    side="bottom"
                    sideOffset={6}
                    className="flex items-center gap-1.5"
                  >
                    <span>
                      {isWatching ? 'Stop watching ticket' : 'Watch ticket'}
                    </span>
                    <Kbd>W</Kbd>
                  </TooltipContent>
                </Tooltip>
              )}

              {hasOverflowItems && (
                <DropdownMenu>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          data-testid="ticket-overflow-menu-trigger"
                          aria-label="More ticket actions"
                          className="size-7 text-muted-foreground hover:text-foreground"
                        >
                          <MoreVertical
                            className="size-3.5"
                            aria-hidden="true"
                          />
                        </Button>
                      </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" sideOffset={6}>
                      More actions
                    </TooltipContent>
                  </Tooltip>
                  <DropdownMenuContent align="end" className="w-48">
                    {ticketId && onCopyId && (
                      <DropdownMenuItem onSelect={onCopyId}>
                        <Copy className="size-4" aria-hidden="true" />
                        Copy ticket ID
                      </DropdownMenuItem>
                    )}
                    {!readOnly && onDuplicate && (
                      <DropdownMenuItem onSelect={onDuplicate}>
                        <Copy className="size-4" aria-hidden="true" />
                        Duplicate ticket
                      </DropdownMenuItem>
                    )}
                    {!readOnly && canDelete && onRequestDelete && (
                      <>
                        {(Boolean(ticketId && onCopyId) ||
                          Boolean(onDuplicate)) && <DropdownMenuSeparator />}
                        <DropdownMenuItem
                          onSelect={onRequestDelete}
                          className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                          Delete ticket
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            <Separator
              orientation="vertical"
              decorative={false}
              className="mx-1 h-4"
            />
          </>
        )}

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onClose}
              aria-label="Close ticket dialog"
              className="size-7 text-muted-foreground hover:text-foreground shrink-0"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent
            side="bottom"
            sideOffset={6}
            className="flex items-center gap-1.5"
          >
            <span>Close</span>
            <Kbd>Esc</Kbd>
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}
