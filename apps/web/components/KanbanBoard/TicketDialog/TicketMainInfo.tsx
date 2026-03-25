'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { TicketPriority, TicketStatus } from '@/src/gql/graphql';
import { format } from 'date-fns';
import {
  AlignLeft,
  CalendarDays,
  Check,
  CheckSquare,
  Flag,
  Loader2,
  Users,
  X,
} from 'lucide-react';
import Image from 'next/image';
import { PRIORITY_OPTIONS, STATUS_OPTIONS } from './ticket-dialog.types';

// ── SectionLabel ──────────────────────────────────────────────────────────

function SectionLabel({
  icon: Icon,
  label,
}: {
  icon: React.ElementType;
  label: string;
}) {
  return (
    <Label className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest font-bold text-muted-foreground mb-2">
      <Icon className="size-3" />
      {label}
    </Label>
  );
}

// ── Props ─────────────────────────────────────────────────────────────────

interface Member {
  userId: string;
  email?: string | null;
  user?: { name?: string | null; image?: string | null } | null;
}

interface TicketMainInfoProps {
  // form state
  title: string;
  setTitle: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  priority: TicketPriority;
  setPriority: (v: TicketPriority) => void;
  status: TicketStatus;
  setStatus: (v: TicketStatus) => void;
  assigneeIds: string[];
  setAssigneeIds: React.Dispatch<React.SetStateAction<string[]>>;
  dueDate: string;
  setDueDate: (v: string) => void;
  // meta
  isCreateMode: boolean;
  defaultStatus: TicketStatus;
  isDirty: boolean;
  isSaving: boolean;
  members: Member[];
  membersLoading: boolean;
  // actions
  onSave: () => void;
  onCancel: () => void;
  onClose: () => void;
}

// ── Component ─────────────────────────────────────────────────────────────

