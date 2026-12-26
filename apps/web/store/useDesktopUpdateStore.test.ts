/**
 * @jest-environment jsdom
 */
import {
  checkDesktopAppUpdate,
  getDesktopAppVersion,
  installDesktopAppUpdate,
  isTauriRuntime,
} from '../lib/desktop-runtime';
import { useDesktopUpdateStore } from './useDesktopUpdateStore';

jest.mock('../lib/desktop-runtime', () => ({
  isTauriRuntime: jest.fn(() => true),
  getDesktopAppVersion: jest.fn(),
  checkDesktopAppUpdate: jest.fn(),
  installDesktopAppUpdate: jest.fn(),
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

describe('useDesktopUpdateStore', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedIsTauri.mockReturnValue(true);
    useDesktopUpdateStore.getState().reset();
  });

  it('loads current version and detects an available update', async () => {
    mockedGetVersion.mockResolvedValue('0.1.2');
    mockedCheck.mockResolvedValue({
      currentVersion: '0.1.2',
      updateAvailable: true,
      version: '0.2.0',
      date: null,
      body: 'Faster sync',
    });

    await useDesktopUpdateStore.getState().loadVersion();
    expect(useDesktopUpdateStore.getState().currentVersion).toBe('0.1.2');

    await useDesktopUpdateStore.getState().checkForUpdates({ silent: true });
    const state = useDesktopUpdateStore.getState();
    expect(state.status).toBe('available');
    expect(state.updateInfo?.version).toBe('0.2.0');
    expect(state.lastCheckedAt).not.toBeNull();
  });

  it('stays idle when a silent check fails offline', async () => {
    mockedCheck.mockRejectedValue(new Error('offline'));
    await useDesktopUpdateStore.getState().checkForUpdates({ silent: true });
    expect(useDesktopUpdateStore.getState().status).toBe('idle');
    expect(useDesktopUpdateStore.getState().errorMessage).toBeNull();
  });

  it('tracks install progress updates and surfaces errors on failure', async () => {
    mockedInstall.mockImplementation(async (onProgress) => {
      onProgress?.({
        stage: 'downloading',
        downloadedBytes: 50,
        totalBytes: 100,
        percent: 50,
      });
      return true;
    });

    const ok = await useDesktopUpdateStore.getState().installUpdate();
    expect(ok).toBe(true);
    expect(useDesktopUpdateStore.getState().progress?.percent).toBe(50);

    mockedInstall.mockRejectedValueOnce(new Error('Signature mismatch'));
    await expect(useDesktopUpdateStore.getState().installUpdate()).rejects.toThrow(
      'Signature mismatch',
    );
    expect(useDesktopUpdateStore.getState().status).toBe('error');
    expect(useDesktopUpdateStore.getState().errorMessage).toBe(
      'Signature mismatch',
    );
  });
});
