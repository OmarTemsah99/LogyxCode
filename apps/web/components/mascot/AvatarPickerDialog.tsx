'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ApolloClient } from '@apollo/client';
import { useApolloClient } from '@apollo/client/react';
import { Check, Dices, Loader2, Sparkles, Upload } from 'lucide-react';
import { toast } from 'sonner';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { authClient, useSession } from '@/lib/auth-client';
import {
  MASCOT_AVATARS,
  findMascotPresetByUri,
  getRandomMascotAvatar,
  resolveUserAvatar,
} from '@/lib/mascot-avatars';
import { uploadFile } from '@/lib/upload';
import { cn } from '@/lib/utils';
import { UploadContext } from '@/src/gql/graphql';

export interface AvatarPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentAvatar?: string | null;
  userSeed?: string | null;
  userName?: string | null;
  onAvatarUpdated?: (newAvatarUri: string) => void;
}

const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const AVATAR_MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export function AvatarPickerDialog({
  open,
  onOpenChange,
  currentAvatar,
  userSeed,
  userName,
  onAvatarUpdated,
}: AvatarPickerDialogProps) {
  const { data: session } = useSession();
  const apolloClient = useApolloClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resolvedInitial = resolveUserAvatar(
    currentAvatar ?? session?.user?.image,
    userSeed ?? session?.user?.id ?? session?.user?.email ?? userName,
  );

  const [selectedUri, setSelectedUri] = useState<string>(resolvedInitial);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedUri(resolvedInitial);
    }
  }, [open, resolvedInitial]);

  const activePreset = findMascotPresetByUri(selectedUri);

  const handleSurpriseMe = () => {
    const randomPreset = getRandomMascotAvatar(selectedUri);
    setSelectedUri(randomPreset.dataUri);
  };

  const handleSaveMascot = async () => {
    setIsSaving(true);
    try {
      if (session?.user) {
        const res = await authClient.updateUser({
          image: selectedUri,
        });
        if (res.error) {
          throw new Error(res.error.message || 'Failed to update avatar');
        }
      }
      onAvatarUpdated?.(selectedUri);
      toast.success(
        activePreset
          ? `Equipped "${activePreset.name}" mascot avatar!`
          : 'Profile picture updated!',
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to update avatar',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleCustomFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!AVATAR_TYPES.includes(file.type)) {
      toast.error('Avatar must be JPEG, PNG or WebP');
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      toast.error('Avatar must be under 5 MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (dataUrl) {
        setSelectedUri(dataUrl);
        onAvatarUpdated?.(dataUrl);
      }
    };
    reader.readAsDataURL(file);

    if (!session?.user) {
      toast.success('Previewing custom photo in sandbox mode');
      onOpenChange(false);
      return;
    }

    setIsUploading(true);
    try {
      const uploaded = await uploadFile(
        apolloClient as ApolloClient,
        file,
        UploadContext.UserAvatar,
      );
      if (uploaded?.url) {
        await authClient.updateUser({ image: uploaded.url });
        onAvatarUpdated?.(uploaded.url);
      }
      toast.success('Custom profile photo uploaded!');
      onOpenChange(false);
    } catch {
      toast.error('Failed to upload custom avatar');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl bg-card/95 backdrop-blur-xl border-primary/20">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-bold">
            <Sparkles className="h-5 w-5 text-primary" />
            Choose Your Logy Mascot or Upload Photo
          </DialogTitle>
          <DialogDescription>
            Pick a custom neural brain-bot persona or upload your own photo.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-5 py-2">
          {/* Active Preview Banner */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-xl border border-primary/20 bg-primary/5 p-4">
            <div className="flex items-center gap-4">
              <div className="relative">
                <Avatar className="h-16 w-16 rounded-2xl ring-2 ring-primary/40 shadow-lg">
                  <AvatarImage src={selectedUri} alt="Selected avatar" />
                  <AvatarFallback className="rounded-2xl font-bold">
                    {(userName || 'LY').substring(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                {isUploading && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-scrim">
                    <Loader2 className="h-5 w-5 animate-spin text-porcelain" />
                  </div>
                )}
              </div>
              <div className="space-y-1 text-center sm:text-left">
                <div className="flex items-center justify-center sm:justify-start gap-2">
                  <span className="font-semibold text-base text-foreground">
                    {activePreset ? activePreset.name : 'Custom Photo'}
                  </span>
                  <Badge
                    variant="secondary"
                    className="font-mono text-[10px] uppercase tracking-wider"
                  >
                    {activePreset ? activePreset.badge : 'UPLOADED'}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {activePreset
                    ? activePreset.tagline
                    : 'Your personal uploaded profile image'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSurpriseMe}
                className="gap-1.5 text-xs"
              >
                <Dices className="h-3.5 w-3.5 text-primary" />
                Surprise Me
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="gap-1.5 text-xs"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Photo
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleCustomFileChange}
              />
            </div>
          </div>

          {/* Curated Mascot & Mood Presets Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 max-h-[360px] overflow-y-auto pr-1">
            {MASCOT_AVATARS.map((preset) => {
              const isSelected = selectedUri === preset.dataUri;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`mascot-preset-${preset.id}`}
                  onClick={() => setSelectedUri(preset.dataUri)}
                  className={cn(
                    'group relative flex flex-col items-center gap-2 rounded-xl border p-2.5 text-center transition-all cursor-pointer',
                    isSelected
                      ? 'border-primary bg-primary/10 ring-2 ring-primary/30 shadow-md'
                      : 'border-border/60 bg-background/40 hover:border-primary/40 hover:bg-muted/40',
                  )}
                >
                  {isSelected && (
                    <span className="absolute top-1.5 right-1.5 z-10 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  )}
                  <Avatar className="h-14 w-14 rounded-xl transition-transform duration-200 group-hover:scale-105 shadow-sm">
                    <AvatarImage src={preset.dataUri} alt={preset.name} />
                    <AvatarFallback className="rounded-xl">LY</AvatarFallback>
                  </Avatar>
                  <div className="space-y-0.5 w-full min-w-0">
                    <p className="text-xs font-semibold leading-tight text-foreground truncate">
                      {preset.name}
                    </p>
                    <p className="font-mono text-[10px] text-muted-foreground truncate">
                      {preset.mood ? `${preset.mood} · ${preset.asciiEyes}` : preset.asciiEyes}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </DialogBody>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={isSaving || isUploading}
            onClick={handleSaveMascot}
            data-testid="save-mascot-avatar-btn"
          >
            {isSaving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              'Equip Selected Avatar'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
