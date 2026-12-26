'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@apollo/client/react';
import {
  CheckCircle2,
  Cloud,
  Crown,
  HardDrive,
  Loader2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useWorkspace } from '@/components/workspace-context';
import {
  acquireSharedDesktopRuntime,
  type RemoteWorkspacePlanStatus,
} from '@/lib/desktop-runtime';
import { GetWorkspacePlanStatusDocument } from '@/src/gql/graphql';
import { useUIStore } from '@/store/useUIStore';

export interface PlanTabProps {
  readonly isDesktop: boolean;
}

type CloudSubscriptionPlan = Pick<
  RemoteWorkspacePlanStatus,
  | 'tier'
  | 'isFounderUnlimited'
  | 'isTrialActive'
  | 'trialDaysRemaining'
  | 'maxProjects'
  | 'maxDocuments'
  | 'maxCanvasElements'
  | 'mcpWriteEnabled'
>;

const LOCAL_FEATURES = [
  'Unlimited projects, documents, and folders',
  'Unlimited Thoughts Board canvas elements',
  'Full on-device SQLite storage & Markdown vault mirror',
  'Full 34-tool MCP server integration',
];

const numberFormatter = new Intl.NumberFormat('en-US');

const TIER_LABELS: Record<string, string> = {
  LOCAL_UNLIMITED: 'Local Unlimited',
  PRO_TRIAL: 'Pro Trial',
  FREE: 'Free',
  STARTER: 'Starter',
  PRO: 'Pro',
  TEAM: 'Team',
  ENTERPRISE: 'Enterprise',
  FOUNDER_UNLIMITED: 'Founder Unlimited',
};

function formatTierLabel(tier: string): string {
  const known = TIER_LABELS[tier];
  if (known) return known;
  return tier
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join(' ');
}

function formatTierBadge(tier: string): string {
  if (tier === 'LOCAL_UNLIMITED' || tier === 'PRO') {
    return tier;
  }
  return formatTierLabel(tier);
}

function formatLimit(limit: number): string {
  return limit > 100_000 ? 'Unlimited' : numberFormatter.format(limit);
}

