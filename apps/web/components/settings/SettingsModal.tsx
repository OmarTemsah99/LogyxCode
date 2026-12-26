'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { VisuallyHidden } from '@/components/ui/visually-hidden';
import { isTauriRuntime } from '@/lib/desktop-runtime';
import { cn } from '@/lib/utils';
import { useUIStore, type SettingsSectionId } from '@/store/useUIStore';
import {
  getSettingsNavGroups,
  resolveActiveSettingsItem,
} from './settings-config';
import {
  SettingsDirtyProvider,
  useSettingsDirty,
} from './settings-dirty-context';
import { SettingsSidebar } from './SettingsSidebar';
import { AccountTab } from './tabs/AccountTab';
import { ApiKeysTab } from './tabs/ApiKeysTab';
import { AppearanceTab } from './tabs/AppearanceTab';
import { CloudSyncTab } from './tabs/CloudSyncTab';
import { DocsLinksTab } from './tabs/DocsLinksTab';
import { PlanTab } from './tabs/PlanTab';
import { PluginsTab } from './tabs/PluginsTab';
import { ShortcutsTab } from './tabs/ShortcutsTab';
import { StorageTab } from './tabs/StorageTab';
import { UpdatesTab } from './tabs/UpdatesTab';
import { WorkspaceTab } from './tabs/WorkspaceTab';

function renderSettingsTab(
  section: SettingsSectionId,
  isDesktop: boolean,
): React.ReactElement {
  switch (section) {
    case 'account':
      return <AccountTab isDesktop={isDesktop} />;
    case 'appearance':
      return <AppearanceTab />;
    case 'shortcuts':
      return <ShortcutsTab />;
    case 'api-keys':
      return <ApiKeysTab isDesktop={isDesktop} />;
    case 'plugins':
      return <PluginsTab isDesktop={isDesktop} />;
    case 'storage':
      return <StorageTab isDesktop={isDesktop} />;
    case 'sync':
      return isDesktop ? <CloudSyncTab /> : <StorageTab isDesktop={false} />;
    case 'workspace':
      return <WorkspaceTab isDesktop={isDesktop} />;
    case 'plan':
      return <PlanTab isDesktop={isDesktop} />;
    case 'updates':
      return isDesktop ? <UpdatesTab /> : <AccountTab isDesktop={false} />;
    case 'docs':
      return isDesktop ? <DocsLinksTab /> : <AccountTab isDesktop={false} />;
  }
}

const SETTINGS_SHAKE_KEYFRAMES = `
@keyframes settings-unsaved-shake {
  0%, 100% { transform: translateX(0); }
  15%, 45%, 75% { transform: translateX(-5px); }
  30%, 60%, 90% { transform: translateX(5px); }
}
`;

const SHAKE_DURATION_MS = 420;

interface UnsavedChangesBarProps {
  readonly isSaving: boolean;
  readonly shakeTick: number;
  readonly onReset: () => void;
  readonly onSave: () => Promise<void>;
}

function UnsavedChangesBar({
  isSaving,
  shakeTick,
  onReset,
  onSave,
}: UnsavedChangesBarProps): React.ReactElement {
  const [isShaking, setIsShaking] = useState(false);
  const lastShakeTickRef = useRef(shakeTick);

  useEffect(() => {
    if (shakeTick <= lastShakeTickRef.current) return;
    lastShakeTickRef.current = shakeTick;
    setIsShaking(true);
    const timer = setTimeout(() => {
      setIsShaking(false);
    }, SHAKE_DURATION_MS);
    return () => clearTimeout(timer);
  }, [shakeTick]);

  return (
    <div className="pointer-events-none absolute inset-x-4 bottom-4 z-20 flex justify-center sm:inset-x-6">
      <style>{SETTINGS_SHAKE_KEYFRAMES}</style>
      <div
        role="status"
        aria-live="polite"
        data-shaking={isShaking ? 'true' : undefined}
        className={cn(
          'pointer-events-auto flex w-full max-w-2xl flex-wrap items-center justify-between gap-3 rounded-xl border bg-popover/95 px-4 py-2.5 text-popover-foreground shadow-lg backdrop-blur-md transition-[border-color,box-shadow] duration-150',
          isShaking
            ? 'border-destructive/60 ring-2 ring-destructive/50 animate-[settings-unsaved-shake_0.4s_ease-in-out] motion-reduce:animate-none'
            : 'border-border/80 animate-in fade-in-0 slide-in-from-bottom-2 duration-150 motion-reduce:animate-none',
        )}
      >
        <p className="text-sm font-medium text-foreground">
          Careful — you have unsaved changes!
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isSaving}
            onClick={onReset}
          >
            Reset
          </Button>
          <Button
            type="button"
            variant="solid"
            size="sm"
            disabled={isSaving}
            onClick={() => void onSave()}
          >
            {isSaving && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            )}
            <span>Save Changes</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

