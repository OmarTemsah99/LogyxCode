/**
 * @jest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DesktopSyncDialog } from './DesktopSyncDialog';
import {
  acquireSharedDesktopRuntime,
  isTauriRuntime,
  type DesktopRuntime,
  type DesktopSyncState,
} from '../../lib/desktop-runtime';
import { useUIStore } from '../../store/useUIStore';

jest.mock('../../lib/desktop-runtime', () => ({
  acquireSharedDesktopRuntime: jest.fn(),
  isTauriRuntime: jest.fn(),
}));

const mockedAcquireRuntime = acquireSharedDesktopRuntime as jest.MockedFunction<
  typeof acquireSharedDesktopRuntime
>;
const mockedIsTauriRuntime = isTauriRuntime as jest.MockedFunction<
  typeof isTauriRuntime
>;

function makeMockRuntime(
  syncState: DesktopSyncState,
  cloudWorkspaceId: string | null,
): DesktopRuntime {
  return {
    getSyncConfig: jest.fn().mockResolvedValue({
      serverUrl: 'http://localhost:8000/graphql',
      cloudWorkspaceId,
      autoSyncEnabled: Boolean(cloudWorkspaceId),
      accountEmail: null,
      accountName: null,
    }),
    syncController: {
      subscribe: (listener: (state: DesktopSyncState) => void) => {
        listener(syncState);
        return () => undefined;
      },
    },
  } as unknown as DesktopRuntime;
}

describe('DesktopSyncDialog', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useUIStore.setState({
      isSearchOpen: false,
      isShortcutsOpen: false,
      isSettingsOpen: false,
      settingsSection: 'account',
    });
  });

  it('renders nothing outside Tauri desktop runtime', () => {
    mockedIsTauriRuntime.mockReturnValue(false);
    const { container } = render(<DesktopSyncDialog />);
    expect(container.firstChild).toBeNull();
  });

  it('opens Settings to sync by default and shows Synced badge when linked', async () => {
    mockedIsTauriRuntime.mockReturnValue(true);
    mockedAcquireRuntime.mockResolvedValue(
      makeMockRuntime(
        {
          status: 'idle',
          online: true,
          running: true,
          consecutiveFailures: 0,
          nextRetryAt: null,
          lastSyncedAt: new Date(),
          lastError: null,
          lastResult: null,
        },
        'cloud_ws_1',
      ),
    );

    render(<DesktopSyncDialog />);

    const trigger = await screen.findByTestId('desktop-sync-trigger');
    await waitFor(() => {
      expect(screen.getByText('Synced')).toBeTruthy();
    });

    fireEvent.click(trigger);
    expect(useUIStore.getState().isSettingsOpen).toBe(true);
    expect(useUIStore.getState().settingsSection).toBe('sync');
  });

  it('opens storage when unlinked and sync when errored in auto mode', async () => {
    mockedIsTauriRuntime.mockReturnValue(true);
    mockedAcquireRuntime.mockResolvedValue(
      makeMockRuntime(
        {
          status: 'idle',
          online: true,
          running: false,
          consecutiveFailures: 0,
          nextRetryAt: null,
          lastSyncedAt: null,
          lastError: null,
          lastResult: null,
        },
        null,
      ),
    );

    const { rerender } = render(<DesktopSyncDialog openTarget="auto" />);
    const trigger = await screen.findByTestId('desktop-sync-trigger');
    expect(screen.getByText('Local')).toBeTruthy();

    fireEvent.click(trigger);
    expect(useUIStore.getState().settingsSection).toBe('storage');

    useUIStore.getState().closeSettings();
    mockedAcquireRuntime.mockResolvedValue(
      makeMockRuntime(
        {
          status: 'error',
          online: true,
          running: true,
          consecutiveFailures: 2,
          nextRetryAt: null,
          lastSyncedAt: null,
          lastError: 'Network error',
          lastResult: null,
        },
        'cloud_ws_1',
      ),
    );

    rerender(<DesktopSyncDialog key="err" openTarget="auto" />);
    const errTrigger = await screen.findByTestId('desktop-sync-trigger');
    await waitFor(() => {
      expect(screen.getByText('Sync Error')).toBeTruthy();
    });

    fireEvent.click(errTrigger);
    expect(useUIStore.getState().settingsSection).toBe('sync');
  });
});