function LocalUnlimitedCard(): React.ReactElement {
  return (
    <section className="rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-2 text-emerald-600 dark:text-emerald-400">
            <HardDrive className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-foreground">
              Local Unlimited — Free Forever
            </h3>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Local and self-hosted workspaces include every core feature with
              no quotas, subscriptions, or countdowns.
            </p>
          </div>
        </div>
        <Badge
          variant="outline"
          className="border-emerald-500/30 bg-emerald-500/10 font-mono text-[10px] text-emerald-600 dark:text-emerald-400"
        >
          LOCAL_UNLIMITED
        </Badge>
      </div>

      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
        {LOCAL_FEATURES.map((feature) => (
          <li
            key={feature}
            className="flex items-center gap-2 text-xs text-foreground"
          >
            <CheckCircle2
              className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <span>{feature}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function OptionalSyncCard({
  isDesktop,
  onOpenSync,
  onCloseModal,
}: {
  readonly isDesktop: boolean;
  readonly onOpenSync: () => void;
  readonly onCloseModal: () => void;
}): React.ReactElement {
  return (
    <section className="rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 p-5 space-y-3">
      <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Cloud className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        <span>Optional Cloud, Self-Hosted, or LAN Sync</span>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Want multi-device sync, team invitations, and real-time collaboration?
        Connect a local network (LAN) host, your own self-hosted server, or
        LogyxCode Cloud whenever you&apos;re ready.
      </p>
      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        <Button asChild variant="ghost" size="sm">
          <Link href="/pricing" onClick={onCloseModal}>
            Explore Cloud Plans
          </Link>
        </Button>
        {isDesktop && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenSync}
          >
            Configure Server &amp; Sync
          </Button>
        )}
      </div>
    </section>
  );
}

function CloudSubscriptionCard({
  plan,
  description,
  onCloseModal,
}: {
  readonly plan: CloudSubscriptionPlan;
  readonly description: string;
  readonly onCloseModal: () => void;
}): React.ReactElement {
  return (
    <section className="rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            {plan.isFounderUnlimited ? (
              <Crown className="h-4 w-4 text-amber-500" aria-hidden="true" />
            ) : (
              <Sparkles
                className="h-4 w-4 text-muted-foreground"
                aria-hidden="true"
              />
            )}
            <h3 className="text-base font-semibold text-foreground">
              {plan.isFounderUnlimited
                ? 'Founder Unlimited'
                : plan.isTrialActive
                  ? `Pro Trial · ${plan.trialDaysRemaining}d left`
                  : `${formatTierLabel(plan.tier)} Plan`}
            </h3>
          </div>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        <Badge variant="outline" className="font-mono text-[10px]">
          {formatTierBadge(plan.tier)}
        </Badge>
      </div>

      <div className="rounded-lg border border-border/80 bg-muted/25 divide-y divide-border/70 text-xs font-mono tabular-nums">
        <div className="flex items-center justify-between px-3.5 py-2.5">
          <span className="text-muted-foreground">Projects</span>
          <span className="text-foreground">
            {formatLimit(plan.maxProjects)}
          </span>
        </div>
        <div className="flex items-center justify-between px-3.5 py-2.5">
          <span className="text-muted-foreground">Documents</span>
          <span className="text-foreground">
            {formatLimit(plan.maxDocuments)}
          </span>
        </div>
        <div className="flex items-center justify-between px-3.5 py-2.5">
          <span className="text-muted-foreground">Canvas Elements</span>
          <span className="text-foreground">
            {formatLimit(plan.maxCanvasElements)}
          </span>
        </div>
        <div className="flex items-center justify-between px-3.5 py-2.5">
          <span className="text-muted-foreground">MCP Write Access</span>
          <span className="text-foreground">
            {plan.mcpWriteEnabled ? 'Enabled (34 Tools)' : 'Read-Only'}
          </span>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-border/60 bg-muted/25 p-3">
        <ShieldCheck
          className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5"
          aria-hidden="true"
        />
        <p className="text-xs leading-relaxed text-muted-foreground">
          AES-256-GCM per-tenant envelope encryption is active for all
          Documents, Thoughts Board elements, and Kanban Tickets in this
          workspace.
        </p>
      </div>

      {!plan.isFounderUnlimited && (
        <div className="flex justify-end">
          <Button asChild variant="solid" size="sm">
            <Link href="/pricing" onClick={onCloseModal}>
              View Pro &amp; Team Plans
            </Link>
          </Button>
        </div>
      )}
    </section>
  );
}

export function PlanTab({ isDesktop }: PlanTabProps): React.ReactElement {
  const { workspaceId } = useWorkspace();
  const setSettingsSection = useUIStore((s) => s.setSettingsSection);
  const closeSettings = useUIStore((s) => s.closeSettings);
  const [cloudPlan, setCloudPlan] = useState<RemoteWorkspacePlanStatus | null>(
    null,
  );

  const { data, loading } = useQuery(GetWorkspacePlanStatusDocument, {
    variables: { workspaceId: workspaceId ?? '' },
    skip: !workspaceId,
    fetchPolicy: 'cache-first',
  });

  useEffect(() => {
    if (!isDesktop) {
      return;
    }
    let cancelled = false;
    acquireSharedDesktopRuntime()
      .then((rt) => rt.getRemoteCloudPlanStatus())
      .then((remote) => {
        if (!cancelled) {
          setCloudPlan(remote);
        }
      })
      .catch(() => {
        // Ignore offline/unlinked errors and stay on Local Unlimited view.
      });
    return () => {
      cancelled = true;
    };
  }, [isDesktop]);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const plan = data?.workspacePlanStatus;
  if (isDesktop || plan?.tier === 'LOCAL_UNLIMITED') {
    return (
      <div className="space-y-5 max-w-2xl">
        <LocalUnlimitedCard />
        {isDesktop && cloudPlan ? (
          <CloudSubscriptionCard
            plan={cloudPlan}
            description="Active LogyxCode Cloud subscription and quota details."
            onCloseModal={closeSettings}
          />
        ) : (
          <OptionalSyncCard
            isDesktop={isDesktop}
            onOpenSync={() => setSettingsSection('sync')}
            onCloseModal={closeSettings}
          />
        )}
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="rounded-xl border border-border bg-card/50 p-6 text-center space-y-3 max-w-2xl">
        <h3 className="text-sm font-semibold text-foreground">
          No workspace plan loaded
        </h3>
        <p className="text-xs text-muted-foreground">
          Sign in and select a workspace to inspect your plan, quotas, and
          encryption status.
        </p>
        <Button asChild size="sm" variant="outline">
          <Link href="/pricing" onClick={closeSettings}>
            View Plans
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <CloudSubscriptionCard
        plan={plan}
        description="Active subscription and quota details for your current workspace."
        onCloseModal={closeSettings}
      />
    </div>
  );
}
