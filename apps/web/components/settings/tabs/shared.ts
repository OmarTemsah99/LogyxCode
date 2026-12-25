import type { DesktopSyncState } from '@/lib/desktop-runtime';

export const LOCAL_SERVER_ORIGIN = 'http://localhost:8000';
export const CLOUD_SERVER_ORIGIN = 'https://api.logyxcode.dev';

export function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function stripGraphqlSuffix(url: string): string {
  return url.trim().replace(/\/+$/, '').replace(/\/graphql$/i, '');
}

export function getSyncDotClass(
  state: DesktopSyncState | null,
  isLinked: boolean,
): string {
  if (!state) return 'bg-muted-foreground';
  if (state.status === 'error') return 'bg-destructive';
  if (state.status === 'syncing') return 'bg-amber-500 animate-pulse';
  if (state.status === 'offline') return 'bg-muted-foreground';
  if (isLinked) return 'bg-emerald-500';
  return 'bg-emerald-500/80';
}

export function getSyncPillLabel(
  state: DesktopSyncState | null,
  isLinked: boolean,
): string {
  if (!state) return 'Local';
  if (state.status === 'syncing') return 'Syncing…';
  if (state.status === 'error') return 'Sync Error';
  if (state.status === 'offline') return 'Offline';
  if (isLinked) return 'Synced';
  return 'Local';
}

export function getSyncBadgeVariant(
  state: DesktopSyncState | null,
): 'destructive' | 'outline' {
  if (!state) return 'outline';
  if (state.status === 'error') return 'destructive';
  return 'outline';
}