function SettingsModalContent(): React.ReactElement {
  const isSettingsOpen = useUIStore((s) => s.isSettingsOpen);
  const settingsSection = useUIStore((s) => s.settingsSection);
  const setSettingsSection = useUIStore((s) => s.setSettingsSection);
  const closeSettings = useUIStore((s) => s.closeSettings);
  const { isDirty, isSaving, shakeTick, save, reset, triggerShake } =
    useSettingsDirty();

  const [mounted, setMounted] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key === ',') {
        event.preventDefault();
        const state = useUIStore.getState();
        if (state.isSettingsOpen) {
          if (isDirty) {
            triggerShake();
            return;
          }
          state.closeSettings();
        } else {
          state.openSettings();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDirty, triggerShake]);

  const isDesktop = mounted && isTauriRuntime();
  const navGroups = useMemo(() => getSettingsNavGroups(isDesktop), [isDesktop]);
  const activeItem = useMemo(
    () => resolveActiveSettingsItem(navGroups, settingsSection),
    [navGroups, settingsSection],
  );
  const ActiveIcon = activeItem.icon;

  const handleOpenChange = (open: boolean): void => {
    if (!open) {
      if (isDirty) {
        triggerShake();
        return;
      }
      setSearchQuery('');
      setMobileNavOpen(false);
      closeSettings();
    }
  };

  const handleSelectSection = (section: SettingsSectionId): void => {
    if (section !== activeItem.id && isDirty) {
      triggerShake();
      return;
    }
    setSettingsSection(section);
    setMobileNavOpen(false);
  };

  return (
    <Dialog open={isSettingsOpen} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={(event) => {
          if (mobileNavOpen) {
            event.preventDefault();
            setMobileNavOpen(false);
            return;
          }
          if (isDirty) {
            event.preventDefault();
            triggerShake();
          }
        }}
        className="w-[95vw] max-w-[960px] sm:max-w-[960px] h-[82dvh] max-h-[760px] sm:max-h-[760px] p-0 gap-0 overflow-hidden grid grid-cols-1 md:grid-cols-[240px_1fr] bg-background border-border/70"
      >
        <VisuallyHidden>
          <DialogTitle>Settings — {activeItem.label}</DialogTitle>
          <DialogDescription>
            Manage your LogyxCode account, appearance, shortcuts, storage, sync,
            and workspace preferences.
          </DialogDescription>
        </VisuallyHidden>

        {mobileNavOpen && (
          <button
            type="button"
            tabIndex={-1}
            aria-label="Dismiss settings navigation"
            onClick={() => setMobileNavOpen(false)}
            className="absolute inset-0 z-20 bg-scrim md:hidden cursor-pointer"
          />
        )}

        <SettingsSidebar
          groups={navGroups}
          activeSection={activeItem.id}
          searchQuery={searchQuery}
          isDesktop={isDesktop}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
          onSearchChange={setSearchQuery}
          onSelectSection={handleSelectSection}
        />

        <div className="relative flex flex-col min-h-0 min-w-0 bg-background">
          <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border/60 bg-background/95 px-4 sm:px-6 backdrop-blur-sm">
            <div className="flex items-center gap-2.5 min-w-0">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="md:hidden shrink-0 text-muted-foreground hover:text-foreground"
                    aria-label="Open settings navigation"
                    aria-expanded={mobileNavOpen}
                    aria-controls="settings-sidebar-nav"
                    onClick={() => setMobileNavOpen((open) => !open)}
                  >
                    <Menu className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  Navigation
                </TooltipContent>
              </Tooltip>
              <ActiveIcon
                className="h-4 w-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold leading-tight text-foreground">
                  {activeItem.label}
                </h2>
                <p className="truncate text-xs text-muted-foreground hidden sm:block">
                  {activeItem.description}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Kbd className="hidden sm:inline-flex font-mono text-[10px]">
                ESC
              </Kbd>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="text-muted-foreground hover:text-foreground"
                    aria-label="Close settings"
                    onClick={() => handleOpenChange(false)}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  Close settings
                </TooltipContent>
              </Tooltip>
            </div>
          </header>

          <div
            className={cn(
              'flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5',
              isDirty && 'pb-24',
            )}
          >
            {renderSettingsTab(activeItem.id, isDesktop)}
          </div>

          {isDirty && (
            <UnsavedChangesBar
              isSaving={isSaving}
              shakeTick={shakeTick}
              onReset={reset}
              onSave={save}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function SettingsModal(): React.ReactElement {
  return (
    <SettingsDirtyProvider>
      <SettingsModalContent />
    </SettingsDirtyProvider>
  );
}
