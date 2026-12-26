import { create } from 'zustand';
import type {
  AppUpdateInfo,
  UpdaterProgressEvent,
} from '@logyx/desktop-runtime';

export type DesktopUpdateStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'installing'
  | 'error';

export interface CheckForUpdatesOptions {
  readonly silent?: boolean;
}

interface DesktopUpdateState {
  currentVersion: string | null;
  status: DesktopUpdateStatus;
  updateInfo: AppUpdateInfo | null;
  progress: UpdaterProgressEvent | null;
  errorMessage: string | null;
  lastCheckedAt: number | null;
  notifiedVersion: string | null;
  loadVersion: () => Promise<void>;
  checkForUpdates: (
    options?: CheckForUpdatesOptions,
  ) => Promise<AppUpdateInfo | null>;
  installUpdate: () => Promise<boolean>;
  markVersionNotified: (version: string) => void;
  reset: () => void;
}

const INITIAL_STATE = {
  currentVersion: null as string | null,
  status: 'idle' as DesktopUpdateStatus,
  updateInfo: null as AppUpdateInfo | null,
  progress: null as UpdaterProgressEvent | null,
  errorMessage: null as string | null,
  lastCheckedAt: null as number | null,
  notifiedVersion: null as string | null,
};

let inFlightCheck: Promise<AppUpdateInfo | null> | null = null;

function formatError(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return fallback;
}

export const useDesktopUpdateStore = create<DesktopUpdateState>((set, get) => ({
  ...INITIAL_STATE,

  loadVersion: async () => {
    try {
      const { getDesktopAppVersion, isTauriRuntime } = await import(
        '@/lib/desktop-runtime'
      );
      if (!isTauriRuntime()) return;
      const version = await getDesktopAppVersion();
      if (version) {
        set({ currentVersion: version });
      }
    } catch {
      // Ignore version lookup failures outside native Tauri context.
    }
  },

  checkForUpdates: async (options = {}) => {
    const { silent = false } = options;
    if (get().status === 'installing') {
      return get().updateInfo;
    }
    if (inFlightCheck) {
      return inFlightCheck;
    }

    const hadAvailableUpdate =
      get().status === 'available' && Boolean(get().updateInfo?.updateAvailable);

    if (!silent) {
      set({ status: 'checking', errorMessage: null });
    }

    const task = (async (): Promise<AppUpdateInfo | null> => {
      try {
        const { checkDesktopAppUpdate, isTauriRuntime } = await import(
          '@/lib/desktop-runtime'
        );
        if (!isTauriRuntime()) {
          if (!silent) {
            set({ status: 'idle' });
          }
          return null;
        }
        const info = await checkDesktopAppUpdate();
        const checkedAt = Date.now();
        if (!info) {
          set({
            status: hadAvailableUpdate ? 'available' : 'idle',
            lastCheckedAt: checkedAt,
          });
          return null;
        }
        set({
          currentVersion: info.currentVersion,
          updateInfo: info,
          status: info.updateAvailable ? 'available' : 'up-to-date',
          errorMessage: null,
          lastCheckedAt: checkedAt,
        });
        return info;
      } catch (err) {
        if (silent) {
          set({
            status: hadAvailableUpdate ? 'available' : 'idle',
          });
          return null;
        }
        set({
          status: 'error',
          errorMessage: formatError(
            err,
            'Unable to check for updates right now.',
          ),
        });
        return null;
      } finally {
        inFlightCheck = null;
      }
    })();

    inFlightCheck = task;
    return task;
  },

  installUpdate: async () => {
    set({
      status: 'installing',
      errorMessage: null,
      progress: {
        stage: 'downloading',
        downloadedBytes: 0,
        totalBytes: null,
        percent: 0,
      },
    });
    try {
      const { installDesktopAppUpdate } = await import('@/lib/desktop-runtime');
      return await installDesktopAppUpdate((evt) => {
        set({ progress: evt });
      });
    } catch (err) {
      set({
        status: 'error',
        errorMessage: formatError(err, 'Unable to install the update.'),
      });
      throw err;
    }
  },

  markVersionNotified: (version: string) => {
    set({ notifiedVersion: version });
  },

  reset: () => {
    inFlightCheck = null;
    set({ ...INITIAL_STATE });
  },
}));
