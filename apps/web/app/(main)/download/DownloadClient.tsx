'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  HardDrive,
  Laptop,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Terminal,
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
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { isTauriRuntime } from '@/lib/desktop-runtime';
import {
  DESKTOP_PLATFORMS,
  detectPlatformAsync,
  getPlatformMeta,
  GITHUB_ALL_RELEASES_URL,
  GITHUB_RELEASES_API_URL,
  resolveReleaseDownloads,
  type DesktopPlatformId,
  type DetectionConfidence,
  type GitHubReleasePayload,
} from '@/lib/detect-platform';
import { cn } from '@/lib/utils';

type AutoDownloadState = 'idle' | 'counting' | 'started' | 'cancelled';

const AUTO_DOWNLOAD_SECONDS = 2;

export interface DownloadClientProps {
  readonly onTriggerDownload?: (url: string, fileName?: string) => void;
}

function defaultTriggerDownload(url: string, fileName?: string): void {
  if (typeof document === 'undefined') {
    return;
  }
  const anchor = document.createElement('a');
  anchor.href = url;
  if (fileName) {
    anchor.setAttribute('download', fileName);
  }
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

function getAutoDownloadKey(
  tagName: string,
  platformId: DesktopPlatformId,
): string {
  return `logyx_auto_download:${tagName}:${platformId}`;
}

function hasAutoDownloadRun(key: string): boolean {
  try {
    return (
      typeof window !== 'undefined' && window.sessionStorage.getItem(key) === '1'
    );
  } catch {
    return false;
  }
}

function markAutoDownloadHandled(key: string): void {
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(key, '1');
    }
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function isAutoDownloadDisabledByQuery(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('auto') === '0'
    );
  } catch {
    return false;
  }
}

function getPlatformIcon(id: DesktopPlatformId) {
  if (id === 'windows-x64') {
    return Monitor;
  }
  if (id === 'linux-x64') {
    return Terminal;
  }
  return Laptop;
}

function defaultInstallTab(id: DesktopPlatformId): string {
  if (id === 'windows-x64') return 'windows';
  if (id === 'linux-x64') return 'linux';
  return 'macos';
}

