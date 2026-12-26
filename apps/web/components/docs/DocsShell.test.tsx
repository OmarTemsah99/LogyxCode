/**
 * @jest-environment jsdom
 */
import React from 'react';
import '@testing-library/jest-dom';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { toast } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { DocsShell, computeTocState } from './DocsShell';

const mockPush = jest.fn();
let mockPathname = '/docs';

jest.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: mockPush }),
}));

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

function renderDocsShell(children: React.ReactNode) {
  return render(
    <TooltipProvider delayDuration={0}>
      <DocsShell>{children}</DocsShell>
    </TooltipProvider>,
  );
}

describe('DocsShell', () => {
  const originalIntersectionObserver = globalThis.IntersectionObserver;
  const originalResizeObserver = globalThis.ResizeObserver;
  const originalScrollIntoView = Element.prototype.scrollIntoView;
  const writeTextMock = jest.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    mockPathname = '/docs';
    mockPush.mockClear();
    writeTextMock.mockClear();
    (toast.success as jest.Mock).mockClear();
    (toast.error as jest.Mock).mockClear();

    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    class ResizeObserverMock {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    globalThis.ResizeObserver =
      ResizeObserverMock as unknown as typeof ResizeObserver;
    Element.prototype.scrollIntoView = jest.fn();
    delete (globalThis as { IntersectionObserver?: unknown })
      .IntersectionObserver;
  });

  afterAll(() => {
    globalThis.IntersectionObserver = originalIntersectionObserver;
    globalThis.ResizeObserver = originalResizeObserver;
    Element.prototype.scrollIntoView = originalScrollIntoView;
  });

  it('renders collapsible sidebar groups and highlights the active route', () => {
    mockPathname = '/docs/plugins';

    renderDocsShell(<h1>Plugins</h1>);

    const nav = screen.getByRole('navigation', {
      name: 'Documentation navigation',
    });

    expect(
      within(nav).getByRole('link', { name: 'Plugins & Marketplace' }),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      within(nav).getByRole('link', { name: 'Introduction' }),
    ).not.toHaveAttribute('aria-current');

    const guidesToggle = within(nav).getByRole('button', { name: 'Guides' });
    expect(
      within(nav).getByRole('link', { name: 'MCP Server Integration' }),
    ).toBeVisible();

    fireEvent.click(guidesToggle);
    expect(
      within(nav).queryByRole('link', { name: 'MCP Server Integration' }),
    ).not.toBeInTheDocument();

    fireEvent.click(guidesToggle);
    expect(
      within(nav).getByRole('link', { name: 'MCP Server Integration' }),
    ).toBeVisible();
  });

  it('opens search dialog with Cmd+K, filters items, and navigates on selection', async () => {
    renderDocsShell(<h1>Introduction</h1>);

    fireEvent.keyDown(window, { key: 'k', metaKey: true });

    const input = await screen.findByPlaceholderText('Search docs…');
    fireEvent.change(input, { target: { value: '47321' } });

    const result = await screen.findByText('Built-in Local MCP Server');
    fireEvent.click(result);

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/docs/desktop#local-mcp');
    });
  });

  it('copies clean Markdown without Copy JSON or button noise when clicking Copy page', async () => {
    renderDocsShell(
      <div>
        <h1>Guide Title</h1>
        <p>Helpful documentation body text.</p>
        <h2>Setup Steps</h2>
        <ul>
          <li>First item</li>
          <li>Second item</li>
        </ul>
        <div>
          <div>
            <span>manifest.json</span>
            <button type="button">Copy JSON</button>
          </div>
          <pre>{`{\n  "id": "demo.plugin"\n}`}</pre>
        </div>
      </div>,
    );

    const copyButton = screen.getByRole('button', { name: 'Copy page' });
    fireEvent.click(copyButton);

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(toast.success).toHaveBeenCalledWith('Copied page to clipboard');
    });

    const copied = writeTextMock.mock.calls[0]?.[0] as string;
    expect(copied).toContain('# Guide Title');
    expect(copied).toContain('Helpful documentation body text.');
    expect(copied).toContain('## Setup Steps');
    expect(copied).toContain('- First item');
    expect(copied).toContain('- Second item');
    expect(copied).toContain('```\n{\n  "id": "demo.plugin"\n}\n```');
    expect(copied).not.toContain('Copy JSON');

    expect(
      screen.getByRole('button', { name: 'Page copied' }),
    ).toBeInTheDocument();
  });

  it('displays the platform-appropriate search shortcut badge', () => {
    const platformDescriptor = Object.getOwnPropertyDescriptor(
      navigator,
      'platform',
    );
    const setPlatform = (value: string) => {
      Object.defineProperty(navigator, 'platform', {
        configurable: true,
        value,
      });
    };

    try {
      setPlatform('Win32');
      const { unmount } = renderDocsShell(<h1>Intro</h1>);
      expect(screen.getByText('Ctrl+K')).toBeInTheDocument();
      unmount();

      setPlatform('MacIntel');
      renderDocsShell(<h1>Intro</h1>);
      expect(screen.getByText('⌘K')).toBeInTheDocument();
    } finally {
      if (platformDescriptor) {
        Object.defineProperty(navigator, 'platform', platformDescriptor);
      }
    }
  });

  it('computes active and visible TOC sections across top, middle, scroll-up, and short bottom sections', () => {
    const headings = [
      { id: 'before-you-begin', top: 200 },
      { id: 'connect-client', top: 650 },
      { id: 'local-dev', top: 1500 },
      { id: 'troubleshooting', top: 1750 },
    ];
    const viewportHeight = 900;
    const scrollHeight = 2050; // maxScroll = 1150

    // Top of page
    const atTop = computeTocState(headings, 0, viewportHeight, scrollHeight);
    expect(atTop.activeId).toBe('before-you-begin');
    expect(atTop.visibleIds.has('before-you-begin')).toBe(true);
    expect(atTop.visibleIds.has('connect-client')).toBe(true);

    // Middle of page
    const atMiddle = computeTocState(
      headings,
      600,
      viewportHeight,
      scrollHeight,
    );
    expect(atMiddle.activeId).toBe('connect-client');

    // Scrolling back up restores earlier heading
    const scrolledUp = computeTocState(
      headings,
      100,
      viewportHeight,
      scrollHeight,
    );
    expect(scrolledUp.activeId).toBe('before-you-begin');

    // Entering bottom zone smoothly advances to short lower headings
    const nearBottom = computeTocState(
      headings,
      1000,
      viewportHeight,
      scrollHeight,
    );
    expect(nearBottom.activeId).toBe('local-dev');
    expect(nearBottom.visibleIds.has('local-dev')).toBe(true);
    expect(nearBottom.visibleIds.has('troubleshooting')).toBe(true);

    // Reaching page bottom always highlights the last heading even when short
    const atBottom = computeTocState(
      headings,
      1150,
      viewportHeight,
      scrollHeight,
    );
    expect(atBottom.activeId).toBe('troubleshooting');
  });

  it('keeps clicked TOC heading locked against scroll snap-back until user scrolls', () => {
    const origScrollY = Object.getOwnPropertyDescriptor(window, 'scrollY');
    const origInnerHeight = Object.getOwnPropertyDescriptor(
      window,
      'innerHeight',
    );
    const origScrollHeight = Object.getOwnPropertyDescriptor(
      document.documentElement,
      'scrollHeight',
    );
    const origRaf = window.requestAnimationFrame;
    const origCancelRaf = window.cancelAnimationFrame;
    const rafCallbacks: FrameRequestCallback[] = [];
    const flushRaf = () => {
      const pending = rafCallbacks.splice(0, rafCallbacks.length);
      for (const cb of pending) cb(0);
    };

    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: 900,
    });
    Object.defineProperty(document.documentElement, 'scrollHeight', {
      configurable: true,
      value: 2000,
    });
    window.requestAnimationFrame = (cb: FrameRequestCallback) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    };
    window.cancelAnimationFrame = () => {
      rafCallbacks.length = 0;
    };

    try {
      renderDocsShell(
        <div>
          <h2 id="overview">Overview</h2>
          <h2 id="local-dev">Local Development</h2>
          <h2 id="troubleshooting">Troubleshooting</h2>
        </div>,
      );

      const overviewEl = document.getElementById('overview')!;
      const localDevEl = document.getElementById('local-dev')!;
      const troubleshootingEl = document.getElementById('troubleshooting')!;
      overviewEl.getBoundingClientRect = () => ({ top: 120 }) as DOMRect;
      localDevEl.getBoundingClientRect = () => ({ top: 1400 }) as DOMRect;
      troubleshootingEl.getBoundingClientRect = () => ({ top: 1650 }) as DOMRect;

      const toc = screen.getByRole('navigation', { name: 'Table of contents' });
      const overviewLink = within(toc).getByRole('link', { name: 'Overview' });
      const localDevLink = within(toc).getByRole('link', {
        name: 'Local Development',
      });

      fireEvent.click(localDevLink);
      expect(localDevLink).toHaveAttribute('aria-current', 'location');

      // Non-user scroll event while click-locked keeps clicked heading active
      act(() => {
        window.dispatchEvent(new Event('scroll'));
        flushRaf();
      });
      expect(localDevLink).toHaveAttribute('aria-current', 'location');

      // Manual user wheel releases click-lock and syncs back to scroll position
      act(() => {
        window.dispatchEvent(new Event('wheel'));
        window.dispatchEvent(new Event('scroll'));
        flushRaf();
      });
      expect(overviewLink).toHaveAttribute('aria-current', 'location');
      expect(localDevLink).not.toHaveAttribute('aria-current');
    } finally {
      if (origScrollY) Object.defineProperty(window, 'scrollY', origScrollY);
      if (origInnerHeight) {
        Object.defineProperty(window, 'innerHeight', origInnerHeight);
      }
      if (origScrollHeight) {
        Object.defineProperty(
          document.documentElement,
          'scrollHeight',
          origScrollHeight,
        );
      }
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCancelRaf;
    }
  });

  it('renders accurate Previous and Next pagination links', () => {
    mockPathname = '/docs/desktop';
    const { rerender } = renderDocsShell(<h1>Desktop</h1>);

    const pagination = screen.getByRole('navigation', { name: 'Pagination' });
    expect(
      within(pagination).getByRole('link', { name: /Previous\s*Introduction/i }),
    ).toHaveAttribute('href', '/docs');
    expect(
      within(pagination).getByRole('link', {
        name: /Next\s*Plugins & Marketplace/i,
      }),
    ).toHaveAttribute('href', '/docs/plugins');

    mockPathname = '/docs';
    rerender(
      <TooltipProvider delayDuration={0}>
        <DocsShell>
          <h1>Intro</h1>
        </DocsShell>
      </TooltipProvider>,
    );

    const firstPagination = screen.getByRole('navigation', {
      name: 'Pagination',
    });
    expect(
      within(firstPagination).queryByText('Previous'),
    ).not.toBeInTheDocument();
    expect(
      within(firstPagination).getByRole('link', {
        name: /Next\s*Desktop App & Local-First/i,
      }),
    ).toHaveAttribute('href', '/docs/desktop');

    mockPathname = '/docs/mcp';
    rerender(
      <TooltipProvider delayDuration={0}>
        <DocsShell>
          <h1>MCP</h1>
        </DocsShell>
      </TooltipProvider>,
    );

    const lastPagination = screen.getByRole('navigation', {
      name: 'Pagination',
    });
    expect(
      within(lastPagination).getByRole('link', {
        name: /Previous\s*Plugins & Marketplace/i,
      }),
    ).toHaveAttribute('href', '/docs/plugins');
    expect(within(lastPagination).queryByText('Next')).not.toBeInTheDocument();
  });

  it('extracts article headings into the right-rail table of contents', () => {
    renderDocsShell(
      <div>
        <h2 id="storage-layout">Storage Layout</h2>
        <h3 id="sqlite-wal">SQLite WAL</h3>
        <h2 id="sync-modes">Sync Modes</h2>
      </div>,
    );

    const toc = screen.getByRole('navigation', { name: 'Table of contents' });
    const h2Link = within(toc).getByRole('link', { name: 'Storage Layout' });
    const h3Link = within(toc).getByRole('link', { name: 'SQLite WAL' });
    const syncLink = within(toc).getByRole('link', { name: 'Sync Modes' });

    expect(h2Link).toHaveAttribute('href', '#storage-layout');
    expect(h3Link).toHaveAttribute('href', '#sqlite-wal');
    expect(h3Link).toHaveClass('pl-5');
    expect(syncLink).toHaveAttribute('href', '#sync-modes');

    fireEvent.click(syncLink);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it('spans full viewport height so background grid does not peek below short pages', () => {
    const { container } = renderDocsShell(<h1>Short Page</h1>);
    expect(container.firstChild).toHaveClass('min-h-dvh');
  });
});
