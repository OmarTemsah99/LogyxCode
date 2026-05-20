'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PendingMove } from '@/hooks/useDragAndDrop';
import { ArrowRight, File, FolderIcon, Loader2 } from 'lucide-react';

interface MoveConfirmationModalProps {
  pendingMove: PendingMove | null;
  onClose: () => void;
  onConfirm: () => void;
  loading?: boolean;
}

export function MoveConfirmationModal({
  pendingMove,
  onClose,
  onConfirm,
  loading,
}: MoveConfirmationModalProps) {
  if (!pendingMove) return null;

  const Icon = pendingMove.type === 'document' ? File : FolderIcon;

  return (
    <Dialog
      open={!!pendingMove}
      onOpenChange={(open) => !open && !loading && onClose()}
    >
      <DialogContent className="sm:max-w-fit">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Confirm Move
          </DialogTitle>
          <DialogDescription>
            Are you sure you want to move this {pendingMove.type}?
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-4">
          <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50 border">
            <Icon className="h-5 w-5 text-primary" />
            <span className="font-medium truncate">{pendingMove.name}</span>
          </div>

          <div className="flex items-center justify-between px-4">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground uppercase font-semibold">
                From
              </span>
              <span className="text-sm font-medium">
                {pendingMove.oldParentName}
              </span>
            </div>
            <ArrowRight className="h-4 w-4 text-muted-foreground" />
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground uppercase font-semibold">
                To
              </span>
              <span className="text-sm font-medium text-primary">
                {pendingMove.newParentName}
              </span>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="min-w-[80px]"
          >
            {loading && (
              <Loader2
                className="mr-2 h-4 w-4 animate-spin"
                aria-hidden="true"
              />
            )}
            <span aria-hidden="true">{loading ? 'Moving...' : 'Confirm'}</span>
            <span className="sr-only">{loading ? 'Moving...' : 'Confirm'}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
