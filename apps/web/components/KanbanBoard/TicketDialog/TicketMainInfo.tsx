import React, { useState, useMemo } from 'react';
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
import {
  Field,
  FieldContent,
  FieldLabel,
  FieldError,
} from '@/components/ui/field';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { resolveUserAvatar } from '@/lib/mascot-avatars';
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
import { useFormContext, Controller } from 'react-hook-form';
import {
  PRIORITY_OPTIONS,
  getStatusColor,
  parseLocalDate,
} from './ticket-dialog.types';
import type { TicketDialogValues } from './ticket-dialog.schema';

/**
 * SectionLabel provides a consistent style for field headers within the dialog.
 */
function SectionLabel({
  icon: Icon,
  label,
}: {
  icon: React.ElementType;
  label: string;
}) {
  return (
    <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest font-bold text-muted-foreground mb-2">
      <Icon className="size-3" />
      {label}
    </div>
  );
}

interface Member {
  userId: string;
  email?: string | null;
  user?: { name?: string | null; image?: string | null } | null;
}

/**
 * Props for TicketMainInfo component.
 */
interface TicketMainInfoProps {
  /** Whether the dialog is in creation mode */
  isCreateMode: boolean;
  /** Initial status for new tickets */
  defaultStatus: string;
  /** Whether the form has unsaved changes */
  isDirty: boolean;
  /** Whether a save operation is in progress */
  isSaving: boolean;
  /** Whether the user is in read-only mode (viewer) */
  readOnly?: boolean;
  /** List of available workspace members for assignment */
  members: Member[];
  /** Loading state for members query */
  membersLoading: boolean;
  /** Called when the 'Reset' or 'Cancel' button is clicked */
  onCancel: () => void;
  /** Called when the dialog should be closed */
  onClose: () => void;
  /** Available columns */
  columns: Array<{ id: string; name: string }>;
}

/**
 * TicketMainInfo renders the primary form fields for a ticket (title, description, status, etc.).
 * It consumes the react-hook-form context provided by TicketDialog.
 *
 * @param props - See {@link TicketMainInfoProps}
 */
