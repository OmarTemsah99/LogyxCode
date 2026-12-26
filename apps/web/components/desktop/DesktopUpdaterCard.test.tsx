/**
 * @jest-environment jsdom
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import {
  checkDesktopAppUpdate,
  getDesktopAppVersion,
  installDesktopAppUpdate,
  isTauriRuntime,
} from '../../lib/desktop-runtime';
import { DesktopUpdaterCard } from './DesktopUpdaterCard';
import { DesktopUpdateNotifier } from './DesktopUpdateNotifier';
import { useDesktopUpdateStore } from '../../store/useDesktopUpdateStore';

jest.mock('../../lib/desktop-runtime', () => ({
  isTauriRuntime: jest.fn(() => false),
  getDesktopAppVersion: jest.fn(),
  checkDesktopAppUpdate: jest.fn(),
  installDesktopAppUpdate: jest.fn(),
}));

jest.mock('sonner', () => ({
  toast: {
    info: jest.fn(),
    loading: jest.fn(() => 'toast-1'),
    success: jest.fn(),
    error: jest.fn(),
  },
}));

const mockedIsTauri = isTauriRuntime as jest.MockedFunction<typeof isTauriRuntime>;
const mockedGetVersion = getDesktopAppVersion as jest.MockedFunction<
  typeof getDesktopAppVersion
>;
const mockedCheck = checkDesktopAppUpdate as jest.MockedFunction<
  typeof checkDesktopAppUpdate
>;
const mockedInstall = installDesktopAppUpdate as jest.MockedFunction<
  typeof installDesktopAppUpdate
>;

describe('DesktopUpdaterCard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useDesktopUpdateStore.getState().reset();
    mockedIsTauri.mockReturnValue(true);
    mockedGetVersion.mockResolvedValue('0.1.0');
  });

  it('displays current version and up-to-date state after check', async () => {
    mockedCheck.mockResolvedValue({
      currentVersion: '0.1.0',
      updateAvailable: false,
      version: null,
      date: null,
      body: null,
    });

    render(<DesktopUpdaterCard />);
    expect(await screen.findByText('v0.1.0')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Check for Updates' }));
    expect(
      await screen.findByText("You're on the latest version."),
    ).toBeTruthy();
  });

  it('shows available release notes and download progress bar during install', async () => {
    mockedCheck.mockResolvedValue({
      currentVersion: '0.1.0',
      updateAvailable: true,
      version: '0.2.0',
      date: '2026-12-27T00:00:00Z',
      body: 'Improved sync speed',
    });
    mockedInstall.mockImplementation(async (onProgress) => {
      onProgress?.({
        stage: 'downloading',
        downloadedBytes: 512,
        totalBytes: 1024,
        percent: 50,
      });
      await new Promise((resolve) => setTimeout(resolve, 25));
      return true;
    });

    render(<DesktopUpdaterCard />);
    fireEvent.click(screen.getByRole('button', { name: 'Check for Updates' }));

    expect(
      await screen.findByText('LogyxCode v0.2.0 is available'),
    ).toBeTruthy();
    expect(screen.getByText('Improved sync speed')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Update & Restart/i }));
    const bar = await screen.findByRole('progressbar', {
      name: 'Update download progress',
    });
    expect(bar.getAttribute('aria-valuenow')).toBe('50');
    await waitFor(() => {
      expect(mockedInstall).toHaveBeenCalledTimes(1);
    });
  });

  it('renders an alert when checking for updates fails', async () => {
    mockedCheck.mockRejectedValue(new Error('Network offline'));

    render(<DesktopUpdaterCard />);
    fireEvent.click(screen.getByRole('button', { name: 'Check for Updates' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Network offline',
    );
  });
});

describe('DesktopUpdateNotifier', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    useDesktopUpdateStore.getState().reset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('is a silent no-op outside Tauri runtime', async () => {
    mockedIsTauri.mockReturnValue(false);
    render(<DesktopUpdateNotifier />);
    await act(async () => {
      jest.advanceTimersByTime(6000);
    });
    expect(mockedCheck).not.toHaveBeenCalled();
  });

  it('shows a single info toast with Update & Restart action when an update is available', async () => {
    mockedIsTauri.mockReturnValue(true);
    mockedCheck.mockResolvedValue({
      currentVersion: '0.1.0',
      updateAvailable: true,
      version: '0.2.0',
      date: null,
      body: null,
    });

    render(<DesktopUpdateNotifier />);
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    await waitFor(() => {
      expect(toast.info).toHaveBeenCalledWith(
        'LogyxCode v0.2.0 is available',
        expect.objectContaining({
          action: expect.objectContaining({ label: 'Update & Restart' }),
          cancel: expect.objectContaining({ label: 'View' }),
        }),
      );
    });
    expect(useDesktopUpdateStore.getState().status).toBe('available');
  });

  it('re-checks periodically every 4 hours while running on Desktop', async () => {
    mockedIsTauri.mockReturnValue(true);
    mockedCheck
      .mockResolvedValueOnce({
        currentVersion: '0.1.0',
        updateAvailable: false,
        version: null,
        date: null,
        body: null,
      })
      .mockResolvedValueOnce({
        currentVersion: '0.1.0',
        updateAvailable: true,
        version: '0.2.1',
        date: null,
        body: null,
      });

    render(<DesktopUpdateNotifier />);
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    await waitFor(() => {
      expect(mockedCheck).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      jest.advanceTimersByTime(4 * 60 * 60 * 1000);
    });
    await waitFor(() => {
      expect(mockedCheck).toHaveBeenCalledTimes(2);
      expect(useDesktopUpdateStore.getState().updateInfo?.version).toBe('0.2.1');
    });
  });
});
