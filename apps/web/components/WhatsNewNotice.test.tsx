import React from 'react';
import { render } from '@testing-library/react';
import { toast } from 'sonner';
import {
  APP_VERSION,
  APP_VERSION_TAG,
  LAST_SEEN_VERSION_STORAGE_KEY,
} from '@/lib/app-version';
import { WhatsNewNotice } from './WhatsNewNotice';

jest.mock('sonner', () => ({
  toast: {
    info: jest.fn(),
  },
}));

jest.mock('../lib/desktop-runtime', () => ({
  isTauriRuntime: () => false,
}));

jest.mock('../lib/external-docs', () => ({
  DOCS_PATHS: { changelog: '/changelog' },
  openDocumentationLink: jest.fn().mockResolvedValue(undefined),
}));

const mockedToastInfo = toast.info as jest.MockedFunction<typeof toast.info>;

describe('WhatsNewNotice', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockedToastInfo.mockClear();
  });

  it('silently stores current version on first visit without showing a toast', () => {
    render(<WhatsNewNotice />);
    expect(window.localStorage.getItem(LAST_SEEN_VERSION_STORAGE_KEY)).toBe(
      APP_VERSION,
    );
    expect(mockedToastInfo).not.toHaveBeenCalled();
  });

  it('shows a single What\'s New toast when a returning user upgrades from an older version', () => {
    window.localStorage.setItem(LAST_SEEN_VERSION_STORAGE_KEY, '0.1.6');
    const first = render(<WhatsNewNotice />);
    expect(mockedToastInfo).toHaveBeenCalledTimes(1);
    expect(mockedToastInfo).toHaveBeenCalledWith(
      `Updated to LogyxCode ${APP_VERSION_TAG}`,
      expect.objectContaining({
        id: `whats-new-${APP_VERSION}`,
        action: expect.objectContaining({ label: "What's New" }),
      }),
    );
    expect(window.localStorage.getItem(LAST_SEEN_VERSION_STORAGE_KEY)).toBe(
      APP_VERSION,
    );
    first.unmount();

    mockedToastInfo.mockClear();
    render(<WhatsNewNotice />);
    expect(mockedToastInfo).not.toHaveBeenCalled();
  });
});
