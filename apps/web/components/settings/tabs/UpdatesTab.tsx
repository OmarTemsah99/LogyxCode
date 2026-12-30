'use client';

import { useEffect, useState } from 'react';
import { Activity, ExternalLink, History, Sparkles } from 'lucide-react';
import { DesktopUpdaterCard } from '@/components/desktop/DesktopUpdaterCard';
import {
  COLLAB_DEBUG_TOGGLE_EVENT,
  isCollabDebugEnabled,
  setCollabDebugEnabled,
} from '@/components/ThoughtsBoard/v2/collabDiagnostics';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { isTauriRuntime } from '@/lib/desktop-runtime';
import { openAttachmentExternal } from '@/lib/download-file';
import { DOCS_PATHS, openDocumentationLink } from '@/lib/external-docs';

const RELEASES_URL = 'https://github.com/OmarTemsah99/LogyxCode/releases';

export function UpdatesTab(): React.ReactElement {
  const [diagnosticsEnabled, setDiagnosticsEnabled] = useState(false);

  useEffect(() => {
    setDiagnosticsEnabled(isCollabDebugEnabled());
    const handleToggle = (event: Event): void => {
      const detail = (event as CustomEvent<{ readonly enabled?: boolean }>).detail;
      setDiagnosticsEnabled(
        typeof detail?.enabled === 'boolean'
          ? detail.enabled
          : isCollabDebugEnabled(),
      );
    };
    window.addEventListener(COLLAB_DEBUG_TOGGLE_EVENT, handleToggle);
    return () => {
      window.removeEventListener(COLLAB_DEBUG_TOGGLE_EVENT, handleToggle);
    };
  }, []);

  const handleOpenReleases = async () => {
    await openAttachmentExternal(RELEASES_URL).catch(() => undefined);
  };

  const handleOpenChangelog = async () => {
    await openDocumentationLink(DOCS_PATHS.changelog, isTauriRuntime()).catch(
      () => undefined,
    );
  };

  const handleToggleDiagnostics = (checked: boolean): void => {
    setDiagnosticsEnabled(checked);
    setCollabDebugEnabled(checked);
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <DesktopUpdaterCard />

      <section aria-label="Multiplayer Diagnostics" className="space-y-2.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Multiplayer Diagnostics
        </h3>
        <Card className="gap-4 py-4">
          <CardHeader className="px-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Activity className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Collaboration Flight Recorder</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Show live drag, presence, and sync telemetry overlay with
                  one-click JSON trace export. Toggle anytime with{' '}
                  <kbd className="rounded border border-border bg-muted px-1 py-0.5 font-mono text-[10px] text-foreground">
                    Cmd/Ctrl+Shift+Alt+D
                  </kbd>
                  .
                </CardDescription>
              </div>
              <Switch
                checked={diagnosticsEnabled}
                onCheckedChange={handleToggleDiagnostics}
                aria-label="Toggle Collaboration Flight Recorder"
              />
            </div>
          </CardHeader>
        </Card>
      </section>

      <section aria-label="Release History" className="space-y-2.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Release History &amp; About
        </h3>
        <Card className="gap-4 py-4">
          <CardHeader className="px-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>GitHub Releases</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Review full changelogs, installers, and signed checksums for
                  macOS, Windows, and Linux.
                </CardDescription>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => void handleOpenChangelog()}
                >
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>View Changelog</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => void handleOpenReleases()}
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>View Releases</span>
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-4 text-xs text-muted-foreground leading-relaxed">
            LogyxCode Desktop checks automatically at launch, every 4 hours,
            and when returning online. Available updates also appear in the top
            bar and profile menu.
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
