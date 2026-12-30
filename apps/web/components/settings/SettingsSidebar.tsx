'use client';

import { useMemo } from 'react';
import { Pencil, Search, X } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { APP_VERSION_TAG } from '@/lib/app-version';
import { useSession } from '@/lib/auth-client';
import { DOCS_PATHS, openDocumentationLink } from '@/lib/external-docs';
import { resolveUserAvatar } from '@/lib/mascot-avatars';
import { useDesktopUpdateStore } from '@/store/useDesktopUpdateStore';
import { cn } from '@/lib/utils';
import type { SettingsSectionId } from '@/store/useUIStore';
import {
  filterSettingsNavGroups,
  type SettingsNavGroup,
} from './settings-config';

export interface SettingsSidebarProps {
  readonly groups: readonly SettingsNavGroup[];
  readonly activeSection: SettingsSectionId;
  readonly searchQuery: string;
  readonly isDesktop: boolean;
  readonly mobileOpen?: boolean;
  readonly onCloseMobile?: () => void;
  readonly onSearchChange: (value: string) => void;
  readonly onSelectSection: (section: SettingsSectionId) => void;
}

export function SettingsSidebar({
  groups,
  activeSection,
  searchQuery,
  isDesktop,
  mobileOpen = false,
  onCloseMobile,
  onSearchChange,
  onSelectSection,
}: SettingsSidebarProps): React.ReactElement {
  const { data: session } = useSession();
  const hasAvailableUpdate = useDesktopUpdateStore(
    (s) => s.status === 'available',
  );

  const filteredGroups = useMemo(
    () => filterSettingsNavGroups(groups, searchQuery),
    [groups, searchQuery],
  );

  const userName = session?.user?.name || (isDesktop ? 'Local Owner' : 'Guest');
  const userSubtitle =
    session?.user?.email ||
    (isDesktop ? 'local@logyxcode.desktop' : 'Not signed in');
  const avatarSrc = resolveUserAvatar(
    session?.user?.image,
    session?.user?.id || session?.user?.email || userName,
  );
  const initials = userName.slice(0, 2).toUpperCase();

  return (
    <aside
      id="settings-sidebar-nav"
      aria-label="Settings navigation"
      className={cn(
        'flex-col min-h-0 border-r border-border/60 bg-background md:static md:inset-auto md:z-auto md:flex md:w-auto md:shadow-none md:bg-muted/35 md:dark:bg-card/45',
        mobileOpen
          ? 'absolute inset-y-0 left-0 z-30 flex w-[min(280px,85vw)] shadow-xl'
          : 'hidden',
      )}
    >
      <div className="flex items-center justify-between border-b border-border/60 px-3.5 py-2.5 md:hidden shrink-0">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Settings
        </span>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="h-7 w-7 text-muted-foreground hover:text-foreground"
              aria-label="Close settings navigation"
              onClick={onCloseMobile}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            Close menu
          </TooltipContent>
        </Tooltip>
      </div>

      <div className="p-3.5 pb-2.5 shrink-0 space-y-3">
        <div className="flex items-center gap-2.5 px-1.5 py-1">
          <Avatar className="h-9 w-9 rounded-lg shrink-0">
            <AvatarImage src={avatarSrc} alt={userName} />
            <AvatarFallback className="rounded-lg text-xs font-semibold">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 min-w-0">
              <p className="truncate text-sm font-medium leading-tight text-foreground">
                {userName}
              </p>
              {session?.user && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Edit profile"
                      onClick={() => onSelectSection('account')}
                      className="h-6 w-6 shrink-0 text-muted-foreground hover:text-foreground"
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={6}>
                    Edit profile
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
            <p className="truncate text-[11px] leading-tight text-muted-foreground">
              {userSubtitle}
            </p>
          </div>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search"
            aria-label="Search settings"
            className="h-8 pl-8 pr-7 text-xs"
          />
          {searchQuery && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute right-0.5 top-1/2 -translate-y-1/2 h-7 w-7 text-muted-foreground hover:text-foreground"
              aria-label="Clear settings search"
              onClick={() => onSearchChange('')}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>

      <nav className="flex-1 min-h-0 overflow-y-auto px-2.5 pb-3.5 space-y-4">
        {filteredGroups.length === 0 ? (
          <p className="px-2 py-4 text-center text-xs text-muted-foreground">
            No settings match &ldquo;{searchQuery.trim()}&rdquo;
          </p>
        ) : (
          filteredGroups.map((group) => (
            <div key={group.id} className="space-y-1">
              <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.id === activeSection;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`settings-nav-${item.id}`}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => onSelectSection(item.id)}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors cursor-pointer',
                        isActive
                          ? 'bg-foreground/10 text-foreground font-medium'
                          : 'text-muted-foreground hover:bg-foreground/5 hover:text-foreground',
                      )}
                    >
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0',
                          isActive ? 'text-foreground' : 'text-muted-foreground',
                        )}
                        aria-hidden="true"
                      />
                      <span className="truncate flex-1">{item.label}</span>
                      {isDesktop &&
                        item.id === 'updates' &&
                        hasAvailableUpdate && (
                          <span
                            aria-label="Update available"
                            className="h-2 w-2 shrink-0 rounded-full bg-primary"
                          />
                        )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </nav>

      <div className="shrink-0 border-t border-border/60 px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => {
            void openDocumentationLink(DOCS_PATHS.changelog, isDesktop).catch(
              () => undefined,
            );
          }}
          className="flex w-full cursor-pointer items-center justify-between rounded-md px-1.5 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
        >
          <span>LogyxCode</span>
          <span className="font-mono tabular-nums">{APP_VERSION_TAG}</span>
        </button>
      </div>
    </aside>
  );
}
