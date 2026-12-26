'use client';

import * as React from 'react';
import {
  Copy,
  Download,
  ExternalLink,
  File,
  FileCode2,
  FileText,
  Film,
  Globe,
  Image as ImageIcon,
  ImageOff,
  Loader2,
  Music,
  Paperclip,
  VideoOff,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  formatAttachmentDisplayName,
  formatFileSize,
  getAttachmentKind,
  parseWebLinkContent,
  type AttachmentKind,
} from '@/lib/attachment-types';
import { isExternalHttpUrl } from '@/lib/blob-url';
import { useDesktopAssetUrl } from '@/lib/desktop-asset-url';
import {
  isDesktopDownloadRuntime,
  openAttachmentExternal,
} from '@/lib/download-file';
import { cn } from '@/lib/utils';

export function AttachmentTypeIcon({
  kind,
  className,
}: {
  readonly kind: AttachmentKind;
  readonly className?: string;
}): React.ReactElement {
  switch (kind) {
    case 'image':
      return <ImageIcon className={className} aria-hidden="true" />;
    case 'video':
      return <Film className={className} aria-hidden="true" />;
    case 'audio':
      return <Music className={className} aria-hidden="true" />;
    case 'pdf':
      return <FileText className={className} aria-hidden="true" />;
    case 'html':
      return <FileCode2 className={className} aria-hidden="true" />;
    case 'link':
      return <Globe className={className} aria-hidden="true" />;
    case 'text':
      return <FileText className={className} aria-hidden="true" />;
    default:
      return <Paperclip className={className} aria-hidden="true" />;
  }
}

export interface AttachmentPreviewContentProps {
  readonly url: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly size?: number;
  readonly onDownload?: () => void;
  readonly onOpenExternal?: () => void;
  readonly variant?: 'pane' | 'dialog';
}

function UnavailableCard({
  isImage,
  isVideo,
  mediaError,
  onDownload,
}: {
  readonly isImage: boolean;
  readonly isVideo: boolean;
  readonly mediaError: boolean;
  readonly onDownload?: () => void;
}): React.ReactElement {
  return (
    <div className="flex w-full max-w-sm flex-col items-center justify-center gap-6 rounded-2xl border border-border bg-background p-12 text-center shadow-lg">
      <div className="rounded-full bg-primary/5 p-6">
        {mediaError && isImage ? (
          <ImageOff size={64} className="text-primary opacity-80" aria-hidden="true" />
        ) : mediaError && isVideo ? (
          <VideoOff size={64} className="text-primary opacity-80" aria-hidden="true" />
        ) : (
          <File size={64} className="text-primary opacity-80" aria-hidden="true" />
        )}
      </div>
      <div className="space-y-2">
        <h3 className="text-lg font-semibold text-foreground">
          File Preview Unavailable
        </h3>
        <p className="px-4 text-sm text-muted-foreground">
          {mediaError
            ? 'This preview failed to load or its link expired. Download it to view.'
            : 'This file type cannot be previewed. Download it to view.'}
        </p>
      </div>
      {onDownload && (
        <Button type="button" onClick={onDownload} className="w-full">
          Download File
        </Button>
      )}
    </div>
  );
}

