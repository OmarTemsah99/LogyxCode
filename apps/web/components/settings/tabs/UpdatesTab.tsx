'use client';

import { ExternalLink, Sparkles } from 'lucide-react';
import { DesktopUpdaterCard } from '@/components/desktop/DesktopUpdaterCard';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { openAttachmentExternal } from '@/lib/download-file';

const RELEASES_URL = 'https://github.com/OmarTemsah99/LogyxCode/releases';

export function UpdatesTab(): React.ReactElement {
  const handleOpenReleases = async () => {
    await openAttachmentExternal(RELEASES_URL).catch(() => undefined);
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <DesktopUpdaterCard />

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
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0 gap-1.5"
                onClick={() => void handleOpenReleases()}
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>View Releases</span>
              </Button>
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
