'use client';

import * as React from 'react';
import { Command as CommandPrimitive } from 'cmdk';
import {
  Brain,
  Building2,
  Clock,
  CreditCard,
  Download,
  File,
  FilePlus,
  FolderPlus,
  HardDrive,
  KanbanSquare,
  Keyboard,
  KeyRound,
  LayoutGrid,
  Moon,
  Network,
  Palette,
  Paperclip,
  Puzzle,
  Search,
  Settings,
  Sun,
  Trash2,
  User,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { AttachmentTypeIcon } from '@/components/AttachmentPreviewContent';
import {
  formatAttachmentDisplayName,
  getAttachmentKind,
} from '@/lib/attachment-types';
import { resolvePluginUiIcon } from '@/components/plugins/PluginSlotActions';
import { useWorkspacePlugins } from '@/components/plugins/WorkspacePluginsProvider';
import { usePlatformShortcuts } from '@/hooks/use-platform';
import type { ActivePluginUiContribution } from '@/lib/desktop-runtime';
import { cn } from '@/lib/utils';
import {
  getPriorityMeta,
  getStatusColor,
} from '@/components/KanbanBoard/TicketDialog/ticket-dialog.types';
import { useActiveDocumentStore } from '@/store/useActiveDocumentStore';
import type { SettingsSectionId } from '@/store/useUIStore';

function isDesktopFileSearchRuntime(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  return '__TAURI_INTERNALS__' in window || '__TAURI__' in window;
}
import { DocumentNode, FolderNode, AttachmentNode } from './sideBar/fileTree';

// ---------------------------------------------------------------------------
// Types & Constants
// ---------------------------------------------------------------------------

export type PaletteViewId =
  | 'graph'
  | 'thoughts'
  | 'personal-thoughts'
  | 'kanban'
  | 'attachments'
  | 'trash';

export type PalettePrefixMode =
  | 'all'
  | 'commands'
  | 'tickets'
  | 'files'
  | 'projects'
  | 'views';

export interface PaletteTicketItem {
  id: string;
  title: string;
  status: string;
  columnName?: string;
  color?: string;
  priority?: string;
}

export interface RecentDocumentEntry {
  id: string;
  name: string;
  breadcrumb?: string;
}

interface FlatItem {
  id: string;
  name: string;
  type: 'document' | 'attachment';
  breadcrumb: string;
  mimeType?: string;
}

interface ViewCommandItem {
  id: PaletteViewId;
  label: string;
  icon: LucideIcon;
  keywords: string[];
}

interface SettingsCommandItem {
  id: SettingsSectionId;
  label: string;
  icon: LucideIcon;
  keywords: string[];
  desktopOnly?: boolean;
}

interface PrefixModeMeta {
  mode: Exclude<PalettePrefixMode, 'all'>;
  prefix: string;
  label: string;
  description: string;
}

const RECENT_DOCS_MAX = 5;

const PREFIX_MODES: readonly PrefixModeMeta[] = [
  {
    mode: 'commands',
    prefix: '>',
    label: 'Commands',
    description: 'Run quick & plugin actions',
  },
  {
    mode: 'tickets',
    prefix: '#',
    label: 'Tickets',
    description: 'Search Kanban tickets',
  },
  {
    mode: 'files',
    prefix: '@',
    label: 'Files',
    description: 'Jump to documents & attachments',
  },
  {
    mode: 'projects',
    prefix: '*',
    label: 'Projects',
    description: 'Switch active project',
  },
  {
    mode: 'views',
    prefix: '!',
    label: 'Views',
    description: 'Open workspace views & settings',
  },
];

const VIEW_COMMANDS: readonly ViewCommandItem[] = [
  {
    id: 'graph',
    label: 'Knowledge Graph',
    icon: Network,
    keywords: ['view', 'graph', 'links', 'connections', 'map'],
  },
  {
    id: 'thoughts',
    label: 'Team Thoughts',
    icon: Brain,
    keywords: ['view', 'thoughts', 'board', 'team', 'canvas'],
  },
  {
    id: 'personal-thoughts',
    label: 'Personal Thoughts',
    icon: Zap,
    keywords: ['view', 'thoughts', 'personal', 'canvas', 'ideas'],
  },
  {
    id: 'kanban',
    label: 'Kanban Board',
    icon: KanbanSquare,
    keywords: ['view', 'kanban', 'board', 'tasks', 'tickets'],
  },
  {
    id: 'attachments',
    label: 'Attachments',
    icon: Paperclip,
    keywords: ['view', 'attachments', 'media', 'files', 'uploads', 'images', 'tickets'],
  },
  {
    id: 'trash',
    label: 'Trash Bin',
    icon: Trash2,
    keywords: ['view', 'trash', 'deleted', 'restore', 'bin'],
  },
];

const SETTINGS_COMMANDS: readonly SettingsCommandItem[] = [
  {
    id: 'account',
    label: 'Account',
    icon: User,
    keywords: ['profile', 'avatar', 'email', 'user'],
  },
  {
    id: 'appearance',
    label: 'Appearance',
    icon: Palette,
    keywords: ['theme', 'color', 'font', 'typography', 'dark', 'light'],
  },
  {
    id: 'shortcuts',
    label: 'Shortcuts',
    icon: Keyboard,
    keywords: ['hotkeys', 'keybindings', 'keyboard'],
  },
  {
    id: 'api-keys',
    label: 'API Keys',
    icon: KeyRound,
    keywords: ['mcp', 'token', 'secret', 'key'],
  },
  {
    id: 'plugins',
    label: 'Plugins',
    icon: Puzzle,
    keywords: ['extensions', 'marketplace', 'addon'],
  },
  {
    id: 'storage',
    label: 'Storage',
    icon: HardDrive,
    keywords: ['disk', 'vault', 'folder', 'location', 'backup'],
  },
  {
    id: 'workspace',
    label: 'Workspace',
    icon: Building2,
    keywords: ['organization', 'team', 'members', 'roles'],
  },
  {
    id: 'plan',
    label: 'Plan',
    icon: CreditCard,
    keywords: ['billing', 'subscription', 'pricing', 'upgrade'],
  },
  {
    id: 'updates',
    label: 'Updates & About',
    icon: Download,
    keywords: ['update', 'updates', 'version', 'upgrade', 'release', 'about'],
    desktopOnly: true,
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function parsePaletteQuery(raw: string): {
  mode: PalettePrefixMode;
  prefix: string | null;
  query: string;
} {
  const trimmedStart = raw.trimStart();
  const matched = PREFIX_MODES.find((entry) =>
    trimmedStart.startsWith(entry.prefix),
  );
  if (matched) {
    return {
      mode: matched.mode,
      prefix: matched.prefix,
      query: trimmedStart.slice(matched.prefix.length).trimStart(),
    };
  }
  return { mode: 'all', prefix: null, query: trimmedStart };
}

function paletteFilter(
  value: string,
  search: string,
  keywords?: string[],
): number {
  const { query } = parsePaletteQuery(search);
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return 1;

  const haystack = [value, ...(keywords ?? [])].join(' ').toLowerCase();
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    if (!haystack.includes(token)) return 0;
  }

  const parts = value.split('::');
  const label = (parts[1] ?? parts[0] ?? '').toLowerCase();
  if (label === normalizedQuery) return 1;
  if (label.startsWith(normalizedQuery)) return 0.9;
  if (label.includes(normalizedQuery)) return 0.75;
  return 0.5;
}

function slugifyLabel(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function getRecentDocsStorageKey(projectId?: string | null): string {
  return `logyx:recent-docs:${projectId ?? 'default'}`;
}

function isRecentEntry(value: unknown): value is RecentDocumentEntry {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' && typeof candidate.name === 'string'
  );
}

function readRecentDocuments(
  projectId?: string | null,
): RecentDocumentEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getRecentDocsStorageKey(projectId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isRecentEntry).slice(0, RECENT_DOCS_MAX);
  } catch {
    return [];
  }
}