function PdfPreview({
  url,
  externalUrl,
  filename,
  onDownload,
}: {
  readonly url: string;
  readonly externalUrl: string;
  readonly filename: string;
  readonly onDownload?: () => void;
}): React.ReactElement {
  const [frameSrc, setFrameSrc] = React.useState<string>(url);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setLoading(true);
    setFrameSrc(url);

    if (url.startsWith('blob:')) {
      setFrameSrc(url);
      setLoading(false);
      return undefined;
    }

    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        if (!active) return;
        const pdfBlob =
          blob.type === 'application/pdf'
            ? blob
            : new Blob([blob], { type: 'application/pdf' });
        objectUrl = URL.createObjectURL(pdfBlob);
        setFrameSrc(objectUrl);
      })
      .catch(() => {
        // Fallback cleanly to the direct URL (e.g. external CORS origin)
        if (active) setFrameSrc(url);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url]);

  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <FileText className="size-3.5 text-primary" aria-hidden="true" />
          <span className="truncate font-medium text-foreground">{filename}</span>
          {loading && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
        </div>
        <div className="flex items-center gap-1.5">
          <Button asChild type="button" variant="outline" size="sm" className="h-7 gap-1.5 text-xs">
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (isDesktopDownloadRuntime() && isExternalHttpUrl(externalUrl)) {
                  e.preventDefault();
                  void openAttachmentExternal(externalUrl);
                }
              }}
            >
              <ExternalLink className="size-3.5" aria-hidden="true" />
              Open in new tab
            </a>
          </Button>
          {onDownload && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 gap-1.5 text-xs"
              onClick={onDownload}
            >
              <Download className="size-3.5" aria-hidden="true" />
              Download
            </Button>
          )}
        </div>
      </div>
      <iframe
        src={frameSrc}
        title={filename}
        className="h-[72vh] w-full rounded-md border border-border bg-card shadow-sm"
      />
    </div>
  );
}

function HtmlPreview({
  url,
  externalUrl,
  filename,
  onDownload,
}: {
  readonly url: string;
  readonly externalUrl: string;
  readonly filename: string;
  readonly onDownload?: () => void;
}): React.ReactElement {
  const [htmlText, setHtmlText] = React.useState<string | null>(null);
  const [error, setError] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    setError(false);
    setHtmlText(null);
    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((text) => {
        if (active) setHtmlText(text);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [url]);

  if (error) {
    return (
      <UnavailableCard
        isImage={false}
        isVideo={false}
        mediaError
        onDownload={onDownload}
      />
    );
  }

  if (htmlText === null) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Loading sandboxed HTML preview…
      </div>
    );
  }

  const handleCopySource = async () => {
    try {
      await navigator.clipboard.writeText(htmlText);
      toast.success('HTML source copied');
    } catch {
      toast.error('Failed to copy source');
    }
  };

  return (
    <Tabs defaultValue="preview" className="flex w-full flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <TabsList className="h-7">
            <TabsTrigger value="preview" className="h-5 px-2.5 text-xs">
              Preview
            </TabsTrigger>
            <TabsTrigger value="source" className="h-5 px-2.5 text-xs">
              Source
            </TabsTrigger>
          </TabsList>
          <Badge variant="secondary" className="text-[11px] font-normal">
            Sandboxed preview · Scripts disabled
          </Badge>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 text-xs"
            onClick={() => void handleCopySource()}
          >
            <Copy className="size-3.5" aria-hidden="true" />
            Copy
          </Button>
          <Button asChild type="button" variant="outline" size="sm" className="h-7 gap-1.5 text-xs">
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (isDesktopDownloadRuntime() && isExternalHttpUrl(externalUrl)) {
                  e.preventDefault();
                  void openAttachmentExternal(externalUrl);
                }
              }}
            >
              <ExternalLink className="size-3.5" aria-hidden="true" />
              Open
            </a>
          </Button>
        </div>
      </div>

      <TabsContent value="preview" className="mt-0 w-full">
        <iframe
          sandbox=""
          srcDoc={htmlText}
          title={filename}
          className="h-[70vh] w-full rounded-md border border-border bg-porcelain shadow-sm"
        />
      </TabsContent>
      <TabsContent value="source" className="mt-0 w-full">
        <pre className="max-h-[70vh] w-full overflow-auto rounded-md border border-border bg-card p-4 font-mono text-xs leading-relaxed text-foreground wrap-anywhere whitespace-pre-wrap">
          {htmlText}
        </pre>
      </TabsContent>
    </Tabs>
  );
}

