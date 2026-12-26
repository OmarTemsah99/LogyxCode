import { describe, expect, it, jest } from '@jest/globals';
import {
  UPDATER_PROGRESS_EVENT,
  installDesktopAppUpdate,
  invokeUpdaterCheck,
  invokeUpdaterCurrentVersion,
  invokeUpdaterInstallAndRelaunch,
  type TauriEventEnvelope,
  type TauriIpcTransport,
  type UpdaterProgressEvent,
} from '../tauri-ipc.js';

describe('desktop updater IPC bridge', () => {
  it('returns the current version and update availability from Rust commands', async () => {
    const invoke = jest.fn(async (cmd: string) => {
      if (cmd === 'updater_current_version') {
        return '0.1.0';
      }
      if (cmd === 'updater_check') {
        return {
          currentVersion: '0.1.0',
          updateAvailable: true,
          version: '0.2.0',
          date: '2026-12-27T00:00:00Z',
          body: 'Bug fixes',
        };
      }
      return true;
    });

    expect(await invokeUpdaterCurrentVersion(invoke)).toBe('0.1.0');
    expect(await invokeUpdaterCheck(invoke)).toEqual({
      currentVersion: '0.1.0',
      updateAvailable: true,
      version: '0.2.0',
      date: '2026-12-27T00:00:00Z',
      body: 'Bug fixes',
    });
    expect(await invokeUpdaterInstallAndRelaunch(invoke)).toBe(true);
  });

  it('rejects invalid current version or check payloads', async () => {
    await expect(
      invokeUpdaterCurrentVersion(async () => ''),
    ).rejects.toThrow(/invalid version/);
    await expect(
      invokeUpdaterCheck(async () => null),
    ).rejects.toThrow(/invalid payload/);
  });

  it('subscribes to download progress events and always cleans up the listener', async () => {
    const unlisten = jest.fn();
    let capturedHandler:
      | ((event: TauriEventEnvelope<UpdaterProgressEvent>) => void)
      | null = null;
    const received: UpdaterProgressEvent[] = [];

    const transport: TauriIpcTransport = {
      listen: async <TPayload,>(
        event: string,
        handler: (envelope: TauriEventEnvelope<TPayload>) => void,
      ) => {
        expect(event).toBe(UPDATER_PROGRESS_EVENT);
        capturedHandler = handler as (
          e: TauriEventEnvelope<UpdaterProgressEvent>,
        ) => void;
        return unlisten;
      },
      invoke: async (cmd: string) => {
        expect(cmd).toBe('updater_install_and_relaunch');
        capturedHandler?.({
          payload: {
            stage: 'downloading',
            downloadedBytes: 512,
            totalBytes: 1024,
            percent: 50,
          },
        });
        return true;
      },
    };

    const result = await installDesktopAppUpdate(
      (evt) => received.push(evt),
      transport,
    );
    expect(result).toBe(true);
    expect(received).toEqual([
      {
        stage: 'downloading',
        downloadedBytes: 512,
        totalBytes: 1024,
        percent: 50,
      },
    ]);
    expect(unlisten).toHaveBeenCalledTimes(1);
  });

  it('cleans up the progress listener even when installation fails', async () => {
    const unlisten = jest.fn();
    const transport: TauriIpcTransport = {
      listen: async () => unlisten,
      invoke: async () => {
        throw new Error('signature mismatch');
      },
    };

    await expect(
      installDesktopAppUpdate(() => undefined, transport),
    ).rejects.toThrow('signature mismatch');
    expect(unlisten).toHaveBeenCalledTimes(1);
  });
});