export function recordRecentDocument(
  projectId: string | null | undefined,
  doc: RecentDocumentEntry,
): void {
  if (typeof window === 'undefined' || !doc.id) return;
  try {
    const existing = readRecentDocuments(projectId);
    const previous = existing.find((item) => item.id === doc.id);
    const breadcrumb = doc.breadcrumb ?? previous?.breadcrumb;
    const entry: RecentDocumentEntry = {
      id: doc.id,
      name: doc.name || 'Untitled',
      ...(breadcrumb ? { breadcrumb } : {}),
    };
    const next = [entry, ...existing.filter((item) => item.id !== doc.id)].slice(
      0,
      RECENT_DOCS_MAX,
    );
    window.localStorage.setItem(
      getRecentDocsStorageKey(projectId),
      JSON.stringify(next),
    );
  } catch {
    // Ignore storage access or quota errors
  }
}

function flattenTreeToDocuments(
  nodes: (FolderNode | DocumentNode | AttachmentNode)[],
  parentPath = 'Root',
): FlatItem[] {
  const items: FlatItem[] = [];
  for (const node of nodes) {
    if (node.type === 'document') {
      items.push({
        id: node.id,
        name: node.name || 'Untitled',
        type: 'document',
        breadcrumb: parentPath,
      });
    } else if (node.type === 'folder') {
      for (const att of node.attachments) {
        items.push({
          id: att.id,
          name: att.name || 'Attachment',
          type: 'attachment',
          breadcrumb: `${parentPath} / ${node.name}`,
          mimeType: att.mimeType,
        });
      }
      items.push(
        ...flattenTreeToDocuments(
          [...node.children, ...node.documents],
          `${parentPath} / ${node.name}`,
        ),
      );
    } else if (node.type === 'attachment') {
      items.push({
        id: node.id,
        name: node.name || 'Attachment',
        type: 'attachment',
        breadcrumb: parentPath,
        mimeType: node.mimeType,
      });
    }
  }
  return items;
}

