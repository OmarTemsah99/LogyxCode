'use client';

import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';
import { VisuallyHidden } from '@/components/ui/visually-hidden';
import { isTauriRuntime } from '@/lib/desktop-runtime';
import { useUIStore, type SettingsSectionId } from '@/store/useUIStore';
import {
  getSettingsNavGroups,
  resolveActiveSettingsItem,
} from './settings-config';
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
    case 'docs':
      return isDesktop ? <DocsLinksTab /> : <AccountTab isDesktop={false} />;
  }
}

export function SettingsModal(): React.ReactElement {
  const isSettingsOpen = useUIStore((s) => s.isSettingsOpen);
  const settingsSection = useUIStore((s) => s.settingsSection);
  const setSettingsSection = useUIStore((s) => s.setSettingsSection);
  const closeSettings = useUIStore((s) => s.closeSettings);

  const [mounted, setMounted] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key === ',') {
        event.preventDefault();
        const state = useUIStore.getState();
        if (state.isSettingsOpen) {
          state.closeSettings();
        } else {
          state.openSettings();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const isDesktop = mounted && isTauriRuntime();
  const navGroups = useMemo(() => getSettingsNavGroups(isDesktop), [isDesktop]);
  const activeItem = useMemo(
    () => resolveActiveSettingsItem(navGroups, settingsSection),
    [navGroups, settingsSection],
  );
  const ActiveIcon = activeItem.icon;

  const handleOpenChange = (open: boolean): void => {
    if (!open) {
      setSearchQuery('');
      closeSettings();
    }
  };

  return (
    <Dialog open={isSettingsOpen} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="w-[95vw] max-w-[960px] sm:max-w-[960px] h-[82vh] max-h-[760px] sm:max-h-[760px] p-0 gap-0 overflow-hidden grid grid-cols-1 md:grid-cols-[240px_1fr] bg-background border-border/70"
      >
        <VisuallyHidden>
          <DialogTitle>Settings — {activeItem.label}</DialogTitle>
          <DialogDescription>
            Manage your LogyxCode account, appearance, shortcuts, storage, sync,
            and workspace preferences.
          </DialogDescription>
        </VisuallyHidden>

        <SettingsSidebar
          groups={navGroups}
          activeSection={activeItem.id}
          searchQuery={searchQuery}
          isDesktop={isDesktop}
          onSearchChange={setSearchQuery}
          onSelectSection={setSettingsSection}
        />

        <div className="flex flex-col min-h-0 min-w-0 bg-background">
          <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border/60 bg-background/95 px-6 backdrop-blur-sm">
            <div className="flex items-center gap-2.5 min-w-0">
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
            </div>
          </header>

          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5">
            {renderSettingsTab(activeItem.id, isDesktop)}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
