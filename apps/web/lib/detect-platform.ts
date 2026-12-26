export type DesktopPlatformId =
  | 'macos-arm64'
  | 'macos-x64'
  | 'windows-x64'
  | 'linux-x64';

export type DetectionConfidence = 'high' | 'medium' | 'fallback';

export interface DesktopPlatformMeta {
  readonly id: DesktopPlatformId;
  readonly name: string;
  readonly shortName: string;
  readonly archLabel: string;
  readonly primaryFormat: string;
  readonly secondaryFormat?: string;
  readonly requirements: string;
  readonly installHint: string;
}

export interface DetectedPlatformResult {
  readonly platformId: DesktopPlatformId;
  readonly confidence: DetectionConfidence;
  readonly isMobile: boolean;
}

export interface GitHubReleaseAsset {
  readonly name: string;
  readonly browser_download_url: string;
  readonly size: number;
}

export interface GitHubReleasePayload {
  readonly tag_name: string;
  readonly html_url: string;
  readonly published_at?: string;
  readonly assets: readonly GitHubReleaseAsset[];
}

export interface ResolvedDownloadLink {
  readonly label: string;
  readonly format: string;
  readonly url: string;
  readonly fileName?: string;
  readonly sizeLabel?: string;
  readonly isDirectAsset: boolean;
}

export interface ResolvedPlatformDownload {
  readonly platformId: DesktopPlatformId;
  readonly primary: ResolvedDownloadLink;
  readonly secondary: ResolvedDownloadLink | null;
}

