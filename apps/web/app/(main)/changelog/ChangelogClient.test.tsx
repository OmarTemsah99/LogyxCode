import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ChangelogRelease } from '@/lib/changelog';
import { ChangelogClient } from './ChangelogClient';

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

const MOCK_RELEASES: readonly ChangelogRelease[] = [
  {
    version: '0.1.7',
    date: '2026-12-29',
    isUnreleased: false,
    entries: [
      {
        category: 'Performance',
        scope: 'Canvas',
        text: 'Direct-DOM element dragging.',
      },
      {
        category: 'Added',
        scope: 'Desktop',
        text: 'Built-in Collaboration Flight Recorder.',
      },
    ],
  },
  {
    version: '0.1.6',
    date: '2026-12-29',
    isUnreleased: false,
    entries: [
      {
        category: 'Fixed',
        scope: 'API',
        text: 'Hardened room flushes and presence ordering.',
      },
    ],
  },
];

describe('ChangelogClient', () => {
  it('renders releases and supports category, scope, keyword search, and reset filters', () => {
    render(<ChangelogClient releases={MOCK_RELEASES} currentVersion="0.1.7" />);

    expect(screen.getAllByText('v0.1.7').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('v0.1.6')).toBeTruthy();
    expect(screen.getByText('Direct-DOM element dragging.')).toBeTruthy();
    expect(
      screen.getByText('Hardened room flushes and presence ordering.'),
    ).toBeTruthy();

    // Filter by category
    fireEvent.click(screen.getByRole('button', { name: 'Fixed' }));
    expect(screen.queryByText('Direct-DOM element dragging.')).toBeNull();
    expect(
      screen.getByText('Hardened room flushes and presence ordering.'),
    ).toBeTruthy();

    // Reset back to All and filter by scope
    const categoryGroup = screen.getByRole('group', {
      name: 'Filter by category',
    });
    fireEvent.click(within(categoryGroup).getByRole('button', { name: 'All' }));
    fireEvent.click(screen.getByRole('button', { name: 'Desktop' }));
    expect(
      screen.getByText('Built-in Collaboration Flight Recorder.'),
    ).toBeTruthy();
    expect(screen.queryByText('Direct-DOM element dragging.')).toBeNull();

    // Search miss shows empty state and reset restores everything
    const search = screen.getByLabelText('Search changelog');
    fireEvent.change(search, { target: { value: 'nonexistent-xyz' } });
    expect(
      screen.getByText('No changelog entries match your filters.'),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(screen.getByText('Direct-DOM element dragging.')).toBeTruthy();
    expect(
      screen.getByText('Hardened room flushes and presence ordering.'),
    ).toBeTruthy();
  });
});