export function TicketMainInfo({
  title,
  setTitle,
  description,
  setDescription,
  priority,
  setPriority,
  status,
  setStatus,
  assigneeIds,
  setAssigneeIds,
  dueDate,
  setDueDate,
  isCreateMode,
  defaultStatus,
  isDirty,
  isSaving,
  members,
  membersLoading,
  onSave,
  onCancel,
  onClose,
}: TicketMainInfoProps) {
  const selectedMembers = members.filter((m) => assigneeIds.includes(m.userId));

  return (
    <div className="space-y-7">
      {/* ── Title bar ─────────────────────────────────────────────── */}
      <div className="flex items-start gap-4">
        <div className="flex-1 min-w-0">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ticket title…"
            className="text-xl font-bold bg-transparent border-none shadow-none px-2 h-auto focus-visible:ring-0 placeholder:text-muted-foreground/40"
            autoFocus
          />
        </div>

        {/* Save / Reset — edit mode only */}
        {!isCreateMode && (
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={onCancel}
              disabled={isSaving}
              className="h-8 text-xs"
            >
              Reset
            </Button>
            <Button
              size="sm"
              onClick={onSave}
              disabled={!title.trim() || isSaving || !isDirty}
              className="h-8 text-xs bg-[#6155f5] hover:bg-[#5048d9] text-white gap-1.5"
            >
              {isSaving ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <Check className="size-3" />
              )}
              Update
            </Button>
          </div>
        )}
      </div>

      {/* ── Description ───────────────────────────────────────────── */}
      <div>
        <SectionLabel icon={AlignLeft} label="Description" />
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Add details, acceptance criteria, steps to reproduce…"
          rows={5}
          className="bg-background/50 border-primary/10 focus:border-primary/30 resize-none text-sm leading-relaxed"
        />
      </div>

      {/* ── Priority + Status ──────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-4">
        {/* Priority */}
        <div>
          <SectionLabel icon={Flag} label="Priority" />
          <Select
            value={priority}
            onValueChange={(v) => setPriority(v as TicketPriority)}
          >
            <SelectTrigger className="bg-background/50 border-primary/10 h-10">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRIORITY_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  <span className="flex items-center gap-2">
                    <span
                      className="size-2 rounded-full shrink-0"
                      style={{ background: opt.color }}
                    />
                    {opt.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Status */}
        <div>
          <SectionLabel icon={CheckSquare} label="Status" />
          {!isCreateMode ? (
            <Select
              value={status}
              onValueChange={(v) => setStatus(v as TicketStatus)}
            >
              <SelectTrigger className="bg-background/50 border-primary/10 h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    <span className="flex items-center gap-2">
                      <span
                        className="size-2 rounded-full shrink-0"
                        style={{ background: opt.color }}
                      />
                      {opt.label}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            /* Create mode: read-only status chip */
            <div className="flex items-center gap-2 h-10 px-3 rounded-md border border-primary/10 bg-background/30 text-sm text-muted-foreground">
              <span
                className="size-2 rounded-full shrink-0"
                style={{
                  background:
                    STATUS_OPTIONS.find((s) => s.value === defaultStatus)
                      ?.color ?? '#94a3b8',
                }}
              />
              {STATUS_OPTIONS.find((s) => s.value === defaultStatus)?.label ??
                defaultStatus}
            </div>
          )}
        </div>
      </div>

      {/* ── Assignee ──────────────────────────────────────────────── */}
      <div>
        <SectionLabel icon={Users} label="Assignee" />

        {selectedMembers.length > 0 && (
          <div className="mb-3 flex flex-col gap-2 p-2.5 rounded-lg bg-background/50 border border-primary/10">
            {selectedMembers.map((m) => (
              <div key={m.userId} className="flex items-center gap-3">
                <div className="relative size-8 rounded-full overflow-hidden shrink-0 ring-2 ring-primary/20">
                  <Image
                    src={m.user?.image || ''}
                    alt={m.user?.name || 'Assignee'}
                    fill
                    className="object-cover"
                    sizes="32px"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold truncate">
                    {m.user?.name}
                  </p>
                  <p className="text-[10px] text-muted-foreground truncate">
                    {m.email}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6 text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                  onClick={() =>
                    setAssigneeIds((prev) =>
                      prev.filter((id) => id !== m.userId),
                    )
                  }
                >
                  <X className="size-3" />
                </Button>
              </div>
            ))}
          </div>
        )}

        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              className="w-full justify-between bg-background/50 border-primary/10 h-10 font-normal"
              disabled={membersLoading}
            >
              {membersLoading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : assigneeIds.length > 0 ? (
                <span className="truncate">
                  {assigneeIds.length} Assignee(s)
                </span>
              ) : (
                <span className="text-muted-foreground">
                  Select assignees...
                </span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-full p-0" align="start">
            <Command>
              <CommandInput placeholder="Search members..." />
              <CommandList>
                <CommandEmpty>No member found.</CommandEmpty>
                <CommandGroup>
                  {members.map((m) => {
                    const isSelected = assigneeIds.includes(m.userId);
                    return (
                      <CommandItem
                        key={m.userId}
                        value={m.user?.name || m.email || m.userId}
                        onSelect={() => {
                          if (isSelected) {
                            setAssigneeIds((prev) =>
                              prev.filter((id) => id !== m.userId),
                            );
                          } else {
                            setAssigneeIds((prev) => [...prev, m.userId]);
                          }
                        }}
                      >
                        <div className="flex items-center gap-2 w-full">
                          <div
                            className={cn(
                              'mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary',
                              isSelected
                                ? 'bg-primary text-primary-foreground'
                                : 'opacity-50 [&_svg]:invisible',
                            )}
                          >
                            <Check className="h-4 w-4" />
                          </div>
                          <Avatar className="size-6 shrink-0">
                            {m.user?.image ? (
                              <AvatarImage asChild src={m.user.image}>
                                <Image
                                  src={m.user.image}
                                  alt={m.user?.name || ''}
                                  width={24}
                                  height={24}
                                  className="rounded-full object-cover"
                                />
                              </AvatarImage>
                            ) : null}
                            <AvatarFallback className="text-[10px]">
                              {m.user?.name?.substring(0, 2).toUpperCase() ||
                                '?'}
                            </AvatarFallback>
                          </Avatar>
                          <span className="truncate flex-1">
                            {m.user?.name || m.email}
                          </span>
                        </div>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </div>

      {/* ── Due Date ──────────────────────────────────────────────── */}
      <div>
        <SectionLabel icon={CalendarDays} label="Due Date" />
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              className={cn(
                'w-full justify-start text-left font-normal bg-background/50 border-primary/10 h-10 text-sm',
                !dueDate && 'text-muted-foreground',
              )}
            >
              <CalendarDays className="mr-2 h-4 w-4" />
              {dueDate ? (
                format(new Date(dueDate), 'PPP')
              ) : (
                <span>Pick a date</span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="single"
              selected={dueDate ? new Date(dueDate) : undefined}
              onSelect={(date) =>
                setDueDate(date ? format(date, 'yyyy-MM-dd') : '')
              }
            />
          </PopoverContent>
        </Popover>
      </div>

      {/* ── Create-mode footer ─────────────────────────────────────── */}
      {isCreateMode && (
        <div className="flex justify-end gap-3 pt-2 border-t border-border/20">
          <Button
            variant="bordered"
            onClick={onClose}
            disabled={isSaving}
            className="h-9 px-5"
          >
            Cancel
          </Button>
          <Button
            onClick={onSave}
            disabled={!title.trim() || isSaving}
            className="h-9 px-6 bg-[#6155f5] hover:bg-[#5048d9] text-white gap-2"
          >
            {isSaving && <Loader2 className="size-3.5 animate-spin" />}
            {isSaving ? 'Creating…' : 'Create Ticket'}
          </Button>
        </div>
      )}
    </div>
  );
}
