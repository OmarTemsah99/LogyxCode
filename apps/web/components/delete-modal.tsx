'use client';

import * as React from 'react';
import { Check, Copy, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface DeleteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  itemName: string;
  title: string;
  description?: string;
  isLoading?: boolean;
}

export function DeleteModal({
  isOpen,
  onClose,
  onConfirm,
  itemName,
  title,
  description = 'This action cannot be undone.',
  isLoading = false,
}: DeleteModalProps) {
  const [confirmName, setConfirmName] = React.useState('');
  const [copied, setCopied] = React.useState(false);
  const copyTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setConfirmName('');
      setCopied(false);
    }
  }, [isOpen]);

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyName = async () => {
    try {
      await navigator.clipboard.writeText(itemName);
      setCopied(true);
      toast.success('Copied name to clipboard');
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Failed to copy name');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (confirmName === itemName) {
      onConfirm();
    }
  };

  const isMatch = confirmName === itemName;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !open && !isLoading && onClose()}
    >
      <DialogContent className="sm:max-w-md">
        <form
          onSubmit={handleSubmit}
          className="flex flex-col flex-1 min-h-0 overflow-hidden"
        >
          <DialogHeader>
            <DialogTitle className="text-destructive">{title}</DialogTitle>
          </DialogHeader>
          <DialogBody className="grid gap-4 py-4">
            <div className="flex flex-col gap-3">
              <p className="text-sm text-muted-foreground select-text">
                {description} To confirm, enter the name below:
              </p>
              <div className="flex items-center justify-between gap-2 rounded-md border border-border/70 bg-muted/40 py-1.5 pl-3 pr-1.5">
                <code
                  data-testid="delete-modal-item-name"
                  className="select-all cursor-text break-all font-mono text-xs font-semibold text-foreground leading-snug"
                >
                  {itemName}
                </code>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="shrink-0 text-muted-foreground hover:text-foreground"
                      aria-label="Copy name"
                      onClick={() => void handleCopyName()}
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={6}>
                    {copied ? 'Copied' : 'Copy name'}
                  </TooltipContent>
                </Tooltip>
              </div>
              <Label htmlFor="confirmName" className="sr-only">
                Type {itemName} to confirm
              </Label>
              <Input
                id="confirmName"
                value={confirmName}
                onChange={(e) => setConfirmName(e.target.value)}
                placeholder={itemName}
                autoComplete="off"
                disabled={isLoading}
                autoFocus
              />
            </div>
          </DialogBody>
          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={!isMatch || isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2
                    className="mr-2 h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  <span>Deleting...</span>
                </>
              ) : (
                <span>Delete</span>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
