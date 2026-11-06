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
import { Input } from '@/components/ui/input';
import {
  decryptDualSlotVault,
  encryptWithDualSlotVault,
  type DualSlotVaultEnvelope,
} from '@/lib/client-e2ee';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import React, { useState } from 'react';
import { toast } from 'sonner';
import { LogyMascot, type LogyMood } from '@/components/mascot/LogyMascot';

export interface VaultLockDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly isLocked: boolean;
  readonly lockedEnvelope?: DualSlotVaultEnvelope | null;
  readonly currentPayload: unknown;
  readonly entityLabel: string;
  readonly onApplyEncryptedEnvelope: (envelope: DualSlotVaultEnvelope) => Promise<void> | void;
  readonly onApplyUnlockedPayload: (payload: unknown) => Promise<void> | void;
}

export function VaultLockDialog(
  props: VaultLockDialogProps,
): React.ReactElement {
  const {
    open,
    onOpenChange,
    isLocked,
    lockedEnvelope,
    currentPayload,
    entityLabel,
    onApplyEncryptedEnvelope,
    onApplyUnlockedPayload,
  } = props;

  const [secretInput, setSecretInput] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const [vaultError, setVaultError] = useState(false);
  const [generatedRecoveryKey, setGeneratedRecoveryKey] = useState<string | null>(
    null,
  );
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const [busy, setBusy] = useState(false);

  let vaultMood: LogyMood = 'guarded';
  if (busy) {
    vaultMood = 'thinking';
  } else if (vaultError) {
    vaultMood = 'error';
  } else if (generatedRecoveryKey && copiedRecovery) {
    vaultMood = 'happy';
  } else if (!generatedRecoveryKey && (inputFocused || secretInput.length > 0)) {
    vaultMood = showSecret ? 'password-peek' : 'password-hidden';
  }

  const handleClose = (nextOpen: boolean): void => {
    if (!nextOpen) {
      setSecretInput('');
      setShowSecret(false);
      setInputFocused(false);
      setVaultError(false);
      setGeneratedRecoveryKey(null);
      setCopiedRecovery(false);
    }
    onOpenChange(nextOpen);
  };

  const handleLock = async (): Promise<void> => {
    if (secretInput.trim().length < 4) {
      setVaultError(true);
      toast.error('Passphrase must be at least 4 characters');
      return;
    }
    setVaultError(false);
    setBusy(true);
    try {
      const { envelope, recoveryKey } = await encryptWithDualSlotVault(
        currentPayload,
        secretInput,
      );
      await onApplyEncryptedEnvelope(envelope);
      setGeneratedRecoveryKey(recoveryKey);
      setSecretInput('');
      toast.success(`${entityLabel} locked with zero-knowledge AES-256-GCM`);
    } catch (err) {
      setVaultError(true);
      toast.error(
        err instanceof Error ? err.message : 'Failed to encrypt with vault key',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleUnlock = async (): Promise<void> => {
    if (!lockedEnvelope || !secretInput.trim()) return;
    setVaultError(false);
    setBusy(true);
    try {
      const unlocked = await decryptDualSlotVault(
        lockedEnvelope,
        secretInput.trim(),
      );
      await onApplyUnlockedPayload(unlocked);
      setSecretInput('');
      toast.success(`${entityLabel} unlocked`);
      handleClose(false);
    } catch {
      setVaultError(true);
      toast.error('Invalid passphrase or recovery key');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyRecovery = async (): Promise<void> => {
    if (!generatedRecoveryKey || typeof navigator === 'undefined') return;
    await navigator.clipboard.writeText(generatedRecoveryKey);
    setCopiedRecovery(true);
    toast.success('Emergency Recovery Key copied to clipboard');
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isLocked ? (
              <Unlock className="h-5 w-5 text-emerald-400" />
            ) : (
              <ShieldCheck className="h-5 w-5 text-indigo-400" />
            )}
            {isLocked
              ? `Unlock Zero-Knowledge ${entityLabel}`
              : `Zero-Knowledge Vault Lock (${entityLabel})`}
          </DialogTitle>
        </DialogHeader>

        <DialogBody className="space-y-4 py-4">
          <div className="flex justify-center pb-1">
            <LogyMascot mood={vaultMood} size={68} />
          </div>
          {generatedRecoveryKey ? (
            <div className="space-y-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
                <KeyRound className="h-4 w-4" />
                Save Your Emergency Recovery Key
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Your {entityLabel.toLowerCase()} is now encrypted in the browser with{' '}
                <code className="text-foreground">AES-256-GCM</code>. If you ever
                forget your passphrase, this recovery key is the only other way to
                unlock it:
              </p>
              <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-background/90 px-3 py-2 font-mono text-xs text-foreground">
                <span className="truncate select-all">{generatedRecoveryKey}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => void handleCopyRecovery()}
                  aria-label="Copy emergency recovery key"
                >
                  {copiedRecovery ? (
                    <Check className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
          ) : isLocked ? (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Enter your vault passphrase—or paste your{' '}
                <code className="text-foreground">lyx-rec-...</code> Emergency
                Recovery Key—to decrypt this {entityLabel.toLowerCase()} in your
                browser.
              </p>
              <div className="relative">
                <Input
                  type={showSecret ? 'text' : 'password'}
                  placeholder="Passphrase or lyx-rec-... recovery key"
                  value={secretInput}
                  onFocus={() => setInputFocused(true)}
                  onBlur={() => setInputFocused(false)}
                  onChange={(e) => {
                    setSecretInput(e.target.value);
                    if (vaultError) setVaultError(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleUnlock();
                  }}
                  className="pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowSecret((prev) => !prev)}
                  className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent text-muted-foreground hover:text-foreground"
                  aria-label={showSecret ? 'Hide passphrase' : 'Show passphrase'}
                >
                  {showSecret ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-muted-foreground">
                In addition to default per-workspace <code className="text-foreground">AES-256-GCM</code>{' '}
                envelope encryption at rest, you can lock this {entityLabel.toLowerCase()}{' '}
                with a client-side zero-knowledge passphrase. An Emergency Recovery Key
                will also be generated so you never get locked out.
              </p>
              <div className="relative">
                <Input
                  type={showSecret ? 'text' : 'password'}
                  placeholder="Create a vault passphrase (min 4 chars)"
                  value={secretInput}
                  onFocus={() => setInputFocused(true)}
                  onBlur={() => setInputFocused(false)}
                  onChange={(e) => {
                    setSecretInput(e.target.value);
                    if (vaultError) setVaultError(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleLock();
                  }}
                  className="pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowSecret((prev) => !prev)}
                  className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent text-muted-foreground hover:text-foreground"
                  aria-label={showSecret ? 'Hide passphrase' : 'Show passphrase'}
                >
                  {showSecret ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </Button>
              </div>
            </div>
          )}
        </DialogBody>

        <DialogFooter>
          {generatedRecoveryKey ? (
            <Button onClick={() => handleClose(false)}>Done</Button>
          ) : (
            <>
              <Button variant="bordered" onClick={() => handleClose(false)}>
                Cancel
              </Button>
              {isLocked ? (
                <Button
                  disabled={busy || !secretInput.trim()}
                  onClick={() => void handleUnlock()}
                >
                  <Unlock className="mr-1.5 h-4 w-4" />
                  Unlock
                </Button>
              ) : (
                <Button
                  disabled={busy || secretInput.trim().length < 4}
                  onClick={() => void handleLock()}
                >
                  <Lock className="mr-1.5 h-4 w-4" />
                  Encrypt &amp; Generate Recovery Key
                </Button>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
