'use client';

import React, { useState, useEffect } from 'react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useQuery } from '@apollo/client/react';
import {
  TicketStatus,
  TicketPriority,
  GetWorkspaceMembersDocument,
  GetProjectDocument,
} from '@/src/gql/graphql';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Loader2, User } from 'lucide-react';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ticket = any;

interface TicketFormDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  defaultStatus: TicketStatus;
  ticket?: Ticket;
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    description?: string;
    priority?: TicketPriority;
    assigneeId?: string;
    dueDate?: Date;
    status?: TicketStatus;
  }) => Promise<void>;
}

const STATUS_OPTIONS = [
  { value: TicketStatus.Todo, label: 'Todo' },
  { value: TicketStatus.InProgress, label: 'In Progress' },
  { value: TicketStatus.InReview, label: 'In Review' },
  { value: TicketStatus.Completed, label: 'Completed' },
];

const PRIORITY_OPTIONS = [
  { value: TicketPriority.Low, label: 'Low', color: '#22c55e' },
  { value: TicketPriority.Medium, label: 'Medium', color: '#f59e0b' },
  { value: TicketPriority.High, label: 'High', color: '#ef4444' },
  { value: TicketPriority.Urgent, label: 'Urgent', color: '#b91c1c' },
];

export const TicketFormDialog = ({
  open,
  mode,
  defaultStatus,
  ticket,
  projectId,
  onClose,
  onSubmit,
}: TicketFormDialogProps & { projectId: string }) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TicketPriority>(
    TicketPriority.Medium,
  );
  const [status, setStatus] = useState<TicketStatus>(defaultStatus);
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
  const [dueDate, setDueDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 1. Get Project Organization ID
  const { data: projectData } = useQuery(GetProjectDocument, {
    variables: { id: projectId },
    skip: !projectId,
  });

  const workspaceId = projectData?.project?.organizationId;

  // 2. Fetch Members
  const { data: membersData, loading: membersLoading } = useQuery(
    GetWorkspaceMembersDocument,
    {
      variables: { workspaceId: workspaceId ?? '' },
      skip: !workspaceId,
    },
  );

  const members = membersData?.workspaceMembers ?? [];

  // Populate form when editing
  useEffect(() => {
    if (mode === 'edit' && ticket) {
      setTitle(ticket.title || '');
      setDescription(
        typeof ticket.description === 'string' ? ticket.description : '',
      );
      setPriority(ticket.priority || TicketPriority.Medium);
      setStatus(ticket.status || TicketStatus.Todo);
      setAssigneeId(ticket.assigneeId || null);
      setDueDate(
        ticket.dueDate
          ? new Date(String(ticket.dueDate)).toISOString().split('T')[0] || ''
          : '',
      );
    } else {
      setTitle('');
      setDescription('');
      setPriority(TicketPriority.Medium);
      setStatus(defaultStatus);
      setAssigneeId(null);
      setDueDate('');
    }
  }, [mode, ticket, defaultStatus, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim() || undefined,
        priority,
        assigneeId: assigneeId || undefined,
        dueDate: dueDate ? new Date(dueDate) : undefined,
        status: mode === 'edit' ? status : undefined,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-[500px] bg-background/80 backdrop-blur-xl border-[#6155f5]/20">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <span
              className="w-2 h-2 rounded-full"
              style={{
                background:
                  PRIORITY_OPTIONS.find((p) => p.value === priority)?.color ??
                  '#f59e0b',
              }}
            />
            {mode === 'create' ? 'Create New Ticket' : 'Edit Ticket'}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          {/* Title */}
          <div className="space-y-2">
            <Label
              htmlFor="ticket-title"
              className="text-xs uppercase tracking-wider font-semibold text-muted-foreground"
            >
              Title
            </Label>
            <Input
              id="ticket-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What needs to be done?"
              className="bg-background/50 border-[#6155f5]/10 focus:border-[#6155f5]/40"
              autoFocus
            />
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label
              htmlFor="ticket-description"
              className="text-xs uppercase tracking-wider font-semibold text-muted-foreground"
            >
              Description
            </Label>
            <Textarea
              id="ticket-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add more details..."
              rows={3}
              className="bg-background/50 border-[#6155f5]/10 focus:border-[#6155f5]/40 resize-none"
            />
          </div>

          {/* Priority + Status Row */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                Priority
              </Label>
              <Select
                value={priority}
                onValueChange={(v) => setPriority(v as TicketPriority)}
              >
                <SelectTrigger className="bg-background/50 border-[#6155f5]/10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITY_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      <span className="flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ background: opt.color }}
                        />
                        {opt.label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {mode === 'edit' && (
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                  Status
                </Label>
                <Select
                  value={status}
                  onValueChange={(v) => setStatus(v as TicketStatus)}
                >
                  <SelectTrigger className="bg-background/50 border-[#6155f5]/10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {/* Assignee Selection */}
          <div className="space-y-2">
            <Label className="text-xs uppercase tracking-wider font-semibold text-muted-foreground">
              Assignee
            </Label>
            <Select
              value={assigneeId || 'unassigned'}
              onValueChange={(v) =>
                setAssigneeId(v === 'unassigned' ? null : v)
              }
              disabled={membersLoading}
            >
              <SelectTrigger className="bg-background/50 border-[#6155f5]/10 h-10">
                {membersLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <SelectValue placeholder="Unassigned" />
                )}
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="unassigned">
                  <span className="flex items-center gap-2 italic text-muted-foreground">
                    <div className="size-6 rounded-full bg-muted flex items-center justify-center">
                      <User className="size-3" />
                    </div>
                    Unassigned
                  </span>
                </SelectItem>
                {members.map((m) => (
                  <SelectItem key={m.userId} value={m.userId}>
                    <span className="flex items-center gap-2">
                      <Avatar className="size-6">
                        <AvatarImage src={m.user?.image || undefined} />
                        <AvatarFallback className="text-[10px]">
                          {m.user?.name?.substring(0, 2).toUpperCase() || '?'}
                        </AvatarFallback>
                      </Avatar>
                      {m.user?.name || m.email}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Due Date */}
          <div className="space-y-2">
            <Label
              htmlFor="ticket-due"
              className="text-xs uppercase tracking-wider font-semibold text-muted-foreground"
            >
              Due Date
            </Label>
            <Input
              id="ticket-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="bg-background/50 border-[#6155f5]/10 focus:border-[#6155f5]/40"
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="bordered"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!title.trim() || isSubmitting}
              className="bg-[#6155f5] hover:bg-[#5048d9] text-white"
            >
              {isSubmitting
                ? 'Saving...'
                : mode === 'create'
                  ? 'Create Ticket'
                  : 'Save Changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
