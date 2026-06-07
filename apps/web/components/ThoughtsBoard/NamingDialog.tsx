'use client';

import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2 } from 'lucide-react';

interface NamingDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (name: string) => void;
  title: string;
  placeholder: string;
  isLoading?: boolean;
  initialValue?: string;
}

export const NamingDialog = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  placeholder,
  isLoading = false,
  initialValue = '',
}: NamingDialogProps) => {
  const [name, setName] = useState(initialValue);

  React.useEffect(() => {
    if (isOpen) {
      setName(initialValue);
    }
  }, [isOpen, initialValue]);

  const handleConfirm = () => {
    if (isLoading || !name.trim()) return;
    onConfirm(name);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="py-4">
          <Label htmlFor="naming-dialog-input" className="sr-only">
            {title}
          </Label>
          <Input
            id="naming-dialog-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={placeholder}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleConfirm();
            }}
          />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={!name.trim() || isLoading}
            className="min-w-24"
          >
            {isLoading ? (
              <>
                <Loader2
                  className="mr-2 h-4 w-4 animate-spin"
                  aria-hidden="true"
                />
                <span aria-hidden="true">Summoning...</span>
              </>
            ) : (
              <span aria-hidden="true">Create</span>
            )}
            <span className="sr-only">
              {isLoading ? 'Summoning...' : 'Create'}
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
