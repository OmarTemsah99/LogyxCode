/**
 * @jest-environment jsdom
 */
import React from 'react';
import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  detectPlatformAsync,
  GITHUB_RELEASES_URL,
  type GitHubReleasePayload,
} from '../../../lib/detect-platform';
import { DownloadClient } from './DownloadClient';

const mockReplace = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

jest.mock('../../../lib/desktop-runtime', () => ({
  isTauriRuntime: jest.fn(() => false),
}));

jest.mock('../../../lib/detect-platform', () => {
  const actual = jest.requireActual('../../../lib/detect-platform');
  return {
    ...actual,
    detectPlatformAsync: jest.fn(),
  };
});

const mockedDetectPlatformAsync = detectPlatformAsync as jest.MockedFunction<
  typeof detectPlatformAsync
>;

const SAMPLE_RELEASE: GitHubReleasePayload = {
  tag_name: 'v0.1.0',
  html_url: 'https://github.com/OmarTemsah99/LogyxCode/releases/tag/v0.1.0',
  assets: [
    {
      name: 'LogyxCode_0.1.0_aarch64.dmg',
      browser_download_url: 'https://example.com/LogyxCode_0.1.0_aarch64.dmg',
      size: 20 * 1024 * 1024,
    },
    {
      name: 'LogyxCode_0.1.0_x64.dmg',
      browser_download_url: 'https://example.com/LogyxCode_0.1.0_x64.dmg',
      size: 21 * 1024 * 1024,
    },
    {
      name: 'LogyxCode_0.1.0_x64-setup.exe',
      browser_download_url: 'https://example.com/LogyxCode_0.1.0_x64-setup.exe',
      size: 18 * 1024 * 1024,
    },
    {
      name: 'LogyxCode_0.1.0_x64.msi',
      browser_download_url: 'https://example.com/LogyxCode_0.1.0_x64.msi',
      size: 19 * 1024 * 1024,
    },
    {
      name: 'LogyxCode_0.1.0_amd64.AppImage',
      browser_download_url: 'https://example.com/LogyxCode_0.1.0_amd64.AppImage',
      size: 70 * 1024 * 1024,
    },
    {
      name: 'LogyxCode_0.1.0_amd64.deb',
      browser_download_url: 'https://example.com/LogyxCode_0.1.0_amd64.deb',
      size: 17 * 1024 * 1024,
    },
  ],
};

describe('DownloadClient', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedDetectPlatformAsync.mockResolvedValue({
      platformId: 'macos-arm64',
      confidence: 'high',
      isMobile: false,
    });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => SAMPLE_RELEASE,
    }) as unknown as typeof fetch;
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('detects Apple Silicon macOS and binds the direct .dmg download', async () => {
    render(<DownloadClient />);

    const cta = await screen.findByRole('link', {
      name: 'Download for Apple Silicon (.dmg)',
    });
    expect(cta).toHaveAttribute(
      'href',
      'https://example.com/LogyxCode_0.1.0_aarch64.dmg',
    );
    expect(screen.getByText('Detected for your device')).toBeInTheDocument();
  });

  it('switches from Apple Silicon to Intel Mac when requested', async () => {
    render(<DownloadClient />);

    await screen.findByText('Detected for your device');
    await screen.findByRole('link', {
      name: 'Download for Apple Silicon (.dmg)',
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Switch to macOS (Intel)' }),
    );

    const intelCta = await screen.findByRole('link', {
      name: 'Download for Intel Mac (.dmg)',
    });
    expect(intelCta).toHaveAttribute(
      'href',
      'https://example.com/LogyxCode_0.1.0_x64.dmg',
    );
  });

  it('detects Windows and displays both .exe and .msi downloads', async () => {
    mockedDetectPlatformAsync.mockResolvedValue({
      platformId: 'windows-x64',
      confidence: 'high',
      isMobile: false,
    });

    render(<DownloadClient />);

    const exeCta = await screen.findByRole('link', {
      name: 'Download for Windows (.exe)',
    });
    expect(exeCta).toHaveAttribute(
      'href',
      'https://example.com/LogyxCode_0.1.0_x64-setup.exe',
    );
    expect(
      screen.getByRole('link', { name: 'MSI Installer (.msi)' }),
    ).toHaveAttribute('href', 'https://example.com/LogyxCode_0.1.0_x64.msi');
  });

  it('detects Linux and displays both .AppImage and .deb downloads', async () => {
    mockedDetectPlatformAsync.mockResolvedValue({
      platformId: 'linux-x64',
      confidence: 'medium',
      isMobile: false,
    });

    render(<DownloadClient />);

    const appImageCta = await screen.findByRole('link', {
      name: 'Download AppImage (.AppImage)',
    });
    expect(appImageCta).toHaveAttribute(
      'href',
      'https://example.com/LogyxCode_0.1.0_amd64.AppImage',
    );
    expect(
      screen.getByRole('link', { name: 'Debian / Ubuntu (.deb)' }),
    ).toHaveAttribute('href', 'https://example.com/LogyxCode_0.1.0_amd64.deb');
  });

  it('falls back gracefully to GitHub Releases when release fetch fails', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue({ ok: false, status: 404 }) as unknown as typeof fetch;

    render(<DownloadClient />);

    const viewAllLink = await screen.findByRole('link', {
      name: 'View all releases',
    });
    expect(viewAllLink).toBeInTheDocument();
    const cta = screen.getByRole('link', {
      name: 'Get on GitHub Releases (.dmg)',
    });
    expect(cta).toHaveAttribute('href', GITHUB_RELEASES_URL);
  });
});
