'use client';

import React, { useEffect, useState } from 'react';
import {
  ExternalLink,
  LayoutGrid,
  Loader2,
  Shield,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { DOCS_PATHS, openDocumentationLink } from '@/lib/external-docs';
import {
  getCapabilityMetadata,
  summarizeCapabilityRisk,
  type CapabilityRiskLevel,
  type PluginCapability,
  type PluginManifest,
  type PluginTrustStatus,
  type PluginUiContribution,
  type PluginUiSlot,
} from '@logyx/plugin-sdk';

export const PLUGIN_UI_SLOT_LABELS: Record<PluginUiSlot, string> = {
  'kanban-header': 'Kanban Header',
  'workspace-header': 'Workspace Header',
  'document-toolbar': 'Document Toolbar',
  'command-palette': 'Command Palette',
};

export interface PluginCapabilityDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly manifest: PluginManifest | null;
  readonly source: 'marketplace' | 'local' | 'core';
  readonly mode: 'install' | 'reapprove' | 'inspect';
  readonly trustStatus: PluginTrustStatus;
  readonly verifiedBy?: string | null;
  readonly trustReason?: string | null;
  readonly integrityValid?: boolean;
  readonly advisoryReason?: string | null;
  readonly isDesktop?: boolean;
  readonly submitting?: boolean;
  readonly onApprove?: (
    approvedPermissions: PluginCapability[],
    options: { acceptUnverifiedRisk: boolean },
  ) => void;
}

const RISK_STYLES: Record<CapabilityRiskLevel, string> = {
  low: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  medium:
    'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300',
  high: 'border-destructive/40 bg-destructive/10 text-destructive',
};

const RISK_LABELS: Record<CapabilityRiskLevel, string> = {
  low: 'Low risk',
  medium: 'Medium risk',
  high: 'High risk',
};

