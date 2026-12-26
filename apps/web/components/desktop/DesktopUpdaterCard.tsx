'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  checkDesktopAppUpdate,
  getDesktopAppVersion,
  installDesktopAppUpdate,
  type AppUpdateInfo,
  type UpdaterProgressEvent,
} from '@/lib/desktop-runtime';
import { getErrorMessage } from '@/components/settings/tabs/shared';

type UpdaterStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'installing'
  | 'error';

export function DesktopUpdaterCard(): React.ReactElement {
  const [currentVersion, setCurrentVersion] = useState<string | null>(null);
  const [status, setStatus] = useState<UpdaterStatus>('idle');
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [progress, setProgress] = useState<UpdaterProgressEvent | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getDesktopAppVersion()
      .then((version) => {
        if (active && version) {
          setCurrentVersion(version);
        }
      })
      .catch(() => {
        // Ignore version lookup failures outside native Tauri context
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCheck = useCallback(async () => {
    setStatus('checking');
    setErrorMessage(null);
    try {
      const info = await checkDesktopAppUpdate();
      if (!info) {
        setStatus('idle');
        return;
      }
      setCurrentVersion(info.currentVersion);
      setUpdateInfo(info);
      setStatus(info.updateAvailable ? 'available' : 'up-to-date');
    } catch (err) {
      setErrorMessage(
        getErrorMessage(err, 'Unable to check for updates right now.'),
      );
      setStatus('error');
    }
  }, []);

  const handleInstall = useCallback(async () => {
    setStatus('installing');
    setErrorMessage(null);
    setProgress({
      stage: 'downloading',
      downloadedBytes: 0,
      totalBytes: null,
      percent: 0,
    });
    try {
      await installDesktopAppUpdate((evt) => {
        setProgress(evt);
      });
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Unable to install the update.'));
      setStatus('error');
    }
  }, []);

  const progressPercent = progress?.percent ?? null;
  const stageLabel =
    progress?.stage === 'installing'
      ? 'Installing update…'
      : progress?.stage === 'restarting'
        ? 'Restarting LogyxCode…'
        : 'Downloading update…';

  return (
    <section aria-label="App Updates" className="space-y-2.5">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        App Updates
      </h3>
      <Card className="gap-4 py-4">
        <CardHeader className="px-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <CardTitle className="text-sm">LogyxCode Desktop</CardTitle>
              <CardDescription className="text-xs">
                Signed in-place updates via GitHub Releases.
              </CardDescription>
            </div>
            <Badge variant="secondary" className="font-mono text-xs tabular-nums">
              {currentVersion ? `v${currentVersion}` : 'Desktop'}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-3 px-4">
          {status === 'up-to-date' && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs text-foreground"
            >
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-emerald-500"
                aria-hidden="true"
              />
              <span>You&apos;re on the latest version.</span>
            </div>
          )}

          {status === 'available' && updateInfo?.version && (
            <div
              role="status"
              className="space-y-1.5 rounded-lg border border-primary/35 bg-primary/5 px-3 py-2.5 text-xs"
            >
              <p className="font-semibold text-foreground">
                LogyxCode v{updateInfo.version} is available
              </p>
              {updateInfo.body && (
                <p className="whitespace-pre-line leading-relaxed text-muted-foreground">
                  {updateInfo.body}
                </p>
              )}
            </div>
          )}

          {status === 'installing' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  {stageLabel}
                </span>
                {progressPercent !== null && (
                  <span className="font-mono tabular-nums text-foreground">
                    {progressPercent}%
                  </span>
                )}
              </div>
              <div
                role="progressbar"
                aria-label="Update download progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPercent ?? undefined}
                className="h-2 w-full overflow-hidden rounded-full bg-muted"
              >
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-200"
                  style={{ width: `${progressPercent ?? 15}%` }}
                />
              </div>
            </div>
          )}

          {status === 'error' && errorMessage && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {errorMessage}
            </p>
          )}

          <p className="inline-flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
            <ShieldCheck
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500"
              aria-hidden="true"
            />
            <span>
              Your local <code className="font-mono">.logyx/</code> workspace,
              plugins, and vault folders stay untouched across updates.
            </span>
          </p>
        </CardContent>

        <CardFooter className="flex flex-wrap items-center justify-end gap-2 px-4">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={status === 'checking' || status === 'installing'}
            onClick={() => void handleCheck()}
            className="gap-1.5"
          >
            {status === 'checking' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{status === 'checking' ? 'Checking…' : 'Check for Updates'}</span>
          </Button>
          {status === 'available' && updateInfo?.version && (
            <Button
              type="button"
              variant="solid"
              size="sm"
              onClick={() => void handleInstall()}
              className="gap-1.5"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Update &amp; Restart</span>
            </Button>
          )}
        </CardFooter>
      </Card>
    </section>
  );
}