export function DownloadClient({ onTriggerDownload }: DownloadClientProps = {}) {
  const router = useRouter();
  const [selectedPlatform, setSelectedPlatform] =
    useState<DesktopPlatformId>('macos-arm64');
  const [detectedPlatform, setDetectedPlatform] =
    useState<DesktopPlatformId | null>(null);
  const [confidence, setConfidence] =
    useState<DetectionConfidence>('fallback');
  const [isMobileDevice, setIsMobileDevice] = useState(false);
  const [release, setRelease] = useState<GitHubReleasePayload | null>(null);
  const [releaseStatus, setReleaseStatus] = useState<
    'loading' | 'ready' | 'unavailable'
  >('loading');
  const [installTab, setInstallTab] = useState<string>('macos');
  const [autoDownloadState, setAutoDownloadState] =
    useState<AutoDownloadState>('idle');
  const [countdownSeconds, setCountdownSeconds] = useState<number>(
    AUTO_DOWNLOAD_SECONDS,
  );
  const userSelectedRef = useRef(false);
  const autoTriggeredRef = useRef(false);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const onTriggerDownloadRef = useRef(onTriggerDownload);

  useEffect(() => {
    onTriggerDownloadRef.current = onTriggerDownload;
  }, [onTriggerDownload]);

  const clearCountdown = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearCountdown();
    };
  }, [clearCountdown]);

  useEffect(() => {
    if (isTauriRuntime()) {
      router.replace('/workspace');
      return;
    }

    let cancelled = false;

    void detectPlatformAsync().then((result) => {
      if (cancelled) return;
      setDetectedPlatform(result.platformId);
      setConfidence(result.confidence);
      setIsMobileDevice(result.isMobile);
      if (!userSelectedRef.current) {
        setSelectedPlatform(result.platformId);
        setInstallTab(defaultInstallTab(result.platformId));
      }
    });

    const controller = new AbortController();
    fetch(GITHUB_RELEASES_API_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as GitHubReleasePayload;
        if (!cancelled && data && Array.isArray(data.assets)) {
          setRelease(data);
          setReleaseStatus('ready');
        } else if (!cancelled) {
          setReleaseStatus('unavailable');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setReleaseStatus('unavailable');
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [router]);

  const resolvedDownloads = useMemo(
    () => resolveReleaseDownloads(release),
    [release],
  );
  const activeMeta = getPlatformMeta(selectedPlatform);
  const activeDownload = resolvedDownloads[selectedPlatform];
  const ActiveIcon = getPlatformIcon(selectedPlatform);
  const isMacSelected =
    selectedPlatform === 'macos-arm64' || selectedPlatform === 'macos-x64';
  const versionLabel = release?.tag_name ?? 'Latest Release';
  const activeSessionKey = release
    ? getAutoDownloadKey(release.tag_name, detectedPlatform ?? selectedPlatform)
    : null;

  useEffect(() => {
    if (
      releaseStatus !== 'ready' ||
      !release ||
      !detectedPlatform ||
      isMobileDevice ||
      confidence === 'fallback' ||
      userSelectedRef.current ||
      autoTriggeredRef.current ||
      isAutoDownloadDisabledByQuery()
    ) {
      return;
    }

    const primary = resolvedDownloads[detectedPlatform].primary;
    if (!primary.isDirectAsset) {
      return;
    }

    const sessionKey = getAutoDownloadKey(release.tag_name, detectedPlatform);
    if (hasAutoDownloadRun(sessionKey)) {
      return;
    }

    autoTriggeredRef.current = true;
    setAutoDownloadState('counting');
    setCountdownSeconds(AUTO_DOWNLOAD_SECONDS);

    let remaining = AUTO_DOWNLOAD_SECONDS;
    countdownTimerRef.current = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearCountdown();
        markAutoDownloadHandled(sessionKey);
        setCountdownSeconds(0);
        setAutoDownloadState('started');
        (onTriggerDownloadRef.current ?? defaultTriggerDownload)(
          primary.url,
          primary.fileName,
        );
        return;
      }
      setCountdownSeconds(remaining);
    }, 1000);
  }, [
    clearCountdown,
    confidence,
    detectedPlatform,
    isMobileDevice,
    release,
    releaseStatus,
    resolvedDownloads,
  ]);

  const handleSelectPlatform = (platformId: DesktopPlatformId) => {
    userSelectedRef.current = true;
    clearCountdown();
    setAutoDownloadState((current) =>
      current === 'counting' ? 'cancelled' : current,
    );
    setSelectedPlatform(platformId);
    setInstallTab(defaultInstallTab(platformId));
  };

  const handleCancelAutoDownload = () => {
    clearCountdown();
    if (activeSessionKey) {
      markAutoDownloadHandled(activeSessionKey);
    }
    setAutoDownloadState('cancelled');
  };

  const handleDownloadNow = () => {
    clearCountdown();
    if (activeSessionKey) {
      markAutoDownloadHandled(activeSessionKey);
    }
    setCountdownSeconds(0);
    setAutoDownloadState('started');
    (onTriggerDownloadRef.current ?? defaultTriggerDownload)(
      activeDownload.primary.url,
      activeDownload.primary.fileName,
    );
  };

  const handleDirectLinkClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    url: string,
    fileName?: string,
  ) => {
    clearCountdown();
    if (activeSessionKey) {
      markAutoDownloadHandled(activeSessionKey);
    }
    setAutoDownloadState((current) =>
      current === 'counting' ? 'started' : current,
    );
    if (onTriggerDownloadRef.current) {
      event.preventDefault();
      onTriggerDownloadRef.current(url, fileName);
    }
  };

  return (
    <main className="min-h-dvh w-full pt-24 pb-20 text-foreground">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-6">
        {/* Hero */}
        <header className="space-y-4 border-b border-border/60 pb-8">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="font-mono text-xs">
              {releaseStatus === 'ready' ? versionLabel : 'Open Source · MIT'}
            </Badge>
            <Badge variant="secondary" className="font-mono text-xs">
              Local Unlimited · Free Forever
            </Badge>
            <Badge variant="outline" className="font-mono text-xs">
              macOS · Windows · Linux
            </Badge>
          </div>
          <h1 className="text-4xl font-bold tracking-tight text-foreground md:text-5xl">
            Download LogyxCode Desktop
          </h1>
          <p className="max-w-[68ch] text-lg leading-relaxed text-muted-foreground">
            Run LogyxCode locally with SQLite WAL storage, optional
            Obsidian-style Markdown mirroring, signed in-app auto-updates, and a
            built-in loopback MCP server—or connect optionally to Cloud,
            Self-Hosted, or LAN sync.
          </p>
        </header>

        {/* Auto-Download Status Banner */}
        {autoDownloadState === 'counting' &&
        activeDownload.primary.isDirectAsset ? (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-primary/40 bg-primary/10 px-5 py-3.5 text-sm text-foreground"
          >
            <div className="flex items-center gap-2.5">
              <Download
                className="size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span>
                Starting download for{' '}
                <strong className="font-semibold">{activeMeta.name}</strong>
                {activeDownload.primary.fileName ? (
                  <>
                    {' '}
                    (
                    <code className="font-mono text-xs">
                      {activeDownload.primary.fileName}
                    </code>
                    )
                  </>
                ) : null}{' '}
                in <span className="font-mono font-semibold">{countdownSeconds}s</span>…
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCancelAutoDownload}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleDownloadNow}
              >
                Download now
              </Button>
            </div>
          </div>
        ) : null}

        {autoDownloadState === 'started' &&
        activeDownload.primary.isDirectAsset ? (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border/70 bg-muted/40 px-5 py-3.5 text-sm text-foreground"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2
                className="size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span>
                Your download for{' '}
                <strong className="font-semibold">{activeMeta.name}</strong>
                {activeDownload.primary.fileName ? (
                  <>
                    {' '}
                    (
                    <code className="font-mono text-xs">
                      {activeDownload.primary.fileName}
                    </code>
                    )
                  </>
                ) : null}{' '}
                has started.
              </span>
            </div>
            <a
              href={activeDownload.primary.url}
              download={activeDownload.primary.fileName ?? ''}
              rel="noopener noreferrer"
              onClick={(event) =>
                handleDirectLinkClick(
                  event,
                  activeDownload.primary.url,
                  activeDownload.primary.fileName,
                )
              }
              className="text-xs font-medium text-primary underline underline-offset-4 hover:text-primary/80"
            >
              Download again
            </a>
          </div>
        ) : null}

        {/* Recommended Download Card */}
        <section aria-labelledby="recommended-download-heading">
          <Card className="border-primary/30 bg-card shadow-lg">
            <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant="outline"
                    className="border-primary/40 bg-primary/10 text-xs text-primary"
                  >
                    {detectedPlatform === selectedPlatform && !isMobileDevice
                      ? confidence === 'high'
                        ? 'Detected for your device'
                        : 'Recommended for your device'
                      : 'Selected platform'}
                  </Badge>
                  <span className="font-mono text-xs text-muted-foreground">
                    {activeMeta.archLabel}
                  </span>
                </div>
                <CardTitle
                  id="recommended-download-heading"
                  className="flex items-center gap-3 text-2xl font-bold"
                >
                  <ActiveIcon
                    className="size-6 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  {activeMeta.name}
                </CardTitle>
                <CardDescription className="max-w-[60ch] text-sm leading-relaxed">
                  {activeMeta.requirements}. {activeMeta.installHint}
                </CardDescription>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <Badge variant="secondary" className="font-mono text-xs">
                  {releaseStatus === 'loading'
                    ? 'Checking latest release…'
                    : versionLabel}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {isMobileDevice ? (
                <p className="rounded-lg border border-border/70 bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                  You appear to be visiting from a mobile device. LogyxCode
                  Desktop is available for macOS, Windows, and Linux—choose a
                  platform below or open the{' '}
                  <Link
                    href="/workspace"
                    className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
                  >
                    Web App
                  </Link>
                  .
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-3">
                <Button asChild variant="solid" size="lg">
                  {activeDownload.primary.isDirectAsset ? (
                    <a
                      href={activeDownload.primary.url}
                      download={activeDownload.primary.fileName ?? ''}
                      rel="noopener noreferrer"
                      aria-label={activeDownload.primary.label}
                      onClick={(event) =>
                        handleDirectLinkClick(
                          event,
                          activeDownload.primary.url,
                          activeDownload.primary.fileName,
                        )
                      }
                    >
                      <Download className="size-4" aria-hidden="true" />
                      <span>{activeDownload.primary.label}</span>
                      {activeDownload.primary.sizeLabel ? (
                        <span className="font-mono text-xs opacity-85">
                          ({activeDownload.primary.sizeLabel})
                        </span>
                      ) : null}
                    </a>
                  ) : (
                    <a
                      href={activeDownload.primary.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={activeDownload.primary.label}
                    >
                      <Download className="size-4" aria-hidden="true" />
                      <span>{activeDownload.primary.label}</span>
                    </a>
                  )}
                </Button>

                {activeDownload.secondary ? (
                  <Button asChild variant="outline" size="lg">
                    {activeDownload.secondary.isDirectAsset ? (
                      <a
                        href={activeDownload.secondary.url}
                        download={activeDownload.secondary.fileName ?? ''}
                        rel="noopener noreferrer"
                        aria-label={activeDownload.secondary.label}
                        onClick={(event) =>
                          handleDirectLinkClick(
                            event,
                            activeDownload.secondary!.url,
                            activeDownload.secondary!.fileName,
                          )
                        }
                      >
                        <span>{activeDownload.secondary.label}</span>
                        {activeDownload.secondary.sizeLabel ? (
                          <span className="font-mono text-xs text-muted-foreground">
                            ({activeDownload.secondary.sizeLabel})
                          </span>
                        ) : null}
                      </a>
                    ) : (
                      <a
                        href={activeDownload.secondary.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={activeDownload.secondary.label}
                      >
                        <span>{activeDownload.secondary.label}</span>
                      </a>
                    )}
                  </Button>
                ) : null}

                {releaseStatus === 'unavailable' ? (
                  <Button asChild variant="ghost" size="lg">
                    <a
                      href={GITHUB_ALL_RELEASES_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span>View all releases</span>
                      <ExternalLink className="size-3.5" aria-hidden="true" />
                    </a>
                  </Button>
                ) : null}
              </div>

              {isMacSelected ? (
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Cpu className="size-3.5" aria-hidden="true" />
                  {selectedPlatform === 'macos-arm64' ? (
                    <span>
                      Using an Intel Mac?{' '}
                      <button
                        type="button"
                        onClick={() => handleSelectPlatform('macos-x64')}
                        className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
                      >
                        Switch to macOS (Intel)
                      </button>
                    </span>
                  ) : (
                    <span>
                      Using Apple Silicon (M1–M4)?{' '}
                      <button
                        type="button"
                        onClick={() => handleSelectPlatform('macos-arm64')}
                        className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
                      >
                        Switch to macOS (Apple Silicon)
                      </button>
                    </span>
                  )}
                </div>
              ) : null}
            </CardContent>

            <CardFooter className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border/60 pt-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <RefreshCw className="size-3.5 text-primary" aria-hidden="true" />
                Signed in-app auto-updates
              </span>
              <span className="inline-flex items-center gap-1.5">
                <HardDrive className="size-3.5 text-primary" aria-hidden="true" />
                Offline SQLite WAL inside <code className="font-mono">.logyx/</code>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="size-3.5 text-primary" aria-hidden="true" />
                MIT open source · zero telemetry
              </span>
            </CardFooter>
          </Card>
        </section>

        {/* All Platforms Grid */}
        <section aria-labelledby="all-platforms-heading" className="space-y-5">
          <div className="space-y-1">
            <h2
              id="all-platforms-heading"
              className="text-2xl font-semibold tracking-tight text-foreground"
            >
              All Desktop Platforms
            </h2>
            <p className="text-sm text-muted-foreground">
              Choose the installer matching your operating system and CPU
              architecture.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {DESKTOP_PLATFORMS.map((platform) => {
              const Icon = getPlatformIcon(platform.id);
              const download = resolvedDownloads[platform.id];
              const isActive = selectedPlatform === platform.id;
              const isRecommended =
                detectedPlatform === platform.id && !isMobileDevice;

              return (
                <Card
                  key={platform.id}
                  className={cn(
                    'flex h-full flex-col border-border/70 bg-card transition-colors',
                    isActive && 'border-primary/50 bg-primary/5',
                  )}
                >
                  <CardHeader className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <Icon
                        className="size-5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      {isRecommended ? (
                        <Badge
                          variant="outline"
                          className="border-primary/40 bg-primary/10 text-[10px] text-primary"
                        >
                          Recommended
                        </Badge>
                      ) : (
                        <Badge
                          variant="secondary"
                          className="font-mono text-[10px]"
                        >
                          {platform.primaryFormat}
                        </Badge>
                      )}
                    </div>
                    <div>
                      <CardTitle className="text-base">{platform.name}</CardTitle>
                      <CardDescription className="mt-1 font-mono text-xs">
                        {platform.archLabel}
                      </CardDescription>
                    </div>
                  </CardHeader>

                  <CardContent className="flex-1 text-xs leading-relaxed text-muted-foreground">
                    {platform.requirements}
                  </CardContent>

                  <CardFooter className="flex flex-col items-stretch gap-2 pt-0">
                    <Button
                      asChild
                      variant={isActive ? 'solid' : 'outline'}
                      size="sm"
                      className="w-full"
                    >
                      {download.primary.isDirectAsset ? (
                        <a
                          href={download.primary.url}
                          download={download.primary.fileName ?? ''}
                          rel="noopener noreferrer"
                          aria-label={`${platform.name} ${download.primary.format}`}
                          onClick={(event) =>
                            handleDirectLinkClick(
                              event,
                              download.primary.url,
                              download.primary.fileName,
                            )
                          }
                        >
                          <Download className="size-3.5" aria-hidden="true" />
                          <span>{`Download ${download.primary.format}`}</span>
                        </a>
                      ) : (
                        <a
                          href={download.primary.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${platform.name} ${download.primary.format}`}
                        >
                          <Download className="size-3.5" aria-hidden="true" />
                          <span>{`Releases (${download.primary.format})`}</span>
                        </a>
                      )}
                    </Button>
                    {download.secondary ? (
                      <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        className="w-full text-xs"
                      >
                        {download.secondary.isDirectAsset ? (
                          <a
                            href={download.secondary.url}
                            download={download.secondary.fileName ?? ''}
                            rel="noopener noreferrer"
                            aria-label={`${platform.name} ${download.secondary.format}`}
                            onClick={(event) =>
                              handleDirectLinkClick(
                                event,
                                download.secondary!.url,
                                download.secondary!.fileName,
                              )
                            }
                          >
                            Also available: {download.secondary.format}
                          </a>
                        ) : (
                          <a
                            href={download.secondary.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`${platform.name} ${download.secondary.format}`}
                          >
                            Also available: {download.secondary.format}
                          </a>
                        )}
                      </Button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSelectPlatform(platform.id)}
                        className="py-1 text-center text-xs text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {isActive ? 'Selected above' : 'Select instructions'}
                      </button>
                    )}
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        </section>

        <Separator />

        {/* Install & Auto-Update Notes */}
        <section aria-labelledby="install-notes-heading" className="space-y-5">
          <div className="space-y-1">
            <h2
              id="install-notes-heading"
              className="text-2xl font-semibold tracking-tight text-foreground"
            >
              Installation &amp; Auto-Updates
            </h2>
            <p className="text-sm text-muted-foreground">
              First-launch guidance for open-source beta builds and instructions
              for building directly from source.
            </p>
          </div>

          <Tabs
            value={installTab}
            onValueChange={setInstallTab}
            className="w-full"
          >
            <TabsList className="h-auto w-full flex-wrap justify-start sm:w-fit">
              <TabsTrigger value="macos">macOS</TabsTrigger>
              <TabsTrigger value="windows">Windows</TabsTrigger>
              <TabsTrigger value="linux">Linux</TabsTrigger>
              <TabsTrigger value="source">Build from Source</TabsTrigger>
            </TabsList>

            <TabsContent value="macos" className="mt-4">
              <Card className="border-border/70 bg-card/60">
                <CardContent className="space-y-3 py-5 text-sm leading-relaxed text-muted-foreground">
                  <p>
                    Open the downloaded{' '}
                    <code className="font-mono text-xs text-foreground">.dmg</code>{' '}
                    matching your chip (Apple Silicon{' '}
                    <code className="font-mono text-xs text-foreground">
                      aarch64
                    </code>{' '}
                    or Intel{' '}
                    <code className="font-mono text-xs text-foreground">
                      x64
                    </code>
                    ) and drag <strong className="text-foreground">LogyxCode</strong>{' '}
                    into <strong className="text-foreground">Applications</strong>.
                  </p>
                  <p>
                    Because community beta builds are not yet Apple-notarized,
                    macOS Gatekeeper may warn on first launch. Clear the
                    quarantine flag once with:
                  </p>
                  <pre className="overflow-x-auto rounded-lg border border-border/60 bg-muted/40 p-3 font-mono text-xs text-foreground">
                    xattr -cr /Applications/LogyxCode.app
                  </pre>
                  <p className="flex items-start gap-2 text-xs">
                    <CheckCircle2
                      className="mt-0.5 size-4 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <span>
                      Future updates are delivered inside the app via signed
                      GitHub Release bundles under{' '}
                      <strong className="text-foreground">
                        Settings → Storage &amp; Location
                      </strong>
                      .
                    </span>
                  </p>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="windows" className="mt-4">
              <Card className="border-border/70 bg-card/60">
                <CardContent className="space-y-3 py-5 text-sm leading-relaxed text-muted-foreground">
                  <p>
                    Run the{' '}
                    <code className="font-mono text-xs text-foreground">
                      -setup.exe
                    </code>{' '}
                    installer (recommended for per-user auto-updates) or the{' '}
                    <code className="font-mono text-xs text-foreground">
                      .msi
                    </code>{' '}
                    package on Windows 10/11 (64-bit). Microsoft Edge WebView2
                    is required and pre-installed on Windows 11.
                  </p>
                  <p>
                    For unsigned open-source beta builds, Windows SmartScreen
                    may display an &ldquo;Unknown publisher&rdquo; prompt. Click{' '}
                    <strong className="text-foreground">More info</strong> →{' '}
                    <strong className="text-foreground">Run anyway</strong>.
                  </p>
                  <p className="flex items-start gap-2 text-xs">
                    <CheckCircle2
                      className="mt-0.5 size-4 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <span>
                      Signed updates can be checked and applied anytime from{' '}
                      <strong className="text-foreground">
                        Settings → Storage &amp; Location
                      </strong>
                      .
                    </span>
                  </p>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="linux" className="mt-4">
              <Card className="border-border/70 bg-card/60">
                <CardContent className="space-y-3 py-5 text-sm leading-relaxed text-muted-foreground">
                  <p>
                    For AppImage (portable across most x86_64 distributions):
                  </p>
                  <pre className="overflow-x-auto rounded-lg border border-border/60 bg-muted/40 p-3 font-mono text-xs text-foreground">
                    chmod +x LogyxCode_*_amd64.AppImage && ./LogyxCode_*_amd64.AppImage
                  </pre>
                  <p>For Debian or Ubuntu (.deb):</p>
                  <pre className="overflow-x-auto rounded-lg border border-border/60 bg-muted/40 p-3 font-mono text-xs text-foreground">
                    sudo apt install ./LogyxCode_*_amd64.deb
                  </pre>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="source" className="mt-4">
              <Card className="border-border/70 bg-card/60">
                <CardContent className="space-y-3 py-5 text-sm leading-relaxed text-muted-foreground">
                  <p>
                    Requires Node.js 24+,{' '}
                    <code className="font-mono text-xs text-foreground">
                      pnpm@12.11.2
                    </code>
                    , and Rust stable (plus WebKit2GTK on Linux or MSVC Build
                    Tools on Windows).
                  </p>
                  <pre className="overflow-x-auto rounded-lg border border-border/60 bg-muted/40 p-3 font-mono text-xs text-foreground">{`git clone https://github.com/OmarTemsah99/LogyxCode.git
cd LogyxCode
pnpm install
pnpm turbo run build --filter=web^...
pnpm --filter @logyx/desktop tauri:build`}</pre>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </section>

        {/* Bottom Cross-Links */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border/70 bg-muted/25 px-6 py-5">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-foreground">
              Need setup details or prefer the browser?
            </p>
            <p className="text-xs text-muted-foreground">
              Explore storage layouts, Obsidian mirroring, local MCP, and sync
              modes in the Desktop docs.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild variant="outline" size="sm">
              <Link href="/docs/desktop">
                <span>Desktop Guide</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <a
                href={GITHUB_ALL_RELEASES_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>GitHub Releases</span>
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href="/workspace">Use Web App</Link>
            </Button>
          </div>
        </section>
      </div>
    </main>
  );
}
