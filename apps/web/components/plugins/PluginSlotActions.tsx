'use client';

import React from 'react';
import {
  Activity,
  BarChart3,
  CheckSquare,
  ClipboardList,
  Clock,
  FileText,
  GitBranch,
  Puzzle,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';
import type { PluginUiIcon, PluginUiSlot } from '@logyx/plugin-sdk';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { useWorkspacePlugins } from './WorkspacePluginsProvider';

export interface PluginSlotActionsProps {
  readonly slot: PluginUiSlot;
  readonly projectId?: string | null;
  readonly documentId?: string | null;
  readonly compact?: boolean;
  readonly className?: string;
}

const PLUGIN_ICON_MAP: Record<
  PluginUiIcon,
  React.ComponentType<{ className?: string }>
> = {
  sparkles: Sparkles,
  'clipboard-list': ClipboardList,
  'bar-chart-3': BarChart3,
  'file-text': FileText,
  'git-branch': GitBranch,
  terminal: Terminal,
  puzzle: Puzzle,
  zap: Zap,
  'check-square': CheckSquare,
  clock: Clock,
  activity: Activity,
};

export function resolvePluginUiIcon(
  icon?: PluginUiIcon,
): React.ComponentType<{ className?: string }> {
  if (!icon) {
    return Puzzle;
  }
  return PLUGIN_ICON_MAP[icon] ?? Puzzle;
}

function getDisabledHint(
  requiresProject: boolean | undefined,
  requiresDocument: boolean | undefined,
  projectId: string | null | undefined,
  documentId: string | null | undefined,
): string | null {
  if (requiresProject && !projectId) {
    return 'Select a project first';
  }
  if (requiresDocument && !documentId) {
    return 'Open a document first';
  }
  return null;
}

export function PluginSlotActions({
  slot,
  projectId,
  documentId,
  compact = false,
  className,
}: PluginSlotActionsProps): React.ReactElement | null {
  const { getSlotContributions, runContribution } = useWorkspacePlugins();
  const items = getSlotContributions(slot);

  if (items.length === 0) {
    return null;
  }

  return (
    <div
      role="group"
      aria-label="Plugin actions"
      className={cn('flex items-center gap-1.5', className)}
    >
      {items.map((item) => {
        const { contribution } = item;
        const Icon = resolvePluginUiIcon(contribution.icon);
        const disabledHint = getDisabledHint(
          contribution.requiresProject,
          contribution.requiresDocument,
          projectId,
          documentId,
        );
        const isDisabled = disabledHint !== null;
        const baseTooltip = contribution.tooltip || contribution.label;
        const tooltipText = disabledHint
          ? `${baseTooltip} (${disabledHint})`
          : baseTooltip;

        const button = (
          <Button
            type="button"
            variant="outline"
            size={compact ? 'icon-sm' : 'sm'}
            disabled={isDisabled}
            aria-label={contribution.label}
            className={compact ? undefined : 'h-8 gap-1.5 text-xs'}
            onClick={() => {
              void runContribution(item, {
                projectId: projectId ?? null,
                documentId: documentId ?? null,
              });
            }}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            {!compact && <span>{contribution.label}</span>}
          </Button>
        );

        return (
          <Tooltip key={`${item.pluginId}:${contribution.id}`}>
            <TooltipTrigger asChild>
              {isDisabled ? (
                <span
                  tabIndex={0}
                  className="inline-flex rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {button}
                </span>
              ) : (
                button
              )}
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              {tooltipText}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}
