import {
  detectPlatformSync,
  formatBytes,
  GITHUB_RELEASES_URL,
  resolveReleaseDownloads,
  type GitHubReleasePayload,
} from './detect-platform';

describe('detectPlatformSync', () => {
  it('detects macOS Apple Silicon from userAgentData high-entropy values', () => {
    expect(
      detectPlatformSync({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        platform: 'MacIntel',
        userAgentDataPlatform: 'macOS',
        userAgentDataArchitecture: 'arm',
      }),
    ).toEqual({
      platformId: 'macos-arm64',
      confidence: 'high',
      isMobile: false,
    });
  });

  it('detects macOS Intel from userAgentData high-entropy values', () => {
    expect(
      detectPlatformSync({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        platform: 'MacIntel',
        userAgentDataPlatform: 'macOS',
        userAgentDataArchitecture: 'x86',
      }),
    ).toEqual({
      platformId: 'macos-x64',
      confidence: 'high',
      isMobile: false,
    });
  });

  it('distinguishes Apple Silicon vs Intel macOS via WebGL renderer fallback', () => {
    expect(
      detectPlatformSync({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15',
        platform: 'MacIntel',
        webglRenderer: 'Apple M3 Pro',
      }),
    ).toEqual({
      platformId: 'macos-arm64',
      confidence: 'medium',
      isMobile: false,
    });

    expect(
      detectPlatformSync({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15',
        platform: 'MacIntel',
        webglRenderer: 'ANGLE (Intel, Intel(R) Iris(TM) Plus Graphics 655)',
      }),
    ).toEqual({
      platformId: 'macos-x64',
      confidence: 'medium',
      isMobile: false,
    });
  });

  it('falls back to macos-arm64 with fallback confidence when macOS arch is unknown', () => {
    expect(
      detectPlatformSync({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15',
        platform: 'MacIntel',
      }),
    ).toEqual({
      platformId: 'macos-arm64',
      confidence: 'fallback',
      isMobile: false,
    });
  });

  it('detects Windows and Linux desktops cleanly', () => {
    expect(
      detectPlatformSync({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        platform: 'Win32',
        userAgentDataPlatform: 'Windows',
      }),
    ).toEqual({
      platformId: 'windows-x64',
      confidence: 'high',
      isMobile: false,
    });

    expect(
      detectPlatformSync({
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64)',
        platform: 'Linux x86_64',
      }),
    ).toEqual({
      platformId: 'linux-x64',
      confidence: 'medium',
      isMobile: false,
    });
  });

  it('flags mobile devices and does not classify Android as Linux desktop', () => {
    expect(
      detectPlatformSync({
        userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile',
        platform: 'Linux armv8l',
      }),
    ).toEqual({
      platformId: 'macos-arm64',
      confidence: 'fallback',
      isMobile: true,
    });
  });
});

describe('resolveReleaseDownloads', () => {
  it('resolves all four desktop platforms and ignores .sig files', () => {
    const release: GitHubReleasePayload = {
      tag_name: 'v0.1.0',
      html_url: 'https://github.com/OmarTemsah99/LogyxCode/releases/tag/v0.1.0',
      assets: [
        {
          name: 'LogyxCode_0.1.0_aarch64.dmg',
          browser_download_url: 'https://example.com/mac-arm.dmg',
          size: 21 * 1024 * 1024,
        },
        {
          name: 'LogyxCode_0.1.0_x64.dmg',
          browser_download_url: 'https://example.com/mac-x64.dmg',
          size: 22 * 1024 * 1024,
        },
        {
          name: 'LogyxCode_0.1.0_x64-setup.exe',
          browser_download_url: 'https://example.com/win.exe',
          size: 18 * 1024 * 1024,
        },
        {
          name: 'LogyxCode_0.1.0_x64-setup.exe.sig',
          browser_download_url: 'https://example.com/win.exe.sig',
          size: 400,
        },
        {
          name: 'LogyxCode_0.1.0_x64_en-US.msi',
          browser_download_url: 'https://example.com/win.msi',
          size: 20 * 1024 * 1024,
        },
        {
          name: 'LogyxCode_0.1.0_amd64.AppImage',
          browser_download_url: 'https://example.com/linux.AppImage',
          size: 74 * 1024 * 1024,
        },
        {
          name: 'LogyxCode_0.1.0_amd64.AppImage.sig',
          browser_download_url: 'https://example.com/linux.AppImage.sig',
          size: 400,
        },
        {
          name: 'LogyxCode_0.1.0_amd64.deb',
          browser_download_url: 'https://example.com/linux.deb',
          size: 19 * 1024 * 1024,
        },
      ],
    };

    const resolved = resolveReleaseDownloads(release);

    expect(resolved['macos-arm64'].primary).toMatchObject({
      url: 'https://example.com/mac-arm.dmg',
      isDirectAsset: true,
      sizeLabel: '21.0 MB',
    });
    expect(resolved['macos-x64'].primary).toMatchObject({
      url: 'https://example.com/mac-x64.dmg',
      isDirectAsset: true,
    });
    expect(resolved['windows-x64'].primary).toMatchObject({
      url: 'https://example.com/win.exe',
      format: '.exe',
      isDirectAsset: true,
    });
    expect(resolved['windows-x64'].secondary).toMatchObject({
      url: 'https://example.com/win.msi',
      format: '.msi',
      isDirectAsset: true,
    });
    expect(resolved['linux-x64'].primary).toMatchObject({
      url: 'https://example.com/linux.AppImage',
      format: '.AppImage',
      isDirectAsset: true,
    });
    expect(resolved['linux-x64'].secondary).toMatchObject({
      url: 'https://example.com/linux.deb',
      format: '.deb',
      isDirectAsset: true,
    });
  });

  it('falls back cleanly to the latest GitHub Releases URL when no release is available', () => {
    const resolved = resolveReleaseDownloads(null);
    expect(resolved['macos-arm64'].primary).toMatchObject({
      url: GITHUB_RELEASES_URL,
      isDirectAsset: false,
    });
    expect(resolved['windows-x64'].secondary).toBeNull();
    expect(resolved['linux-x64'].secondary).toBeNull();
  });
});

describe('formatBytes', () => {
  it('formats MB and KB sizes and ignores invalid values', () => {
    expect(formatBytes(15 * 1024 * 1024)).toBe('15.0 MB');
    expect(formatBytes(512 * 1024)).toBe('512 KB');
    expect(formatBytes(0)).toBeUndefined();
    expect(formatBytes(-10)).toBeUndefined();
  });
});