export function TicketMainInfo({
  isCreateMode,
  defaultStatus,
  isDirty,
  isSaving,
  readOnly = false,
  members,
  membersLoading,
  onCancel,
  onClose,
  columns,
}: TicketMainInfoProps) {
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const {
    register,
    control,
    watch,
    setValue,
    formState: { errors },
  } = useFormContext<TicketDialogValues>();

  const watchedAssigneeIds = watch('assigneeIds');
  const assigneeIds = useMemo(
    () => watchedAssigneeIds || [],
    [watchedAssigneeIds],
  );
  const assigneeSet = useMemo(() => new Set(assigneeIds), [assigneeIds]);
  const selectedMembers = useMemo(
    () => members.filter((m) => assigneeSet.has(m.userId)),
    [members, assigneeSet],
  );
  const titleValue = watch('title');

  return (
    <div className="space-y-7">
      {/* ── Title bar ─────────────────────────────────────────────── */}
      <div className="flex items-start gap-4">
        <div className="flex-1 min-w-0">
          <Field>
            <FieldContent>
              <Label htmlFor="ticket-title" className="sr-only">
                Ticket title
              </Label>
              <Input
                id="ticket-title"
                data-testid="ticket-title-input"
                {...register('title')}
                placeholder="Ticket title…"
                disabled={readOnly}
                readOnly={readOnly}
                className="text-xl font-bold bg-transparent border-none shadow-none px-2 h-auto focus-visible:ring-0 placeholder:text-muted-foreground/40"
                autoFocus={!readOnly}
              />
              <FieldError errors={[errors.title]} />
            </FieldContent>
          </Field>
        </div>

        {/* Save / Reset — edit mode only */}
        {!isCreateMode && !readOnly && (
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="ghost"
              size="sm"
              type="button"
              onClick={onCancel}
              disabled={isSaving}
              className="h-8 text-xs"
            >
              Reset
            </Button>
            <Button
              size="sm"
              type="submit"
              data-testid="update-ticket-submit"
              disabled={!titleValue?.trim() || isSaving || !isDirty}
              className="h-8 text-xs bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
            >
              {isSaving ? (
                <Loader2 className="size-3 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="size-3" aria-hidden="true" />
              )}
              <span aria-hidden="true">
                {isSaving ? 'Updating…' : 'Update'}
              </span>
              <span className="sr-only">
                {isSaving ? 'Updating ticket…' : 'Update ticket'}
              </span>
            </Button>
          </div>
        )}
      </div>

      {/* ── Description ───────────────────────────────────────────── */}
      <Field>
        <FieldLabel htmlFor="ticket-description">
          <SectionLabel icon={AlignLeft} label="Description" />
        </FieldLabel>
        <FieldContent>
          <Textarea
            id="ticket-description"
            data-testid="ticket-description-input"
            {...register('description')}
            placeholder="Add details, acceptance criteria, steps to reproduce…"
            rows={5}
            disabled={readOnly}
            readOnly={readOnly}
            className="bg-background/50 border-primary/10 focus:border-primary/30 resize-none text-sm leading-relaxed"
          />
          <FieldError errors={[errors.description]} />
        </FieldContent>
      </Field>

      {/* ── Priority + Status ──────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-4">
        {/* Priority */}
        <Field>
          <FieldLabel>
            <SectionLabel icon={Flag} label="Priority" />
          </FieldLabel>
          <FieldContent>
            <Controller
              name="priority"
              control={control}
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={readOnly}
                >
                  <SelectTrigger
                    data-testid="ticket-priority-select"
                    className="bg-background/50 border-primary/10 h-10"
                  >
                    <div className="flex items-center gap-2 overflow-hidden">
                      <SelectValue placeholder="Select priority" />
                    </div>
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
              )}
            />
            <FieldError errors={[errors.priority]} />
          </FieldContent>
        </Field>

        {/* Status */}
        <Field>
          <FieldLabel>
            <SectionLabel icon={CheckSquare} label="Status" />
          </FieldLabel>
          <FieldContent>
            {!isCreateMode ? (
              <Controller
                name="status"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={readOnly}
                  >
                    <SelectTrigger
                      data-testid="ticket-status-select"
                      className="bg-background/50 border-primary/10 h-10"
                    >
                      <div className="flex items-center gap-2 overflow-hidden">
                        <SelectValue placeholder="Select status" />
                      </div>
                    </SelectTrigger>
                    <SelectContent>
                      {columns.map((col) => (
                        <SelectItem key={col.id} value={col.id}>
                          <span className="flex items-center gap-2">
                            <span
                              className="size-2 rounded-full shrink-0"
                              style={{ background: getStatusColor(col.name) }}
                            />
                            {col.name}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            ) : (
              /* Create mode: read-only status chip */
              <div className="flex items-center gap-2 h-10 px-3 rounded-md border border-primary/10 bg-background/30 text-sm text-muted-foreground">
                <span
                  className="size-2 rounded-full shrink-0"
                  style={{
                    background: getStatusColor(
                      columns.find((s) => s.id === defaultStatus)?.name ??
                        'Todo',
                    ),
                  }}
                />
                {columns.find((s) => s.id === defaultStatus)?.name ?? 'Todo'}
              </div>
            )}
            <FieldError errors={[errors.status]} />
          </FieldContent>
        </Field>
      </div>

      {/* ── Assignee ──────────────────────────────────────────────── */}
      <Field>
        <FieldLabel>
          <SectionLabel icon={Users} label="Assignee" />
        </FieldLabel>
        <FieldContent>
          {selectedMembers.length > 0 && (
            <div className="mb-3 flex flex-col gap-2 p-2.5 rounded-lg bg-background/50 border border-primary/10">
              {selectedMembers.map((m) => (
                <div key={m.userId} className="flex items-center gap-3">
                  <div className="relative size-8 rounded-full overflow-hidden shrink-0 ring-2 ring-primary/20">
                    <Avatar className="size-full">
                      <AvatarImage
                        src={resolveUserAvatar(
                          m.user?.image,
                          m.userId || m.email || m.user?.name,
                        )}
                        className="object-cover"
                      />
                      <AvatarFallback>{m.user?.name?.charAt(0)}</AvatarFallback>
                    </Avatar>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate">
                      {m.user?.name}
                    </p>
                    <p className="text-[10px] text-muted-foreground truncate">
                      {m.email}
                    </p>
                  </div>
                  {!readOnly && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          type="button"
                          aria-label="Remove assignee"
                          className="size-6 text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                          onClick={() =>
                            setValue(
                              'assigneeIds',
                              assigneeIds.filter((id) => id !== m.userId),
                              { shouldDirty: true },
                            )
                          }
                        >
                          <X className="size-3" aria-hidden="true" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" sideOffset={6}>
                        <p>Remove assignee</p>
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
              ))}
            </div>
          )}

          {!readOnly && (
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                role="combobox"
                type="button"
                data-testid="ticket-assignee-picker"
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
            <PopoverContent className="w-80 p-0" align="start">
              <Command>
                <CommandInput placeholder="Search members..." />
                <CommandList>
                  <CommandEmpty>No member found.</CommandEmpty>
                  <CommandGroup>
                    {members.map((m) => {
                      const isSelected = assigneeSet.has(m.userId);
                      return (
                        <CommandItem
                          key={m.userId}
                          value={m.user?.name || m.email || m.userId}
                          onSelect={() => {
                            const newValue = isSelected
                              ? assigneeIds.filter((id) => id !== m.userId)
                              : [...assigneeIds, m.userId];
                            setValue('assigneeIds', newValue, {
                              shouldDirty: true,
                            });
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
                              <AvatarImage
                                src={resolveUserAvatar(
                                  m.user?.image,
                                  m.userId || m.email || m.user?.name,
                                )}
                                className="object-cover"
                              />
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
          )}
          <FieldError errors={[errors.assigneeIds]} />
        </FieldContent>
      </Field>

      {/* ── Due Date ──────────────────────────────────────────────── */}
      <Field>
        <FieldLabel>
          <SectionLabel icon={CalendarDays} label="Due Date" />
        </FieldLabel>
        <FieldContent>
          <Controller
            name="dueDate"
            control={control}
            render={({ field }) => {
              const selectedDate = parseLocalDate(field.value);
              return (
                <div className="flex items-center gap-2">
                  <Popover
                    open={readOnly ? false : isCalendarOpen}
                    onOpenChange={(next) => {
                      if (!readOnly) setIsCalendarOpen(next);
                    }}
                  >
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        type="button"
                        disabled={readOnly}
                        data-testid="ticket-due-date-picker"
                        className={cn(
                          'flex-1 justify-start text-left font-normal bg-background/50 border-primary/10 h-10 text-sm',
                          !selectedDate && 'text-muted-foreground',
                        )}
                      >
                        <CalendarDays className="mr-2 h-4 w-4 shrink-0" />
                        {selectedDate ? (
                          format(selectedDate, 'PPP')
                        ) : (
                          <span>No due date</span>
                        )}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={selectedDate ?? undefined}
                        onSelect={(date) => {
                          field.onChange(
                            date ? format(date, 'yyyy-MM-dd') : '',
                          );
                          setIsCalendarOpen(false);
                        }}
                        disabled={(date) => {
                          const today = new Date();
                          today.setHours(0, 0, 0, 0);
                          if (
                            field.value &&
                            format(date, 'yyyy-MM-dd') === field.value
                          ) {
                            return false;
                          }
                          return date < today;
                        }}
                      />
                    </PopoverContent>
                  </Popover>
                  {selectedDate && !readOnly && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => field.onChange('')}
                      className="h-10 px-3 text-xs shrink-0"
                    >
                      Clear date
                    </Button>
                  )}
                </div>
              );
            }}
          />
          <FieldError errors={[errors.dueDate]} />
        </FieldContent>
      </Field>

      {/* ── Create-mode footer ─────────────────────────────────────── */}
      {isCreateMode && !readOnly && (
        <div className="flex justify-end gap-3 pt-2 border-t border-border/20">
          <Button
            variant="bordered"
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="h-9 px-5"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            data-testid="create-ticket-submit"
            disabled={!titleValue?.trim() || isSaving}
            className="h-9 px-6 bg-primary hover:bg-primary/90 text-primary-foreground gap-2"
          >
            {isSaving && (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            )}
            <span aria-hidden="true">
              {isSaving ? 'Creating…' : 'Create Ticket'}
            </span>
            <span className="sr-only">
              {isSaving ? 'Creating ticket…' : 'Create Ticket'}
            </span>
          </Button>
        </div>
      )}
    </div>
  );
}
