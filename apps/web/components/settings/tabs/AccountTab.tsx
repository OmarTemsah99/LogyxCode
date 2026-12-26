'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Camera,
  Loader2,
  LogOut,
  Pencil,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { VerificationNotice } from '@/components/auth/verification-notice';
import { AvatarPickerDialog } from '@/components/mascot/AvatarPickerDialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authClient, signOut, useSession } from '@/lib/auth-client';
import { resolveUserAvatar } from '@/lib/mascot-avatars';
import { cn } from '@/lib/utils';
import { useUIStore } from '@/store/useUIStore';
import { useRegisterSettingsDirty } from '../settings-dirty-context';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getGraphemeInitials(rawName: string): string {
  const trimmed = rawName.trim();
  if (!trimmed) return 'LX';
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const first = Array.from(parts[0] ?? '')[0] ?? '';
    const second = Array.from(parts[1] ?? '')[0] ?? '';
    return `${first}${second}`.toUpperCase();
  }
  return Array.from(trimmed).slice(0, 2).join('').toUpperCase();
}

export interface AccountTabProps {
  readonly isDesktop: boolean;
}

export function AccountTab({ isDesktop }: AccountTabProps): React.ReactElement {
  const router = useRouter();
  const closeSettings = useUIStore((s) => s.closeSettings);
  const { data: session, isPending } = useSession();

  const [optimisticAvatar, setOptimisticAvatar] = useState<string | null>(null);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);
  const [isEditingEmail, setIsEditingEmail] = useState(false);
  const [emailDraft, setEmailDraft] = useState('');
  const [isSavingEmail, setIsSavingEmail] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const sessionUser = session?.user ?? null;
  const savedName = sessionUser?.name ?? '';
  const savedEmail = sessionUser?.email ?? '';
  const isNameDirty =
    sessionUser !== null && isEditingName && nameDraft !== savedName;
  const isEmailDirty =
    sessionUser !== null && isEditingEmail && emailDraft !== savedEmail;

  const handleSaveName = async (): Promise<void> => {
    if (!sessionUser) return;
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      toast.error('Display name cannot be empty.');
      return;
    }
    setIsSavingName(true);
    try {
      const result = await authClient.updateUser({ name: trimmed });
      if (result?.error) {
        toast.error(result.error.message || 'Failed to update display name');
        return;
      }
      toast.success('Display name updated');
      setIsEditingName(false);
    } catch {
      toast.error('Failed to update display name');
    } finally {
      setIsSavingName(false);
    }
  };

  const handleSaveEmail = async (): Promise<void> => {
    if (!sessionUser) return;
    const normalized = emailDraft.trim().toLowerCase();
    if (!normalized || !EMAIL_RE.test(normalized)) {
      toast.error('Please enter a valid email address.');
      return;
    }
    if (normalized === savedEmail.toLowerCase()) {
      setIsEditingEmail(false);
      return;
    }
    setIsSavingEmail(true);
    try {
      const result = await authClient.changeEmail({
        newEmail: normalized,
        callbackURL: '/workspace',
      });
      if (result?.error) {
        toast.error(result.error.message || 'Failed to update email address');
        return;
      }
      if (isDesktop) {
        toast.success('Email updated');
      } else if (sessionUser.emailVerified) {
        toast.success(
          `Verification email sent to ${normalized}. Check your inbox to confirm.`,
        );
      } else {
        toast.success(
          `Email updated. Check your inbox to verify ${normalized}.`,
        );
      }
      setIsEditingEmail(false);
    } catch {
      toast.error('Failed to update email address');
    } finally {
      setIsSavingEmail(false);
    }
  };

  const handleSaveAllDirty = async (): Promise<void> => {
    if (isNameDirty) {
      await handleSaveName();
    }
    if (isEmailDirty) {
      await handleSaveEmail();
    }
  };

  const handleResetAllDirty = (): void => {
    if (isNameDirty) {
      setNameDraft(savedName);
      setIsEditingName(false);
    }
    if (isEmailDirty) {
      setEmailDraft(savedEmail);
      setIsEditingEmail(false);
    }
  };

  useRegisterSettingsDirty('account', {
    isDirty: isNameDirty || isEmailDirty,
    isSaving: isSavingName || isSavingEmail,
    onSave: handleSaveAllDirty,
    onReset: handleResetAllDirty,
  });

  if (isPending) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2
          className="h-5 w-5 animate-spin text-muted-foreground"
          aria-hidden="true"
        />
      </div>
    );
  }

  if (!sessionUser) {
    return (
      <div className="rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 p-6 text-center space-y-3">
        <h3 className="text-sm font-semibold">Not signed in</h3>
        <p className="text-xs text-muted-foreground">
          Sign in to customize your profile, avatar, and synced account details.
        </p>
        <Button asChild size="sm">
          <Link href="/login" onClick={closeSettings}>
            Sign In
          </Link>
        </Button>
      </div>
    );
  }

  const user = sessionUser;
  const currentAvatar = resolveUserAvatar(
    optimisticAvatar || user.image,
    user.id || user.email || user.name,
  );
  const initials = getGraphemeInitials(user.name || user.email || 'LX');

  const handleStartEditName = (): void => {
    setNameDraft(user.name ?? '');
    setIsEditingName(true);
  };

  const handleStartEditEmail = (): void => {
    setEmailDraft(user.email ?? '');
    setIsEditingEmail(true);
  };

  const handleSignOut = async (): Promise<void> => {
    setIsSigningOut(true);
    try {
      await signOut({
        fetchOptions: {
          onSuccess: () => {
            closeSettings();
            router.push('/login');
          },
        },
      });
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="overflow-hidden rounded-xl border border-border/60 bg-card/70 dark:bg-card/55">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/50 bg-muted/20 dark:bg-background/30 p-5 min-w-0">
          <div className="flex flex-wrap items-center gap-3.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setAvatarPickerOpen(true)}
              aria-label="Change profile avatar"
              className="group relative rounded-2xl ring-1 ring-border/70 overflow-hidden shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Avatar className="h-16 w-16 rounded-2xl">
                <AvatarImage src={currentAvatar} alt={user.name || 'User'} />
                <AvatarFallback className="rounded-2xl text-lg font-semibold">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <span className="absolute inset-0 flex items-center justify-center bg-scrim opacity-0 transition-opacity group-hover:opacity-100">
                <Camera className="h-5 w-5 text-porcelain" aria-hidden="true" />
              </span>
            </button>

            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="min-w-0 text-base font-semibold leading-tight text-foreground truncate">
                {user.name || 'Unnamed User'}
              </h3>
              <p className="min-w-0 text-xs text-muted-foreground truncate">
                {user.email}
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={() => setAvatarPickerOpen(true)}
          >
            <Camera
              className="h-3.5 w-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            <span>Change Avatar</span>
          </Button>
        </div>

        <div className="p-5">
          <div className="divide-y divide-border/60 rounded-lg border border-border/60 bg-background/50">
            <div className="p-3.5 space-y-1 min-w-0">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Display Name
              </div>
              {isEditingName ? (
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-h-9">
                  <Input
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    aria-label="Display name"
                    className="h-9 min-w-0 flex-1 text-sm"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        void handleSaveName();
                      }
                      if (e.key === 'Escape') {
                        e.stopPropagation();
                        setIsEditingName(false);
                      }
                    }}
                  />
                  <div className="flex items-center justify-end gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8"
                      disabled={isSavingName}
                      onClick={() => setIsEditingName(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      variant="solid"
                      size="sm"
                      className="h-8 min-w-[4.5rem]"
                      disabled={isSavingName}
                      onClick={() => void handleSaveName()}
                    >
                      {isSavingName && (
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      )}
                      <span>Save</span>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 min-h-9 min-w-0">
                  <p className="min-w-0 flex-1 text-sm font-medium text-foreground truncate">
                    {user.name || 'Unnamed User'}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 shrink-0"
                    aria-label="Edit display name"
                    onClick={handleStartEditName}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </Button>
                </div>
              )}
            </div>

            <div className="p-3.5 space-y-1 min-w-0">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Email
              </div>
              {isEditingEmail ? (
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-h-9">
                  <Input
                    type="email"
                    value={emailDraft}
                    onChange={(e) => setEmailDraft(e.target.value)}
                    aria-label="Email address"
                    className="h-9 min-w-0 flex-1 text-sm"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        void handleSaveEmail();
                      }
                      if (e.key === 'Escape') {
                        e.stopPropagation();
                        setIsEditingEmail(false);
                      }
                    }}
                  />
                  <div className="flex items-center justify-end gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8"
                      disabled={isSavingEmail}
                      onClick={() => setIsEditingEmail(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      variant="solid"
                      size="sm"
                      className="h-8 min-w-[4.5rem]"
                      disabled={isSavingEmail}
                      onClick={() => void handleSaveEmail()}
                    >
                      {isSavingEmail && (
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      )}
                      <span>Save</span>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 min-h-9 min-w-0">
                  <p className="min-w-0 flex-1 text-sm text-foreground truncate">
                    {user.email}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 shrink-0"
                    aria-label="Edit email"
                    onClick={handleStartEditEmail}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </Button>
                </div>
              )}
              {!isDesktop && user.emailVerified && (
                <p
                  aria-hidden={!isEditingEmail}
                  className={cn(
                    'min-h-[1rem] text-[11px] leading-4 text-muted-foreground',
                    !isEditingEmail && 'invisible',
                  )}
                >
                  A verification link will be sent to your new email address to
                  confirm the change.
                </p>
              )}
            </div>

            {!isDesktop && (
              <div className="p-3.5 space-y-2.5 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      Verification Status
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Email verification secures invitations and account
                      recovery.
                    </p>
                  </div>
                  {user.emailVerified ? (
                    <Badge
                      variant="outline"
                      className="shrink-0 gap-1 border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    >
                      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      <span>Verified</span>
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="shrink-0 border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                    >
                      Pending
                    </Badge>
                  )}
                </div>
                {!user.emailVerified && (
                  <VerificationNotice email={user.email} />
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {!isDesktop && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border/60 bg-card/70 dark:bg-card/55 p-4 min-w-0">
          <div className="min-w-0 flex-1 space-y-0.5">
            <h4 className="text-sm font-medium text-foreground">Sign Out</h4>
            <p className="text-xs text-muted-foreground">
              End your active browser session on this device.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSigningOut}
            onClick={() => void handleSignOut()}
            className="shrink-0 text-destructive border-destructive/35 hover:bg-destructive/10 hover:text-destructive"
          >
            {isSigningOut ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Sign Out</span>
          </Button>
        </div>
      )}

      <AvatarPickerDialog
        open={avatarPickerOpen}
        onOpenChange={setAvatarPickerOpen}
        currentAvatar={currentAvatar}
        userSeed={user.id || user.email || user.name}
        userName={user.name}
        onAvatarUpdated={(newAvatar) => setOptimisticAvatar(newAvatar)}
      />
    </div>
  );
}