function TextPreview({
  url,
  filename,
  mimeType,
  onDownload,
}: {
  readonly url: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly onDownload?: () => void;
}): React.ReactElement {
  const [content, setContent] = React.useState<string | null>(null);
  const [error, setError] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    setError(false);
    setContent(null);
    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((text) => {
        if (!active) return;
        const isJson =
          mimeType.toLowerCase().includes('application/json') ||
          filename.toLowerCase().endsWith('.json');
        if (isJson) {
          try {
            setContent(JSON.stringify(JSON.parse(text), null, 2));
            return;
          } catch {
            // Keep raw text when JSON is malformed
          }
        }
        setContent(text);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [url, filename, mimeType]);

  if (error) {
    return (
      <UnavailableCard
        isImage={false}
        isVideo={false}
        mediaError
        onDownload={onDownload}
      />
    );
  }

  if (content === null) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Loading text preview…
      </div>
    );
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      toast.success('Content copied');
    } catch {
      toast.error('Failed to copy content');
    }
  };

  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
        <span className="truncate font-mono text-xs text-muted-foreground">
          {filename}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 gap-1.5 text-xs"
          onClick={() => void handleCopy()}
        >
          <Copy className="size-3.5" aria-hidden="true" />
          Copy
        </Button>
      </div>
      <pre className="max-h-[70vh] w-full overflow-auto rounded-md border border-border bg-card p-4 font-mono text-xs leading-relaxed text-foreground wrap-anywhere whitespace-pre-wrap">
        {content}
      </pre>
    </div>
  );
}

function WebLinkPreview({
  url,
  filename,
  onDownload,
}: {
  readonly url: string;
  readonly filename: string;
  readonly onDownload?: () => void;
}): React.ReactElement {
  const [targetUrl, setTargetUrl] = React.useState<string | null>(null);
  const [loaded, setLoaded] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    setLoaded(false);
    setTargetUrl(null);
    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((text) => {
        if (active) setTargetUrl(parseWebLinkContent(text));
      })
      .catch(() => {
        if (active) setTargetUrl(null);
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [url]);

  if (!loaded) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Loading link…
      </div>
    );
  }

  if (!targetUrl) {
    return (
      <UnavailableCard
        isImage={false}
        isVideo={false}
        mediaError
        onDownload={onDownload}
      />
    );
  }

  const displayName = formatAttachmentDisplayName(filename, 'link');
  const domain = (() => {
    try {
      return new URL(targetUrl).hostname.replace(/^www\./, '');
    } catch {
      return targetUrl;
    }
  })();

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      toast.success('Link URL copied');
    } catch {
      toast.error('Failed to copy URL');
    }
  };

  return (
    <div className="flex w-full max-w-md flex-col items-center gap-5 rounded-2xl border border-border bg-card p-8 text-center shadow-lg">
      <div className="rounded-full bg-primary/10 p-4">
        <Globe className="size-8 text-primary" aria-hidden="true" />
      </div>
      <div className="w-full space-y-2">
        <h3 className="truncate text-lg font-semibold text-foreground">
          {displayName}
        </h3>
        <Badge variant="secondary" className="text-xs font-normal">
          {domain}
        </Badge>
        <p className="break-all rounded-md border border-border bg-muted/40 px-3 py-2 font-mono text-xs text-muted-foreground">
          {targetUrl}
        </p>
      </div>
      <div className="flex w-full flex-col gap-2 sm:flex-row">
        <Button asChild type="button" className="flex-1 gap-1.5">
          <a
            href={targetUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              if (isDesktopDownloadRuntime() && isExternalHttpUrl(targetUrl)) {
                e.preventDefault();
                void openAttachmentExternal(targetUrl);
              }
            }}
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            Open Link
          </a>
        </Button>
        <Button
          type="button"
          variant="outline"
          className="gap-1.5"
          onClick={() => void handleCopyUrl()}
        >
          <Copy className="size-4" aria-hidden="true" />
          Copy URL
        </Button>
      </div>
    </div>
  );
}