export const GITHUB_REPO = 'OmarTemsah99/LogyxCode';
export const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases/latest`;
export const GITHUB_ALL_RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
export const GITHUB_RELEASES_API_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;

export const DESKTOP_PLATFORMS: readonly DesktopPlatformMeta[] = [
  {
    id: 'macos-arm64',
    name: 'macOS (Apple Silicon)',
    shortName: 'macOS · M1–M4',
    archLabel: 'arm64 / aarch64',
    primaryFormat: '.dmg',
    requirements: 'macOS 12 Monterey or newer · M1, M2, M3, or M4 Mac',
    installHint:
      'Drag LogyxCode into Applications. Includes signed in-app auto-updates.',
  },
  {
    id: 'macos-x64',
    name: 'macOS (Intel)',
    shortName: 'macOS · Intel',
    archLabel: 'x86_64',
    primaryFormat: '.dmg',
    requirements: 'macOS 12 Monterey or newer · Intel-based Mac',
    installHint:
      'Drag LogyxCode into Applications. Includes signed in-app auto-updates.',
  },
  {
    id: 'windows-x64',
    name: 'Windows (64-bit)',
    shortName: 'Windows · x64',
    archLabel: 'x86_64',
    primaryFormat: '.exe',
    secondaryFormat: '.msi',
    requirements: 'Windows 10 or Windows 11 (64-bit) · Microsoft WebView2',
    installHint:
      'Run the NSIS setup executable or MSI package. Includes signed in-app auto-updates.',
  },
  {
    id: 'linux-x64',
    name: 'Linux (64-bit)',
    shortName: 'Linux · x64',
    archLabel: 'x86_64',
    primaryFormat: '.AppImage',
    secondaryFormat: '.deb',
    requirements: 'Ubuntu 22.04+, Debian 12+, Fedora, or compatible x64 distro',
    installHint:
      'Make the AppImage executable or install the .deb package with apt.',
  },
] as const;

export interface PlatformDetectionInput {
  readonly userAgent?: string;
  readonly platform?: string;
  readonly userAgentDataPlatform?: string;
  readonly userAgentDataArchitecture?: string;
  readonly webglRenderer?: string;
}

interface NavigatorUADataLike {
  readonly platform?: string;
  readonly mobile?: boolean;
  readonly getHighEntropyValues?: (
    hints: readonly string[],
  ) => Promise<{
    readonly platform?: string;
    readonly architecture?: string;
    readonly bitness?: string;
  }>;
}

function isMobileUserAgent(ua: string): boolean {
  return /android|iphone|ipad|ipod|mobile/i.test(ua);
}

function detectMacArchFromRenderer(renderer: string): DesktopPlatformId | null {
  if (/apple/i.test(renderer) && !/intel|amd|radeon|nvidia/i.test(renderer)) {
    return 'macos-arm64';
  }
  if (/intel|amd|radeon|nvidia/i.test(renderer)) {
    return 'macos-x64';
  }
  return null;
}

function readWebGlRenderer(): string | undefined {
  if (typeof document === 'undefined') {
    return undefined;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
    if (!gl || !('getExtension' in gl) || !('getParameter' in gl)) {
      return undefined;
    }
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (!debugInfo) {
      return undefined;
    }
    const renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
    return typeof renderer === 'string' ? renderer : undefined;
  } catch {
    return undefined;
  }
}

export function detectPlatformSync(
  input?: PlatformDetectionInput,
): DetectedPlatformResult {
  const ua =
    input?.userAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const plat =
    input?.platform ??
    (typeof navigator !== 'undefined' ? navigator.platform : '');
  const uadPlatform = (input?.userAgentDataPlatform ?? '').toLowerCase();
  const uadArch = (input?.userAgentDataArchitecture ?? '').toLowerCase();
  const combinedPlat = `${uadPlatform} ${plat} ${ua}`.toLowerCase();
  const isMobile = isMobileUserAgent(ua);

  if (uadPlatform.includes('mac') || /macintosh|mac os x|macintel/.test(combinedPlat)) {
    if (uadArch.includes('arm')) {
      return { platformId: 'macos-arm64', confidence: 'high', isMobile };
    }
    if (uadArch.includes('x86')) {
      return { platformId: 'macos-x64', confidence: 'high', isMobile };
    }
    if (/arm64|aarch64/i.test(ua)) {
      return { platformId: 'macos-arm64', confidence: 'high', isMobile };
    }
    const rendererResult = input?.webglRenderer
      ? detectMacArchFromRenderer(input.webglRenderer)
      : null;
    if (rendererResult) {
      return { platformId: rendererResult, confidence: 'medium', isMobile };
    }
    return { platformId: 'macos-arm64', confidence: 'fallback', isMobile };
  }

  if (uadPlatform.includes('win') || /\bwin(dows|32|64|nt)\b/.test(combinedPlat)) {
    return {
      platformId: 'windows-x64',
      confidence: uadPlatform.includes('win') ? 'high' : 'medium',
      isMobile,
    };
  }

  if (
    !isMobile &&
    (uadPlatform.includes('linux') ||
      uadPlatform.includes('chrome os') ||
      /\blinux\b|\bx11\b/.test(combinedPlat))
  ) {
    return {
      platformId: 'linux-x64',
      confidence: uadPlatform.includes('linux') ? 'high' : 'medium',
      isMobile,
    };
  }

  return { platformId: 'macos-arm64', confidence: 'fallback', isMobile };
}

export async function detectPlatformAsync(
  input?: PlatformDetectionInput,
): Promise<DetectedPlatformResult> {
  if (input) {
    return detectPlatformSync(input);
  }
  if (typeof navigator === 'undefined') {
    return { platformId: 'macos-arm64', confidence: 'fallback', isMobile: false };
  }

  const navWithUAData = navigator as Navigator & {
    readonly userAgentData?: NavigatorUADataLike;
  };
  let uadPlatform = navWithUAData.userAgentData?.platform;
  let uadArch: string | undefined;

  if (navWithUAData.userAgentData?.getHighEntropyValues) {
    try {
      const entropy = await navWithUAData.userAgentData.getHighEntropyValues([
        'platform',
        'architecture',
        'bitness',
      ]);
      uadPlatform = entropy.platform ?? uadPlatform;
      uadArch = entropy.architecture;
    } catch {
      // Ignore permission or browser denial and fall back to UA heuristics
    }
  }

  const initial = detectPlatformSync({
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    userAgentDataPlatform: uadPlatform,
    userAgentDataArchitecture: uadArch,
  });

  if (
    (initial.platformId === 'macos-arm64' || initial.platformId === 'macos-x64') &&
    initial.confidence === 'fallback'
  ) {
    const webglRenderer = readWebGlRenderer();
    if (webglRenderer) {
      return detectPlatformSync({
        userAgent: navigator.userAgent,
        platform: navigator.platform,
        userAgentDataPlatform: uadPlatform,
        userAgentDataArchitecture: uadArch,
        webglRenderer,
      });
    }
  }

  return initial;
}

export function formatBytes(bytes: number): string | undefined {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return undefined;
  }
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) {
    return `${mb.toFixed(1)} MB`;
  }
  const kb = bytes / 1024;
  return `${Math.max(1, Math.round(kb))} KB`;
}

function buildFallbackLink(
  format: string,
  label: string,
  releaseUrl: string,
): ResolvedDownloadLink {
  return {
    label,
    format,
    url: releaseUrl,
    isDirectAsset: false,
  };
}

function buildAssetLink(
  asset: GitHubReleaseAsset,
  format: string,
  label: string,
): ResolvedDownloadLink {
  return {
    label,
    format,
    url: asset.browser_download_url,
    fileName: asset.name,
    sizeLabel: formatBytes(asset.size),
    isDirectAsset: true,
  };
}

function findAsset(
  assets: readonly GitHubReleaseAsset[],
  predicate: (nameLower: string) => boolean,
): GitHubReleaseAsset | undefined {
  return assets.find((asset) => {
    const lower = asset.name.toLowerCase();
    if (lower.endsWith('.sig')) {
      return false;
    }
    return predicate(lower);
  });
}

export function resolveReleaseDownloads(
  release: GitHubReleasePayload | null,
): Record<DesktopPlatformId, ResolvedPlatformDownload> {
  const assets = release?.assets ?? [];
  const releaseUrl = release?.html_url || GITHUB_RELEASES_URL;

  const macArmAsset = findAsset(
    assets,
    (n) => n.endsWith('.dmg') && (n.includes('aarch64') || n.includes('arm64')),
  );
  const macIntelAsset = findAsset(
    assets,
    (n) => n.endsWith('.dmg') && (n.includes('x64') || n.includes('x86_64')),
  );
  const winSetupAsset =
    findAsset(assets, (n) => n.endsWith('-setup.exe')) ??
    findAsset(assets, (n) => n.endsWith('.exe'));
  const winMsiAsset = findAsset(assets, (n) => n.endsWith('.msi'));
  const linuxAppImageAsset = findAsset(assets, (n) => n.endsWith('.appimage'));
  const linuxDebAsset = findAsset(assets, (n) => n.endsWith('.deb'));

  return {
    'macos-arm64': {
      platformId: 'macos-arm64',
      primary: macArmAsset
        ? buildAssetLink(macArmAsset, '.dmg', 'Download for Apple Silicon (.dmg)')
        : buildFallbackLink('.dmg', 'Get on GitHub Releases (.dmg)', releaseUrl),
      secondary: null,
    },
    'macos-x64': {
      platformId: 'macos-x64',
      primary: macIntelAsset
        ? buildAssetLink(macIntelAsset, '.dmg', 'Download for Intel Mac (.dmg)')
        : buildFallbackLink('.dmg', 'Get on GitHub Releases (.dmg)', releaseUrl),
      secondary: null,
    },
    'windows-x64': {
      platformId: 'windows-x64',
      primary: winSetupAsset
        ? buildAssetLink(winSetupAsset, '.exe', 'Download for Windows (.exe)')
        : buildFallbackLink('.exe', 'Get on GitHub Releases (.exe)', releaseUrl),
      secondary: winMsiAsset
        ? buildAssetLink(winMsiAsset, '.msi', 'MSI Installer (.msi)')
        : null,
    },
    'linux-x64': {
      platformId: 'linux-x64',
      primary: linuxAppImageAsset
        ? buildAssetLink(
            linuxAppImageAsset,
            '.AppImage',
            'Download AppImage (.AppImage)',
          )
        : buildFallbackLink(
            '.AppImage',
            'Get on GitHub Releases (.AppImage)',
            releaseUrl,
          ),
      secondary: linuxDebAsset
        ? buildAssetLink(linuxDebAsset, '.deb', 'Debian / Ubuntu (.deb)')
        : null,
    },
  };
}

export function getPlatformMeta(
  platformId: DesktopPlatformId,
): DesktopPlatformMeta {
  const found = DESKTOP_PLATFORMS.find((p) => p.id === platformId);
  return found ?? DESKTOP_PLATFORMS[0]!;
}
