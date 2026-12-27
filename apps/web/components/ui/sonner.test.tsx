/**
 * @jest-environment jsdom
 */
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'sonner';

import { Toaster } from './sonner';

jest.mock('next-themes', () => ({
  useTheme: (): { theme: string } => ({ theme: 'light' }),
}));

const globalsCssPath = path.resolve(__dirname, '../../app/globals.css');

function readGlobalsCss(): string {
  return fs.readFileSync(globalsCssPath, 'utf8');
}

function extractToasterCssBlock(css: string): string {
  const marker = '/* Sonner Notification Toaster Overrides';
  const start = css.indexOf(marker);
  expect(start).toBeGreaterThan(-1);
  return css.slice(start);
}

describe('Toaster', () => {
  beforeAll(() => {
    if (typeof window.matchMedia !== 'function') {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: (query: string): MediaQueryList => ({
          matches: false,
          media: query,
          onchange: null,
          addListener: jest.fn(),
          removeListener: jest.fn(),
          addEventListener: jest.fn(),
          removeEventListener: jest.fn(),
          dispatchEvent: jest.fn(),
        }),
      });
    }
  });

  afterEach(() => {
    act(() => {
      toast.dismiss();
    });
  });

  it('renders with logyx-toaster class and semantic CSS variables', async () => {
    const { container } = render(<Toaster className="custom-toaster" />);

    act(() => {
      toast.info('Update available');
    });

    await waitFor(() => {
      const toaster = container.querySelector('[data-sonner-toaster]');
      expect(toaster).not.toBeNull();
      expect(toaster?.classList.contains('logyx-toaster')).toBe(true);
      expect(toaster?.classList.contains('custom-toaster')).toBe(true);
      expect(toaster?.getAttribute('style')).toContain(
        '--normal-bg: var(--toast-surface)'
      );
      expect(toaster?.getAttribute('style')).toContain(
        '--normal-text: var(--popover-foreground)'
      );
      expect(toaster?.getAttribute('style')).toContain(
        '--normal-border: var(--border)'
      );
      expect(toaster?.getAttribute('style')).toContain(
        '--border-radius: var(--radius-xl)'
      );
      expect(toaster?.getAttribute('style')).toContain('--width: 388px');
    });
  });

  it('renders info toast with description, action/cancel buttons, close button, and no legacy Tailwind color overrides', async () => {
    render(<Toaster />);

    act(() => {
      toast.info('Version 2.4.0 is ready', {
        description: 'Restart the desktop app to apply the latest update.',
        cancel: {
          label: 'View',
          onClick: jest.fn(),
        },
        action: {
          label: 'Update & Restart',
          onClick: jest.fn(),
        },
      });
    });

    expect(await screen.findByText('Version 2.4.0 is ready')).toBeTruthy();
    expect(
      screen.getByText('Restart the desktop app to apply the latest update.')
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'View' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Update & Restart' })
    ).toBeTruthy();

    const closeButton = screen.getByRole('button', { name: 'Close toast' });
    expect(closeButton).toBeTruthy();

    const toastNode = closeButton.closest('[data-sonner-toast]');
    expect(toastNode).not.toBeNull();
    expect(toastNode?.getAttribute('data-type')).toBe('info');
    expect(toastNode?.className).not.toContain('!bg-blue-500/10');
    expect(toastNode?.className).not.toContain('!border-blue-500');
    expect(toastNode?.className).not.toContain('!text-blue-700');
  });

  it('allows overriding closeButton to false', async () => {
    render(<Toaster closeButton={false} />);

    act(() => {
      toast.success('Saved');
    });

    expect(await screen.findByText('Saved')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Close toast' })).toBeNull();
  });

  it('defines centralized toast tokens and unlayered logyx-toaster overrides without pure black or white', () => {
    const css = readGlobalsCss();
    const toasterBlock = extractToasterCssBlock(css);

    expect(css).toContain('--toast-surface: var(--popover);');
    expect(css).toContain('--toast-warning: #b45309;');
    expect(css).toContain('--toast-info: #60a5fa;');
    expect(css).toContain('--toast-success: #34d399;');
    expect(css).toContain('--toast-warning: #fbbf24;');
    expect(css).toContain('--toast-error: #f87171;');
    expect(css).toContain('--toast-shadow:');

    const toasterCode = toasterBlock.replace(/\/\*[\s\S]*?\*\//g, '');

    expect(toasterCode).toContain('[data-sonner-toaster].logyx-toaster');
    expect(toasterCode).not.toContain('@layer');
    expect(toasterCode).toContain('min-height: 30px;');
    expect(toasterCode).toContain('height: auto;');
    expect(toasterCode).toContain('@media (hover: hover) and (pointer: fine)');
    expect(toasterCode).toContain('@media (prefers-reduced-motion: reduce)');
    expect(toasterCode).toContain(
      "[data-sonner-toaster][data-sonner-theme='dark'].logyx-toaster"
    );

    const toastTokenMatches = css.match(/--toast-[a-z-]+:[^;]+;/g) ?? [];
    const checkedCss = [toasterBlock, ...toastTokenMatches].join('\n');

    expect(checkedCss).not.toMatch(/#000000\b/i);
    expect(checkedCss).not.toMatch(/#ffffff\b/i);
    expect(checkedCss).not.toMatch(/#000\b/i);
    expect(checkedCss).not.toMatch(/#fff\b/i);
    expect(checkedCss).not.toMatch(/rgb\(\s*0[\s,]+0[\s,]+0\b/i);
    expect(checkedCss).not.toMatch(/rgb\(\s*255[\s,]+255[\s,]+255\b/i);
  });
});
