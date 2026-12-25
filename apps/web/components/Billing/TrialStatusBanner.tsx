'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useWorkspace } from '@/components/workspace-context';
import { GetWorkspacePlanStatusDocument } from '@/src/gql/graphql';
import { useQuery } from '@apollo/client/react';
import { Crown, ShieldCheck, Sparkles } from 'lucide-react';
import Link from 'next/link';
import React, { useState } from 'react';

export function TrialStatusBanner(): React.ReactElement | null {
  const { workspaceId } = useWorkspace();
  const [modalOpen, setModalOpen] = useState(false);

  const { data } = useQuery(GetWorkspacePlanStatusDocument, {
    variables: { workspaceId: workspaceId ?? '' },
    skip: !workspaceId,
    fetchPolicy: 'cache-first',
  });

  const plan = data?.workspacePlanStatus;
  if (!plan || plan.tier === 'LOCAL_UNLIMITED') return null;

  const badgeLabel = plan.isFounderUnlimited
    ? 'Founder Unlimited'
    : plan.isTrialActive
      ? `Pro Trial · ${plan.trialDaysRemaining}d left`
      : plan.tier === 'PRO' || plan.tier === 'TEAM'
        ? `${plan.tier} Plan`
        : 'Free Plan · Upgrade';

  return (
    <>
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-indigo-500/25 bg-indigo-500/10 px-2.5 py-1.5 font-mono text-[11px] text-indigo-300 transition hover:border-indigo-500/45 hover:bg-indigo-500/15"
      >
        <span className="flex items-center gap-1.5 truncate">
          {plan.isFounderUnlimited ? (
            <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          ) : (
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
          )}
          <span className="truncate">{badgeLabel}</span>
        </span>
        <ShieldCheck
          className="h-3.5 w-3.5 shrink-0 text-emerald-400"
          aria-label="AES-256-GCM workspace encryption active"
        />
      </button>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
              Workspace Plan &amp; Encryption Status
            </DialogTitle>
          </DialogHeader>

          <DialogBody className="space-y-4 py-4">
            <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-3">
              <div className="text-xs font-semibold text-emerald-300">
                AES-256-GCM Per-Tenant Envelope Encryption Active
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                All Documents, Thoughts Board elements, Fokeras, and Kanban Tickets in
                this workspace are encrypted at rest with an isolated 256-bit Data
                Encryption Key bound via authenticated AAD to this workspace.
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-border p-3 font-mono text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Current Tier</span>
                <span className="font-semibold text-foreground">{plan.tier}</span>
              </div>
              {plan.isTrialActive && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Trial Remaining</span>
                  <span className="text-indigo-400">
                    {plan.trialDaysRemaining} days
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">MCP Server Write Access</span>
                <span className="text-foreground">
                  {plan.mcpWriteEnabled ? 'Enabled (34 Tools)' : 'Read-Only'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Document Quota</span>
                <span className="text-foreground">
                  {plan.maxDocuments > 100_000 ? 'Unlimited' : plan.maxDocuments}
                </span>
              </div>
            </div>
          </DialogBody>

          <DialogFooter className="flex items-center justify-between gap-2">
            <Button variant="bordered" onClick={() => setModalOpen(false)}>
              Close
            </Button>
            {!plan.isFounderUnlimited && (
              <Button asChild>
                <Link href="/pricing" onClick={() => setModalOpen(false)}>
                  View Pro &amp; Team Plans
                </Link>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