function resolveRecentItems(
  stored: RecentDocumentEntry[],
  allDocuments: FlatItem[],
): RecentDocumentEntry[] {
  const docsById = new Map<string, FlatItem>();
  for (const item of allDocuments) {
    if (item.type === 'document') {
      docsById.set(item.id, item);
    }
  }
  return stored.map((entry) => {
    const matched = docsById.get(entry.id);
    if (matched) {
      return {
        id: matched.id,
        name: matched.name,
        breadcrumb: matched.breadcrumb,
      };
    }
    return {
      id: entry.id,
      name: entry.name || 'Untitled',
      ...(entry.breadcrumb ? { breadcrumb: entry.breadcrumb } : {}),
    };
  });
}

function getEmptyMessage(mode: PalettePrefixMode): string {
  switch (mode) {
    case 'tickets':
      return 'No matching tickets found.';
    case 'files':
      return 'No matching files found.';
    case 'commands':
      return 'No matching commands found.';
    case 'projects':
      return 'No matching projects found.';
    case 'views':
      return 'No matching views or settings found.';
    default:
      return 'No results found.';
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface FileSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  treeData: (FolderNode | DocumentNode | AttachmentNode)[];
  onSelectDocument: (id: string) => void;
  onSelectAttachment?: (id: string) => void;
  tickets?: PaletteTicketItem[];
  onSelectTicket?: (ticketId: string) => void;
  initialQuery?: string;
  projectId?: string | null;
  projects?: Array<{ id: string; name: string }>;
  onSelectProject?: (id: string) => void;
  onNavigateView?: (view: PaletteViewId) => void;
  onCreateDocument?: () => void;
  onCreateFolder?: () => void;
  onOpenSettings?: (section?: SettingsSectionId) => void;
  onOpenShortcuts?: () => void;
}

const PALETTE_ROW_CLASS =
  'flex items-center justify-between gap-3 rounded-lg px-3 py-2 cursor-pointer';

export function FileSearchDialog({
  open,
  onOpenChange,
  treeData,
  onSelectDocument,
  onSelectAttachment,
  tickets,
  onSelectTicket,
  initialQuery,
  projectId,
  projects,
  onSelectProject,
  onNavigateView,
  onCreateDocument,
  onCreateFolder,
  onOpenSettings,
  onOpenShortcuts,
}: FileSearchDialogProps) {
  const { getSlotContributions, runContribution } = useWorkspacePlugins();
  const activeDocumentId = useActiveDocumentStore((s) => s.activeDocumentId);
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { modKey, altKey } = usePlatformShortcuts();
  const pluginActions = getSlotContributions('command-palette');
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [search, setSearch] = React.useState(initialQuery ?? '');
  const [recentEntries, setRecentEntries] = React.useState<
    RecentDocumentEntry[]
  >([]);

  React.useEffect(() => {
    if (open) {
      setSearch(initialQuery ?? '');
      setRecentEntries(readRecentDocuments(projectId));
    }
  }, [open, initialQuery, projectId]);

  const { mode, query: strippedQuery } = React.useMemo(
    () => parsePaletteQuery(search),
    [search],
  );
  const activeMeta =
    mode === 'all'
      ? null
      : (PREFIX_MODES.find((entry) => entry.mode === mode) ?? null);

  const showFiles = mode === 'all' || mode === 'files';
  const showTickets = mode === 'all' || mode === 'tickets';
  const showCommands = mode === 'all' || mode === 'commands';
  const showProjects = mode === 'all' || mode === 'projects';
  const showViews = mode === 'all' || mode === 'views';

  const allDocuments = React.useMemo(
    () => flattenTreeToDocuments(treeData),
    [treeData],
  );

  const recentItems = React.useMemo(
    () => resolveRecentItems(recentEntries, allDocuments),
    [recentEntries, allDocuments],
  );

  const otherProjects = React.useMemo(
    () => (projects ?? []).filter((p) => p.id !== projectId),
    [projects, projectId],
  );

  const ticketItems = tickets ?? [];
  const effectiveTheme = resolvedTheme ?? theme;
  const nextTheme = effectiveTheme === 'dark' ? 'light' : 'dark';
  const ThemeIcon = effectiveTheme === 'dark' ? Sun : Moon;

  const focusInput = () => {
    inputRef.current?.focus();
  };

  const handleTogglePrefix = (prefix: string) => {
    const parsed = parsePaletteQuery(search);
    if (parsed.prefix === prefix) {
      setSearch(parsed.query);
    } else {
      setSearch(parsed.query ? `${prefix} ${parsed.query}` : `${prefix} `);
    }
    focusInput();
  };

  const handleClearScope = () => {
    setSearch(strippedQuery);
    focusInput();
  };

  const handleSelect = (item: FlatItem) => {
    if (item.type === 'attachment' && onSelectAttachment) {
      onSelectAttachment(item.id);
    } else {
      recordRecentDocument(projectId, {
        id: item.id,
        name: item.name,
        breadcrumb: item.breadcrumb,
      });
      onSelectDocument(item.id);
    }
    onOpenChange(false);
  };

  const handleSelectRecent = (item: RecentDocumentEntry) => {
    recordRecentDocument(projectId, item);
    onSelectDocument(item.id);
    onOpenChange(false);
  };

  const handleSelectTicketItem = (ticketId: string) => {
    onSelectTicket?.(ticketId);
    onOpenChange(false);
  };

  const handleSelectView = (view: PaletteViewId) => {
    onNavigateView?.(view);
    onOpenChange(false);
  };

  const handleToggleTheme = () => {
    setTheme(nextTheme);
    onOpenChange(false);
  };

  const handleSelectProjectItem = (id: string) => {
    onSelectProject?.(id);
    onOpenChange(false);
  };

  const handleSelectSetting = (section?: SettingsSectionId) => {
    onOpenSettings?.(section);
    onOpenChange(false);
  };

  const handleSelectPluginAction = (item: ActivePluginUiContribution) => {
    const resolvedProjectId =
      projectId ??
      (typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('projectId')
        : null);
    void runContribution(item, {
      projectId: resolvedProjectId,
      documentId: activeDocumentId,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="sm:max-w-[600px] border-0 bg-transparent p-0 shadow-none overflow-visible gap-3"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Command Palette</DialogTitle>
          <DialogDescription>
            Search files, tickets, views, projects, settings, or run commands.
          </DialogDescription>
        </DialogHeader>

        <p
          aria-hidden="true"
          className="text-center text-sm font-semibold tracking-tight text-porcelain drop-shadow-sm select-none"
        >
          Search files, tickets, views, or commands
        </p>

        <div className="rounded-xl border border-border bg-popover p-4 shadow-2xl overflow-hidden flex flex-col gap-3">
          <Command
            filter={paletteFilter}
            className="bg-transparent flex flex-col gap-3 overflow-hidden"
          >
            <div className="flex h-14 items-center gap-2.5 rounded-lg border border-input bg-input-bg hover:border-foreground/45 px-4 transition-[color,background-color,border-color,box-shadow] focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/35">
              <Search
                className="h-5 w-5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <CommandPrimitive.Input
                ref={inputRef}
                data-testid="file-search-input"
                value={search}
                onValueChange={setSearch}
                placeholder="Where would you like to go?"
                className="flex-1 min-w-0 h-full bg-transparent text-base text-foreground placeholder:text-muted-foreground outline-hidden"
              />
              {activeMeta && (
                <button
                  type="button"
                  data-testid="palette-scope-pill"
                  onClick={handleClearScope}
                  aria-label={`Clear ${activeMeta.label} filter`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border/70 bg-background/80 px-2 py-0.5 text-xs font-medium text-foreground hover:bg-accent transition-colors"
                >
                  <span>{activeMeta.label}</span>
                  <X
                    className="h-3 w-3 text-muted-foreground"
                    aria-hidden="true"
                  />
                </button>
              )}
            </div>

            <CommandList className="max-h-[340px] overflow-y-auto pr-1">
              <CommandEmpty>{getEmptyMessage(mode)}</CommandEmpty>

              {showFiles && recentItems.length > 0 && (
                <CommandGroup heading="Recent">
                  {recentItems.map((item) => (
                    <CommandItem
                      key={`recent-${item.id}`}
                      data-testid={`recent-item-${slugifyLabel(item.name)}`}
                      onSelect={() => handleSelectRecent(item)}
                      className={PALETTE_ROW_CLASS}
                      value={`recent::${item.name}::${item.id}`}
                      keywords={[item.name, item.breadcrumb ?? '', 'recent']}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <Clock
                          className="h-4 w-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-medium truncate">
                          {item.name}
                        </span>
                      </div>
                      {item.breadcrumb && (
                        <span className="hidden sm:inline shrink-0 max-w-[42%] truncate text-xs text-muted-foreground">
                          {item.breadcrumb}
                        </span>
                      )}
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}

              {showFiles && allDocuments.length > 0 && (
                <CommandGroup heading="Files">
                  {allDocuments.map((item) => (
                    <CommandItem
                      key={item.id}
                      data-testid={`search-item-${slugifyLabel(item.name)}`}
                      onSelect={() => handleSelect(item)}
                      className={PALETTE_ROW_CLASS}
                      value={`file::${item.name}::${item.id}`}
                      keywords={[item.name, item.breadcrumb]}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        {item.type === 'attachment' ? (
                          <AttachmentTypeIcon
                            kind={getAttachmentKind(item.mimeType ?? '', item.name)}
                            className="h-4 w-4 shrink-0 text-muted-foreground"
                          />
                        ) : (
                          <File
                            className="h-4 w-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                        )}
                        <span className="text-sm font-medium truncate">
                          {item.type === 'attachment'
                            ? formatAttachmentDisplayName(
                                item.name,
                                getAttachmentKind(item.mimeType ?? '', item.name),
                              )
                            : item.name}
                        </span>
                      </div>
                      <span className="hidden sm:inline shrink-0 max-w-[42%] truncate text-xs text-muted-foreground">
                        {item.breadcrumb}
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}

              {showTickets && onSelectTicket && ticketItems.length > 0 && (
                <CommandGroup heading="Kanban Tickets">
                  {ticketItems.map((ticket) => {
                    const statusLabel = ticket.columnName ?? ticket.status;
                    const statusColor =
                      ticket.color || getStatusColor(statusLabel);
                    const priorityMeta = ticket.priority
                      ? getPriorityMeta(ticket.priority)
                      : null;
                    return (
                      <CommandItem
                        key={`ticket-${ticket.id}`}
                        data-testid={`ticket-item-${slugifyLabel(ticket.title)}`}
                        onSelect={() => handleSelectTicketItem(ticket.id)}
                        className={PALETTE_ROW_CLASS}
                        value={`ticket::${ticket.title}::${ticket.id}`}
                        keywords={[
                          ticket.title,
                          statusLabel,
                          ticket.priority ?? '',
                          'ticket',
                          'kanban',
                        ]}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <span
                            data-testid="ticket-status-dot"
                            aria-hidden="true"
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: statusColor }}
                          />
                          <span className="text-sm font-medium truncate">
                            {ticket.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 text-xs">
                          <span
                            data-testid="ticket-status-badge"
                            className="inline-flex items-center gap-1.5 max-w-[130px] truncate rounded-sm border px-1.5 py-0.5 text-[11px] font-medium"
                            style={{
                              backgroundColor: `color-mix(in srgb, ${statusColor} 14%, transparent)`,
                              borderColor: `color-mix(in srgb, ${statusColor} 38%, transparent)`,
                              color: `color-mix(in srgb, ${statusColor} 68%, var(--foreground))`,
                            }}
                          >
                            {statusLabel}
                          </span>
                          {priorityMeta && (
                            <span
                              className={cn(
                                'hidden sm:inline rounded-sm border px-1.5 py-0.5 text-[10px] font-medium',
                                priorityMeta.badgeClass,
                              )}
                            >
                              {priorityMeta.label}
                            </span>
                          )}
                        </div>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              )}

              {showViews && onNavigateView && (
                <CommandGroup heading="Views">
                  {VIEW_COMMANDS.map((view) => {
                    const Icon = view.icon;
                    return (
                      <CommandItem
                        key={view.id}
                        data-testid={`view-item-${view.id}`}
                        value={`view::${view.label}::${view.id}`}
                        keywords={[view.label, ...view.keywords]}
                        onSelect={() => handleSelectView(view.id)}
                        className={PALETTE_ROW_CLASS}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <Icon
                            className="h-4 w-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <span className="text-sm font-medium truncate">
                            {view.label}
                          </span>
                        </div>
                        <span className="hidden sm:inline shrink-0 text-xs text-muted-foreground">
                          View
                        </span>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              )}

              {showCommands && (
                <CommandGroup heading="Quick Actions">
                  {onCreateDocument && (
                    <CommandItem
                      data-testid="quick-action-new-document"
                      value="action::New Document"
                      keywords={[
                        'new',
                        'create',
                        'document',
                        'doc',
                        'file',
                        'note',
                      ]}
                      onSelect={() => {
                        onCreateDocument();
                        onOpenChange(false);
                      }}
                      className={PALETTE_ROW_CLASS}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <FilePlus
                          className="h-4 w-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-medium truncate">
                          New Document
                        </span>
                      </div>
                      <div className="hidden sm:flex items-center gap-1 shrink-0">
                        <Kbd>{altKey}</Kbd>
                        <Kbd>N</Kbd>
                      </div>
                    </CommandItem>
                  )}
                  {onCreateFolder && (
                    <CommandItem
                      data-testid="quick-action-new-folder"
                      value="action::New Folder"
                      keywords={['new', 'create', 'folder', 'directory']}
                      onSelect={() => {
                        onCreateFolder();
                        onOpenChange(false);
                      }}
                      className={PALETTE_ROW_CLASS}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <FolderPlus
                          className="h-4 w-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-medium truncate">
                          New Folder
                        </span>
                      </div>
                      <div className="hidden sm:flex items-center gap-1 shrink-0">
                        <Kbd>{modKey}</Kbd>
                        <Kbd>{altKey}</Kbd>
                        <Kbd>N</Kbd>
                      </div>
                    </CommandItem>
                  )}
                  <CommandItem
                    data-testid="quick-action-toggle-theme"
                    value="action::Toggle Theme"
                    keywords={['theme', 'dark', 'light', 'mode', 'appearance']}
                    onSelect={handleToggleTheme}
                    className={PALETTE_ROW_CLASS}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <ThemeIcon
                        className="h-4 w-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <span className="text-sm font-medium truncate">
                        Toggle Theme
                      </span>
                    </div>
                    <span className="hidden sm:inline shrink-0 text-xs text-muted-foreground">
                      Switch to {nextTheme}
                    </span>
                  </CommandItem>
                  {onOpenSettings && (
                    <CommandItem
                      data-testid="quick-action-open-settings"
                      value="action::Open Settings"
                      keywords={['settings', 'preferences', 'config']}
                      onSelect={() => handleSelectSetting()}
                      className={PALETTE_ROW_CLASS}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <Settings
                          className="h-4 w-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-medium truncate">
                          Open Settings
                        </span>
                      </div>
                      <span className="hidden sm:inline shrink-0 text-xs text-muted-foreground">
                        Preferences
                      </span>
                    </CommandItem>
                  )}
                  {onOpenShortcuts && (
                    <CommandItem
                      data-testid="quick-action-keyboard-shortcuts"
                      value="action::Keyboard Shortcuts"
                      keywords={['shortcuts', 'hotkeys', 'keybindings', 'help']}
                      onSelect={() => {
                        onOpenShortcuts();
                        onOpenChange(false);
                      }}
                      className={PALETTE_ROW_CLASS}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <Keyboard
                          className="h-4 w-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-medium truncate">
                          Keyboard Shortcuts
                        </span>
                      </div>
                      <div className="hidden sm:flex items-center gap-1 shrink-0">
                        <Kbd>{modKey}</Kbd>
                        <Kbd>/</Kbd>
                      </div>
                    </CommandItem>
                  )}
                </CommandGroup>
              )}

              {showProjects && onSelectProject && otherProjects.length > 0 && (
                <CommandGroup heading="Switch Project">
                  {otherProjects.map((project) => (
                    <CommandItem
                      key={project.id}
                      data-testid={`switch-project-${slugifyLabel(project.name)}`}
                      value={`project::${project.name}::${project.id}`}
                      keywords={[project.name, 'project', 'switch']}
                      onSelect={() => handleSelectProjectItem(project.id)}
                      className={PALETTE_ROW_CLASS}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <LayoutGrid
                          className="h-4 w-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-medium truncate">
                          {project.name}
                        </span>
                      </div>
                      <span className="hidden sm:inline shrink-0 text-xs text-muted-foreground">
                        Project
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}

              {showViews && onOpenSettings && (
                <CommandGroup heading="Settings">
                  {SETTINGS_COMMANDS.filter(
                    (item) => !item.desktopOnly || isDesktopFileSearchRuntime(),
                  ).map((item) => {
                    const Icon = item.icon;
                    return (
                      <CommandItem
                        key={item.id}
                        data-testid={`settings-item-${item.id}`}
                        value={`settings::${item.label}::${item.id}`}
                        keywords={[
                          item.label,
                          'settings',
                          item.id,
                          ...item.keywords,
                        ]}
                        onSelect={() => handleSelectSetting(item.id)}
                        className={PALETTE_ROW_CLASS}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <Icon
                            className="h-4 w-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <span className="text-sm font-medium truncate">
                            {item.label}
                          </span>
                        </div>
                        <span className="hidden sm:inline shrink-0 text-xs text-muted-foreground">
                          Settings
                        </span>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              )}

              {showCommands && pluginActions.length > 0 && (
                <CommandGroup heading="Plugin Actions">
                  {pluginActions.map((item) => {
                    const Icon = resolvePluginUiIcon(item.contribution.icon);
                    return (
                      <CommandItem
                        key={`${item.pluginId}:${item.contribution.id}`}
                        value={`plugin::${item.contribution.label}::${item.pluginId}:${item.contribution.id}`}
                        keywords={[
                          item.contribution.label,
                          item.pluginName,
                          item.contribution.tooltip ?? '',
                        ]}
                        onSelect={() => handleSelectPluginAction(item)}
                        className={PALETTE_ROW_CLASS}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <Icon
                            className="h-4 w-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <span className="text-sm font-medium truncate">
                            {item.contribution.label}
                          </span>
                        </div>
                        <span className="hidden sm:inline shrink-0 max-w-[40%] truncate text-xs text-muted-foreground">
                          {item.pluginName}
                        </span>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              )}
            </CommandList>

            <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs text-muted-foreground">
              <TooltipProvider delayDuration={300}>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-foreground/80">
                    Protip:
                  </span>
                  <span>Start searches with</span>
                  <div className="flex items-center gap-1">
                    {PREFIX_MODES.map((item) => {
                      const isActive = mode === item.mode;
                      return (
                        <Tooltip key={item.prefix}>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              data-testid={`palette-prefix-${item.mode}`}
                              aria-label={`Filter by ${item.label} (${item.prefix})`}
                              aria-pressed={isActive}
                              onClick={() => handleTogglePrefix(item.prefix)}
                              className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                            >
                              <Kbd
                                className={cn(
                                  'pointer-events-auto cursor-pointer transition-colors hover:bg-accent hover:text-accent-foreground',
                                  isActive &&
                                    'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground',
                                )}
                              >
                                {item.prefix}
                              </Kbd>
                            </button>
                          </TooltipTrigger>
                          <TooltipContent side="top" sideOffset={6}>
                            {item.label} ({item.prefix}) — {item.description}
                          </TooltipContent>
                        </Tooltip>
                      );
                    })}
                  </div>
                </div>
              </TooltipProvider>

              <span className="hidden sm:flex items-center gap-1.5 shrink-0 text-[11px] font-medium">
                <Kbd>↑↓</Kbd>
                <span>navigate</span>
                <span aria-hidden="true">·</span>
                <Kbd>↵</Kbd>
                <span>open</span>
                <span aria-hidden="true">·</span>
                <Kbd>esc</Kbd>
                <span>close</span>
              </span>
            </div>
          </Command>
        </div>
      </DialogContent>
    </Dialog>
  );
}