function RiskIcon({ risk }: { risk: CapabilityRiskLevel }): React.ReactElement {
  if (risk === 'high') {
    return <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
  if (risk === 'low') {
    return <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
  return <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />;
}

function TrustBanner({
  trustStatus,
  integrityValid,
  verifiedBy,
  trustReason,
  advisoryReason,
}: {
  readonly trustStatus: PluginTrustStatus;
  readonly integrityValid: boolean;
  readonly verifiedBy?: string | null;
  readonly trustReason?: string | null;
  readonly advisoryReason?: string | null;
}): React.ReactElement {
  if (trustStatus === 'unsafe') {
    return (
      <div
        role="alert"
        className="flex items-start gap-2.5 rounded-md border border-destructive/45 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
      >
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="font-semibold">Blocked — Unsafe Plugin</p>
          <p className="text-[11px] leading-snug opacity-90">
            {advisoryReason ||
              trustReason ||
              'This plugin has been blocked by a LogyxCode security advisory and cannot be installed or enabled.'}
          </p>
        </div>
      </div>
    );
  }

  if (trustStatus === 'verified' && integrityValid) {
    return (
      <div className="flex items-start gap-2.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="font-semibold">Verified Safe</p>
          <p className="text-[11px] leading-snug opacity-90">
            Reviewed by {verifiedBy || 'LogyxCode Security Team'}. Bundle
            SHA-256 integrity check passed.
          </p>
        </div>
      </div>
    );
  }

  const isTampered = !integrityValid;
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-800 dark:text-amber-300"
    >
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="space-y-0.5">
        <p className="font-semibold">
          {isTampered ? 'Tampered / Unverified Bundle' : 'Unverified Plugin'}
        </p>
        <p className="text-[11px] leading-snug opacity-90">
          {isTampered
            ? trustReason ||
              'Bundle SHA-256 digest does not match the reviewed release. Treat this plugin as unverified.'
            : trustReason ||
              'This plugin has not been verified by the LogyxCode Review Team.'}
        </p>
      </div>
    </div>
  );
}

function UiLocationsSection({
  contributions,
}: {
  readonly contributions: readonly PluginUiContribution[];
}): React.ReactElement | null {
  if (contributions.length === 0) {
    return null;
  }
  const uniqueSlots = Array.from(new Set(contributions.map((c) => c.slot)));

  return (
    <div className="space-y-2 rounded-md border border-border/60 bg-muted/20 p-3">
      <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
        <LayoutGrid
          className="h-3.5 w-3.5 text-muted-foreground"
          aria-hidden="true"
        />
        <span>Workspace UI Locations</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {uniqueSlots.map((slot) => (
          <Badge key={slot} variant="secondary" className="text-[10px]">
            {PLUGIN_UI_SLOT_LABELS[slot]}
          </Badge>
        ))}
      </div>
      <ul className="space-y-1 text-[11px] text-muted-foreground">
        {contributions.map((contribution) => (
          <li
            key={contribution.id}
            className="flex items-center justify-between gap-2"
          >
            <span className="truncate text-foreground/90">
              {contribution.label}
            </span>
            <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
              {PLUGIN_UI_SLOT_LABELS[contribution.slot]}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PluginCapabilityDialog(
  props: PluginCapabilityDialogProps,
): React.ReactElement {
  const {
    open,
    onOpenChange,
    manifest,
    source,
    mode,
    trustStatus,
    verifiedBy = null,
    trustReason = null,
    integrityValid = true,
    advisoryReason = null,
    isDesktop = false,
    submitting = false,
    onApprove,
  } = props;

  const [acceptedUnverifiedRisk, setAcceptedUnverifiedRisk] = useState(false);

  const manifestId = manifest?.id ?? null;
  useEffect(() => {
    setAcceptedUnverifiedRisk(false);
  }, [open, manifestId, mode, trustStatus, integrityValid]);

  if (!manifest) {
    return <Dialog open={false} onOpenChange={onOpenChange} />;
  }

  const riskSummary = summarizeCapabilityRisk(manifest.permissions);
  const isUnsafe = trustStatus === 'unsafe';
  const isVerifiedSafe = trustStatus === 'verified' && integrityValid;
  const requiresUnverifiedConsent =
    !isUnsafe && !isVerifiedSafe && mode !== 'inspect';
  const approveLabel =
    mode === 'reapprove' ? 'Approve & Enable' : 'Approve & Install';
  const approveDisabled =
    submitting ||
    !onApprove ||
    (requiresUnverifiedConsent && !acceptedUnverifiedRisk);

  const handleOpenPolicy = (): void => {
    void openDocumentationLink(DOCS_PATHS.pluginsReview, isDesktop).catch(
      (error: unknown) => {
        toast.error(
          error instanceof Error
            ? error.message
            : 'Unable to open Verification & Safety Policy',
        );
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[540px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="truncate">{manifest.name}</span>
            <Badge variant="outline" className="shrink-0 font-mono text-[10px]">
              v{manifest.version}
            </Badge>
            <Badge
              variant="secondary"
              className="shrink-0 text-[10px] capitalize"
            >
              {source}
            </Badge>
          </DialogTitle>
          <DialogDescription>
            {mode === 'inspect'
              ? `Declared capabilities for ${manifest.id} by ${manifest.author}.`
              : mode === 'reapprove'
                ? 'Review permissions and trust status before re-enabling this plugin.'
                : `Review the capabilities requested by ${manifest.author} before activating this plugin.`}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="min-w-0 space-y-3 py-2">
          <TrustBanner
            trustStatus={trustStatus}
            integrityValid={integrityValid}
            verifiedBy={verifiedBy}
            trustReason={trustReason}
            advisoryReason={advisoryReason}
          />

          <div
            className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${RISK_STYLES[riskSummary.highestRisk]}`}
          >
            <RiskIcon risk={riskSummary.highestRisk} />
            <span className="font-medium">
              {RISK_LABELS[riskSummary.highestRisk]}
            </span>
            <span className="text-[11px] opacity-80">
              — {manifest.permissions.length}{' '}
              {manifest.permissions.length === 1
                ? 'capability'
                : 'capabilities'}{' '}
              requested
            </span>
          </div>

          <ScrollArea className="h-[210px] w-full rounded-md border">
            <div className="space-y-2 p-3 pr-4">
              {manifest.permissions.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  This plugin requests zero privileged capabilities.
                </p>
              ) : (
                manifest.permissions.map((cap) => {
                  const meta = getCapabilityMetadata(cap);
                  return (
                    <div
                      key={cap}
                      className="flex items-start justify-between gap-3 rounded-md border border-border/60 bg-muted/20 p-2.5"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-medium text-foreground">
                            {meta.label}
                          </span>
                          <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {meta.id}
                          </code>
                        </div>
                        <p className="text-[11px] leading-snug text-muted-foreground">
                          {meta.description}
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className={`shrink-0 text-[10px] capitalize ${RISK_STYLES[meta.risk]}`}
                      >
                        {meta.risk}
                      </Badge>
                    </div>
                  );
                })
              )}
            </div>
          </ScrollArea>

          <UiLocationsSection contributions={manifest.uiContributions ?? []} />

          <p className="rounded-md border border-border/50 bg-muted/30 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
            Enforced at runtime by{' '}
            <code className="font-mono text-foreground">CapabilityGuard</code>.{' '}
            <code className="font-mono text-foreground">PluginStoragePort</code>{' '}
            is strictly scoped to{' '}
            <code className="font-mono text-foreground">
              {`{ workspaceId, pluginId: "${manifest.id}" }`}
            </code>
            ; undeclared ports throw{' '}
            <code className="font-mono text-foreground">
              CapabilityDeniedError
            </code>
            .
          </p>

          {requiresUnverifiedConsent && (
            <div className="flex items-start gap-2.5 rounded-md border border-amber-500/35 bg-amber-500/5 px-3 py-2.5">
              <Checkbox
                id="plugin-unverified-consent"
                checked={acceptedUnverifiedRisk}
                onCheckedChange={(checked) =>
                  setAcceptedUnverifiedRisk(checked === true)
                }
                className="mt-0.5"
              />
              <Label
                htmlFor="plugin-unverified-consent"
                className="cursor-pointer text-xs font-normal leading-snug text-foreground"
              >
                I understand this plugin is unverified by the LogyxCode Review
                Team and accept the risk of enabling it.
              </Label>
            </div>
          )}

          <div className="flex justify-start">
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto px-0 text-xs"
              onClick={handleOpenPolicy}
            >
              <span>Verification &amp; Safety Policy</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Button>
          </div>
        </DialogBody>

        <DialogFooter>
          {mode === 'inspect' || isUnsafe ? (
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="ghost"
                disabled={submitting}
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={approveDisabled}
                onClick={() =>
                  onApprove?.([...manifest.permissions], {
                    acceptUnverifiedRisk:
                      requiresUnverifiedConsent && acceptedUnverifiedRisk,
                  })
                }
              >
                {submitting && (
                  <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                )}
                {approveLabel}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
