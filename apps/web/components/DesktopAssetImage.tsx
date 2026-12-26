'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { useDesktopAssetUrl } from '@/lib/desktop-asset-url';
import { cn } from '@/lib/utils';

export interface DesktopAssetImageProps {
  readonly src: string;
  readonly mimeType?: string;
  readonly alt: string;
  readonly className?: string;
  readonly fallback?: React.ReactNode;
}

export function DesktopAssetImage({
  src,
  mimeType,
  alt,
  className,
  fallback = null,
}: DesktopAssetImageProps): React.ReactElement | null {
  const { src: resolvedSrc, loading } = useDesktopAssetUrl(src, mimeType);
  const [imgError, setImgError] = React.useState(false);

  React.useEffect(() => {
    setImgError(false);
  }, [resolvedSrc]);

  if (loading) {
    return (
      <div
        className={cn(
          'flex items-center justify-center bg-muted/40 text-muted-foreground',
          className,
        )}
        aria-busy="true"
      >
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
      </div>
    );
  }

  if (imgError || !resolvedSrc) {
    return <>{fallback}</>;
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={resolvedSrc}
      alt={alt}
      onError={() => setImgError(true)}
      className={className}
    />
  );
}
