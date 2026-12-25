/**
 * @jest-environment jsdom
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DesktopSyncDialog } from './DesktopSyncDialog';
import {
  DEFAULT_SYNC_TOKEN_ACCOUNT,
  acquireSharedDesktopRuntime,
  type DesktopRuntime,
  type DesktopSyncState,
  type VaultFileChangedEvent,
} from '../../lib/desktop-runtime';

jest.mock('../../lib/desktop-runtime', () => ({
  CLOUD_GRAPHQL_ENDPOINT: 'https://api.logyxcode.dev/graphql',
  DEFAULT_SYNC_TOKEN_ACCOUNT: 'cloud-sync-bearer-token',
  LOCAL_GRAPHQL_ENDPOINT: 'http://localhost:8000/graphql',
  acquireSharedDesktopRuntime: jest.fn(),
}));

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

const mockedAcquireRuntime = acquireSharedDesktopRuntime as jest.MockedFunction<
  typeof acquireSharedDesktopRuntime
>;

describe('DesktopSyncDialog', () => {
  it('displays local SQLite telemetry and executes sync, keychain, and vault actions', async () => {
    const syncState: DesktopSyncState = {
      status: 'idle',
      online: true,
      running: true,
      consecutiveFailures: 0,
      nextRetryAt: null,
      lastSyncedAt: null,
      lastError: null,
      lastResult: null,
    };

    let vaultListener:
      | ((envelope: { payload: VaultFileChangedEvent }) => void)
      | null = null;
    const updateSyncEndpoint = jest.fn();
    const keychainSet = jest.fn().mockResolvedValue(undefined);
    const keychainGet = jest.fn().mockResolvedValue(null);
    const syncNow = jest
      .fn()
      .mockResolvedValue({ pushedCount: 2, pulledCount: 1, failedCount: 0 });
    const stop = jest.fn();
    const claimWorkspace = jest
      .fn()
      .mockResolvedValue({ cloudWorkspaceId: 'cloud_ws_1', cursorSeq: 7 });
    const vaultConfigure = jest
      .fn()
      .mockResolvedValue({ vaultDir: '/tmp/notes', watching: true });
    const vaultScan = jest.fn().mockResolvedValue([
      {
        docId: 'd1',
        projectId: 'p1',
        folderId: null,
        title: 'Note',
        markdown: '# Note',
        relativePath: 'Note.md',
        updatedAt: null,
      },
    ]);
    const vaultExport = jest.fn().mockResolvedValue(3);

    const mockRuntime = {
      workspaceId: 'local_ws',
      syncTransport: { endpoint: 'http://localhost:8000/graphql' },
      sqliteInfo: jest.fn().mockResolvedValue({
        dbPath: '/tmp/logyx.sqlite',
        journalMode: 'wal',
        foreignKeys: true,
      }),
      persistence: {
        outbox: {
          countPending: jest.fn().mockResolvedValue(4),
        },
      },
      keychain: {
        get: keychainGet,
        set: keychainSet,
        delete: jest.fn().mockResolvedValue(undefined),
      },
      syncController: {
        subscribe: (listener: (state: DesktopSyncState) => void) => {
          listener(syncState);
          return () => undefined;
        },
        syncNow,
        start: jest.fn(),
        stop,
        claimWorkspace,
      },
      vaultBridge: {
        status: jest.fn().mockResolvedValue({ vaultDir: null, watching: false }),
        configure: vaultConfigure,
        scanNotes: vaultScan,
        exportAllDocuments: vaultExport,
      },
      transport: {
        listen: jest.fn(
          async (
            _event: string,
            handler: (envelope: { payload: VaultFileChangedEvent }) => void,
          ) => {
            vaultListener = handler;
            return () => undefined;
          },
        ),
      },
      updateSyncEndpoint,
    } as unknown as DesktopRuntime;

    mockedAcquireRuntime.mockResolvedValue(mockRuntime);

    render(<DesktopSyncDialog />);

    const trigger = await screen.findByTestId('desktop-sync-trigger');
    fireEvent.click(trigger);

    expect(await screen.findByText('/tmp/logyx.sqlite')).toBeTruthy();
    expect(screen.getByText('4 mutations')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'LogyxCode Cloud' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(updateSyncEndpoint).toHaveBeenCalledWith(
        'https://api.logyxcode.dev/graphql',
      );
    });

    fireEvent.change(
      screen.getByPlaceholderText('Paste Better Auth bearer token'),
      { target: { value: 'tok_secret_123' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save Token' }));
    await waitFor(() => {
      expect(keychainSet).toHaveBeenCalledWith(
        DEFAULT_SYNC_TOKEN_ACCOUNT,
        'tok_secret_123',
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Pause Polling' }));
    expect(stop).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Sync Now' }));
    await waitFor(() => {
      expect(syncNow).toHaveBeenCalled();
    });

    fireEvent.change(screen.getByPlaceholderText('Cloud workspace ID'), {
      target: { value: 'cloud_ws_1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Claim' }));
    await waitFor(() => {
      expect(claimWorkspace).toHaveBeenCalledWith({
        cloudWorkspaceId: 'cloud_ws_1',
      });
    });

    fireEvent.change(
      screen.getByPlaceholderText('/path/to/your/markdown-vault'),
      { target: { value: '/tmp/notes' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Configure' }));
    await waitFor(() => {
      expect(vaultConfigure).toHaveBeenCalledWith('/tmp/notes');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Scan Notes' }));
    await waitFor(() => {
      expect(vaultScan).toHaveBeenCalled();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Export All Notes' }));
    await waitFor(() => {
      expect(vaultExport).toHaveBeenCalledWith('local_ws');
    });

    expect(vaultListener).not.toBeNull();
    act(() => {
      vaultListener!({
        payload: {
          path: '/tmp/notes/spec.md',
          relativePath: 'spec.md',
          kind: 'upsert',
          docId: 'd1',
          projectId: 'p1',
          folderId: null,
          title: 'Spec',
          markdown: '# Spec',
        },
      });
    });
    expect(await screen.findByText('[upsert] spec.md')).toBeTruthy();
  });
});
