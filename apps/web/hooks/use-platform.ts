import * as React from 'react';

export interface PlatformShortcuts {
  isMac: boolean;
  modKey: string;
  altKey: string;
  ctrlKey: string;
  shiftKey: string;
  enterKey: string;
  formatShortcut: (keys: string[]) => string;
}

const emptySubscribe = () => () => {};

export function detectIsMac(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const nav = navigator as Navigator & {
    userAgentData?: { platform?: string };
  };
  const platform =
    nav.userAgentData?.platform ||
    navigator.platform ||
    navigator.userAgent ||
    '';
  return /mac|ipod|iphone|ipad/i.test(platform);
}

export function usePlatformShortcuts(): PlatformShortcuts {
  const isMac = React.useSyncExternalStore(
    emptySubscribe,
    detectIsMac,
    () => false,
  );

  return React.useMemo<PlatformShortcuts>(() => {
    const modKey = isMac ? '⌘' : 'Ctrl';
    const altKey = isMac ? '⌥' : 'Alt';
    const ctrlKey = isMac ? '⌃' : 'Ctrl';
    const shiftKey = isMac ? '⇧' : 'Shift';
    const enterKey = isMac ? '↵' : 'Enter';

    const formatShortcut = (keys: string[]) =>
      isMac ? keys.join('') : keys.join('+');

    return {
      isMac,
      modKey,
      altKey,
      ctrlKey,
      shiftKey,
      enterKey,
      formatShortcut,
    };
  }, [isMac]);
}
