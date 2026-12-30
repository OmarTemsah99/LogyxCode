import packageJson from '../package.json';

export const APP_VERSION: string =
  process.env.NEXT_PUBLIC_APP_VERSION?.trim() || packageJson.version || '0.1.7';
export const APP_VERSION_TAG = `v${APP_VERSION}`;
export const LAST_SEEN_VERSION_STORAGE_KEY = 'logyx_last_seen_version';
