/**
 * @jest-environment jsdom
 */
import React from 'react';
import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toast } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { DocsShell } from './DocsShell';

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

  it('copies article content when clicking the Copy page button', async () => {
    renderDocsShell(
      <div>
        <h1>Guide Title</h1>
        <p>Helpful documentation body text.</p>
      </div>,
    );

    const copyButton = screen.getByRole('button', { name: 'Copy page' });
    fireEvent.click(copyButton);

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(
        expect.stringContaining('Helpful documentation body text.'),
      );
      expect(toast.success).toHaveBeenCalledWith('Copied page to clipboard');
    });

    expect(
      screen.getByRole('button', { name: 'Page copied' }),
    ).toBeInTheDocument();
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
