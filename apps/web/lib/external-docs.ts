import { acquireSharedDesktopRuntime } from './desktop-runtime';

export const DOCS_BASE_URL = 'https://logyxcode.dev';

export const DOCS_PATHS = {
  home: '/docs',
  download: '/download',
  desktop: '/docs/desktop',
  mcp: '/docs/mcp',
  plugins: '/docs/plugins',
  pluginsReview: '/docs/plugins#verification-policy',
  pluginsSubmit: '/docs/plugins#submit-marketplace',
} as const;

function normalizeDocPath(path: string): string {
  const trimmed = path.trim();
  if (!trimmed) {
    return DOCS_PATHS.home;
  }
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

export function resolveDocUrl(path: string, isDesktop: boolean): string {
  const normalized = normalizeDocPath(path);
  return isDesktop ? `${DOCS_BASE_URL}${normalized}` : normalized;
}

export async function openDocumentationLink(
  path: string,
  isDesktop: boolean,
): Promise<void> {
  const normalized = normalizeDocPath(path);
  if (isDesktop) {
    const rt = await acquireSharedDesktopRuntime();
    await rt.openExternalUrl(`${DOCS_BASE_URL}${normalized}`);
    return;
  }
  if (typeof window !== 'undefined') {
    window.open(normalized, '_blank', 'noopener,noreferrer');
  }
}