export function AttachmentPreviewContent({
  url,
  filename,
  mimeType,
  size,
  onDownload,
  onOpenExternal,
  variant = 'pane',
}: AttachmentPreviewContentProps): React.ReactElement {
  const [mediaError, setMediaError] = React.useState(false);
  const { src: resolvedUrl, loading: assetLoading } = useDesktopAssetUrl(
    url,
    mimeType,
  );

  React.useEffect(() => {
    setMediaError(false);
  }, [resolvedUrl, mimeType, filename]);

  const kind = getAttachmentKind(mimeType, filename);

  if (assetLoading && kind !== 'other') {
    return (
      <div
        className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground"
        aria-busy="true"
      >
        <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden="true" />
        <span>Loading preview…</span>
      </div>
    );
  }

  if (kind === 'image' && !mediaError) {
    return (
      <div className="relative max-h-full max-w-full overflow-hidden rounded-lg border border-border bg-background shadow-lg">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolvedUrl}
          alt={filename}
          onError={() => setMediaError(true)}
          className={cn(
            'block h-auto w-auto max-w-full object-contain',
            variant === 'dialog' ? 'max-h-[70vh]' : 'max-h-[80vh]',
          )}
        />
      </div>
    );
  }

  if (kind === 'video' && !mediaError) {
    return (
      <div className="relative max-h-full max-w-full overflow-hidden rounded-lg border border-border bg-obsidian shadow-lg">
        <video
          src={resolvedUrl}
          controls
          playsInline
          onError={() => setMediaError(true)}
          className={cn(
            'max-w-full outline-none',
            variant === 'dialog' ? 'max-h-[70vh]' : 'max-h-[80vh]',
          )}
        />
      </div>
    );
  }

  if (kind === 'audio' && !mediaError) {
    return (
      <div className="flex w-full max-w-md flex-col items-center gap-5 rounded-2xl border border-border bg-card p-8 text-center shadow-lg">
        <div className="rounded-full bg-primary/10 p-5">
          <Music className="size-8 text-primary" aria-hidden="true" />
        </div>
        <div className="w-full space-y-1">
          <h3 className="truncate text-base font-semibold text-foreground">
            {filename}
          </h3>
          {typeof size === 'number' && (
            <p className="text-xs text-muted-foreground tabular-nums">
              {formatFileSize(size)} • {mimeType}
            </p>
          )}
        </div>
        <audio
          src={resolvedUrl}
          controls
          className="w-full"
          onError={() => setMediaError(true)}
        />
        {(onDownload || onOpenExternal) && (
          <div className="flex w-full items-center justify-center gap-2">
            {onOpenExternal && (
              <Button type="button" variant="outline" size="sm" onClick={onOpenExternal}>
                Open in new tab
              </Button>
            )}
            {onDownload && (
              <Button type="button" variant="ghost" size="sm" onClick={onDownload}>
                Download
              </Button>
            )}
          </div>
        )}
      </div>
    );
  }

  if (kind === 'pdf') {
    return (
      <PdfPreview
        url={resolvedUrl}
        externalUrl={url}
        filename={filename}
        onDownload={onDownload}
      />
    );
  }

  if (kind === 'html') {
    return (
      <HtmlPreview
        url={resolvedUrl}
        externalUrl={url}
        filename={filename}
        onDownload={onDownload}
      />
    );
  }

  if (kind === 'link') {
    return (
      <WebLinkPreview url={resolvedUrl} filename={filename} onDownload={onDownload} />
    );
  }

  if (kind === 'text') {
    return (
      <TextPreview
        url={resolvedUrl}
        filename={filename}
        mimeType={mimeType}
        onDownload={onDownload}
      />
    );
  }

  return (
    <UnavailableCard
      isImage={kind === 'image'}
      isVideo={kind === 'video'}
      mediaError={mediaError}
      onDownload={onDownload}
    />
  );
}
