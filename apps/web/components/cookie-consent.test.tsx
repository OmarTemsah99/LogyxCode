/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { isTauriRuntime } from '../lib/desktop-runtime';
import { CookieConsent } from './cookie-consent';

jest.mock('../lib/desktop-runtime', () => ({
  isTauriRuntime: jest.fn(() => false),
}));

const mockedIsTauriRuntime = isTauriRuntime as jest.MockedFunction<
  typeof isTauriRuntime
>;

describe('CookieConsent', () => {
  const originalDesktopMode = process.env.NEXT_PUBLIC_DESKTOP_MODE;
  const originalDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE;

  beforeEach(() => {
    jest.clearAllMocks();
    window.localStorage.clear();
    mockedIsTauriRuntime.mockReturnValue(false);
    delete process.env.NEXT_PUBLIC_DESKTOP_MODE;
    delete process.env.NEXT_PUBLIC_DEMO_MODE;
  });

  afterAll(() => {
    if (originalDesktopMode === undefined) {
      delete process.env.NEXT_PUBLIC_DESKTOP_MODE;
    } else {
      process.env.NEXT_PUBLIC_DESKTOP_MODE = originalDesktopMode;
    }
    if (originalDemoMode === undefined) {
      delete process.env.NEXT_PUBLIC_DEMO_MODE;
    } else {
      process.env.NEXT_PUBLIC_DEMO_MODE = originalDemoMode;
    }
  });

  it('renders on web when consent has not been stored', () => {
    render(<CookieConsent />);
    expect(screen.getByText('Cookies & Privacy')).toBeTruthy();
  });

  it('does not render when running inside the Tauri desktop runtime', () => {
    mockedIsTauriRuntime.mockReturnValue(true);
    render(<CookieConsent />);
    expect(screen.queryByText('Cookies & Privacy')).toBeNull();
  });

  it('does not render when NEXT_PUBLIC_DESKTOP_MODE is enabled', () => {
    process.env.NEXT_PUBLIC_DESKTOP_MODE = '1';
    render(<CookieConsent />);
    expect(screen.queryByText('Cookies & Privacy')).toBeNull();
  });
});
