'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';

interface ConfirmationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'solid' | 'destructive';
  isLoading?: boolean;
}

export function ConfirmationDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'destructive',
  isLoading = false,
}: ConfirmationDialogProps) {
  const [internalLoading, setInternalLoading] = React.useState(false);

  const handleConfirm = async () => {
    try {
      setInternalLoading(true);
      await onConfirm();
      onClose();
    } catch (error) {
      console.error('Confirmation action failed:', error);
    } finally {
      setInternalLoading(false);
    }
  };

  const actuallyLoading = isLoading || internalLoading;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="sm:max-w-[425px] bg-background/80 backdrop-blur-xl border-[#6155f5]/20 shadow-2xl rounded-2xl p-6"
      >
        <DialogHeader className="flex flex-col items-start gap-4">
          <DialogTitle className="text-xl font-black uppercase tracking-widest text-foreground">
            {title}
          </DialogTitle>
          <DialogDescription className="text-[12px] font-medium text-muted-foreground/80 leading-relaxed">
            {description}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex flex-col sm:flex-row gap-3">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={actuallyLoading}
            className="flex-1 rounded-xl font-black uppercase text-[10px] tracking-widest border-[#6155f5]/20 hover:bg-[#6155f5]/5 transition-all py-6"
          >
            {cancelText}
          </Button>
          <Button
            variant={variant}
            onClick={handleConfirm}
            disabled={actuallyLoading}
            className={`flex-1 rounded-xl font-black uppercase text-[10px] tracking-widest transition-all py-6 ${variant === 'solid' ? 'bg-[#6155f5] hover:bg-[#6155f5]/90 text-white shadow-[0_0_20px_rgba(97,85,245,0.4)]' : ''}`}
          >
            {actuallyLoading ? (
              <>
                <Loader2
                  className="mr-2 h-4 w-4 animate-spin"
                  aria-hidden="true"
                />
                <span aria-hidden="true">Processing...</span>
              </>
            ) : (
              <span aria-hidden="true">{confirmText}</span>
            )}
            <span className="sr-only">
              {actuallyLoading ? 'Processing...' : confirmText}
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
