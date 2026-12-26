/**
 * @jest-environment jsdom
 */
import React from 'react';
import '@testing-library/jest-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import {
  FileSearchDialog,
  parsePaletteQuery,
  recordRecentDocument,
  type PaletteTicketItem,
} from './file-search-dialog';
import type { AttachmentNode, DocumentNode, FolderNode } from './sideBar/fileTree';

const mockSetTheme = jest.fn();
let mockTheme = 'dark';

jest.mock('next-themes', () => ({
  useTheme: () => ({
    theme: mockTheme,
    resolvedTheme: mockTheme,
    setTheme: mockSetTheme,
  }),
}));

jest.mock('./plugins/WorkspacePluginsProvider', () => ({
  useWorkspacePlugins: () => ({
    getSlotContributions: () => [],
    runContribution: jest.fn(),
  }),
}));

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    } as unknown as typeof ResizeObserver;
  }
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = jest.fn();
  }
});

const SAMPLE_TREE: (FolderNode | DocumentNode | AttachmentNode)[] = [
  {
    type: 'document',
    id: 'doc-root-readme',
    name: 'README',
  },
  {
    type: 'folder',
    id: 'folder-docs',
    name: 'Docs',
    children: [],
    documents: [
      {
        type: 'document',
        id: 'doc-nested-readme',
        name: 'README',
        folderId: 'folder-docs',
      },
      {
        type: 'document',
        id: 'doc-arch',
        name: 'Architecture',
        folderId: 'folder-docs',
      },
    ],
    attachments: [],
  },
];

describe('recordRecentDocument', () => {
  beforeEach(() => {
    window.localStorage.clear();
    jest.restoreAllMocks();
  });

  it('caps stored entries at 5, deduplicates, and scopes by projectId', () => {
    for (let i = 1; i <= 7; i += 1) {
      recordRecentDocument('proj-a', {
        id: `doc-${i}`,
        name: `Doc ${i}`,
        breadcrumb: 'Root',
      });
    }

    // Reopen doc-4 so it moves to the front without duplicating
    recordRecentDocument('proj-a', {
      id: 'doc-4',
      name: 'Doc 4',
    });

    const rawA = window.localStorage.getItem('logyx:recent-docs:proj-a');
    expect(rawA).not.toBeNull();
    const parsedA = JSON.parse(rawA as string) as Array<{
      id: string;
      name: string;
      breadcrumb?: string;
    }>;

    expect(parsedA).toHaveLength(5);
    expect(parsedA.map((d) => d.id)).toEqual([
      'doc-4',
      'doc-7',
      'doc-6',
      'doc-5',
      'doc-3',
    ]);
    // Preserves previously recorded breadcrumb when omitted on reopen
    expect(parsedA[0]?.breadcrumb).toBe('Root');

    recordRecentDocument(null, { id: 'doc-default', name: 'Default Doc' });
    const rawDefault = window.localStorage.getItem('logyx:recent-docs:default');
    expect(rawDefault).not.toBeNull();
    expect(JSON.parse(rawDefault as string)).toEqual([
      { id: 'doc-default', name: 'Default Doc' },
    ]);
  });

  it('handles localStorage errors safely without throwing', () => {
    const spy = jest
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });
    try {
      expect(() =>
        recordRecentDocument('proj-err', { id: 'd1', name: 'Doc 1' }),
      ).not.toThrow();
    } finally {
      spy.mockRestore();
    }
  });
});

describe('FileSearchDialog', () => {
  beforeEach(() => {
    window.localStorage.clear();
    jest.clearAllMocks();
    mockTheme = 'dark';
  });

  it('renders Recent group when entries exist and omits it when empty', () => {
    const onOpenChange = jest.fn();
    const onSelectDocument = jest.fn();

    const { rerender } = render(
      <FileSearchDialog
        open
        onOpenChange={onOpenChange}
        treeData={SAMPLE_TREE}
        projectId="proj-1"
        onSelectDocument={onSelectDocument}
      />,
    );

    expect(screen.queryByText('Recent')).toBeNull();

    recordRecentDocument('proj-1', {
      id: 'doc-arch',
      name: 'Stale Name',
    });
    recordRecentDocument('proj-1', {
      id: 'doc-stored-only',
      name: 'Stored Only',
      breadcrumb: 'Root / Archive',
    });

    rerender(
      <FileSearchDialog
        open={false}
        onOpenChange={onOpenChange}
        treeData={SAMPLE_TREE}
        projectId="proj-1"
        onSelectDocument={onSelectDocument}
      />,
    );

    rerender(
      <FileSearchDialog
        open
        onOpenChange={onOpenChange}
        treeData={SAMPLE_TREE}
        projectId="proj-1"
        onSelectDocument={onSelectDocument}
      />,
    );

    expect(screen.getByText('Recent')).toBeInTheDocument();
    const recentArch = screen.getByTestId('recent-item-architecture');
    expect(within(recentArch).getByText('Architecture')).toBeInTheDocument();
    expect(within(recentArch).getByText('Root / Docs')).toBeInTheDocument();
    expect(screen.getByTestId('recent-item-stored-only')).toBeInTheDocument();

    fireEvent.click(recentArch);
    expect(onSelectDocument).toHaveBeenCalledWith('doc-arch');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('supports selecting duplicate-filename documents distinctly and persists recent doc', () => {
    const onOpenChange = jest.fn();
    const onSelectDocument = jest.fn();

    render(
      <FileSearchDialog
        open
        onOpenChange={onOpenChange}
        treeData={SAMPLE_TREE}
        projectId="proj-dup"
        onSelectDocument={onSelectDocument}
      />,
    );

    const readmeItems = screen.getAllByTestId('search-item-readme');
    expect(readmeItems).toHaveLength(2);

    const nestedItem = readmeItems.find((el) =>
      within(el).queryByText('Root / Docs'),
    );
    expect(nestedItem).toBeDefined();

    fireEvent.click(nestedItem!);
    expect(onSelectDocument).toHaveBeenCalledWith('doc-nested-readme');
    expect(onOpenChange).toHaveBeenCalledWith(false);

    const stored = JSON.parse(
      window.localStorage.getItem('logyx:recent-docs:proj-dup') ?? '[]',
    ) as Array<{ id: string; name: string; breadcrumb?: string }>;
    expect(stored[0]).toEqual({
      id: 'doc-nested-readme',
      name: 'README',
      breadcrumb: 'Root / Docs',
    });
  });

  it('navigates views when onNavigateView is provided and omits Views otherwise', () => {
    const onNavigateView = jest.fn();
    const onOpenChange = jest.fn();

    const { rerender } = render(
      <FileSearchDialog
        open
        onOpenChange={onOpenChange}
        treeData={SAMPLE_TREE}
        onSelectDocument={jest.fn()}
      />,
    );

    expect(screen.queryByText('Views')).toBeNull();

    rerender(
      <FileSearchDialog
        open
        onOpenChange={onOpenChange}
        treeData={SAMPLE_TREE}
        onSelectDocument={jest.fn()}
        onNavigateView={onNavigateView}
      />,
    );

    expect(screen.getByText('Views')).toBeInTheDocument();
    const viewLabels: Array<[string, string]> = [
      ['Knowledge Graph', 'graph'],
      ['Team Thoughts', 'thoughts'],
      ['Personal Thoughts', 'personal-thoughts'],
      ['Kanban Board', 'kanban'],
      ['Trash Bin', 'trash'],
    ];

    for (const [label, viewId] of viewLabels) {
      fireEvent.click(screen.getByText(label));
      expect(onNavigateView).toHaveBeenCalledWith(viewId);
    }
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('triggers quick actions including New Document, New Folder, Toggle Theme, Open Settings, and Keyboard Shortcuts', () => {
    const onOpenChange = jest.fn();
    const onCreateDocument = jest.fn();
    const onCreateFolder = jest.fn();
    const onOpenSettings = jest.fn();
    const onOpenShortcuts = jest.fn();

    render(
      <FileSearchDialog
        open
        onOpenChange={onOpenChange}
        treeData={SAMPLE_TREE}
        onSelectDocument={jest.fn()}
        onCreateDocument={onCreateDocument}
        onCreateFolder={onCreateFolder}
        onOpenSettings={onOpenSettings}
        onOpenShortcuts={onOpenShortcuts}
      />,
    );

    fireEvent.click(screen.getByText('New Document'));
    expect(onCreateDocument).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('New Folder'));
    expect(onCreateFolder).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Toggle Theme'));
    expect(mockSetTheme).toHaveBeenCalledWith('light');

    fireEvent.click(screen.getByText('Open Settings'));
    expect(onOpenSettings).toHaveBeenCalledWith(undefined);

    fireEvent.click(screen.getByText('Keyboard Shortcuts'));
    expect(onOpenShortcuts).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('jumps directly to settings sections via onOpenSettings', () => {
    const onOpenSettings = jest.fn();
    const onOpenChange = jest.fn();

    render(
      <FileSearchDialog
        open
        onOpenChange={onOpenChange}
        treeData={[]}
        onSelectDocument={jest.fn()}
        onOpenSettings={onOpenSettings}
      />,
    );

    const sections: Array<[string, string]> = [
      ['Account', 'account'],
      ['Appearance', 'appearance'],
      ['Shortcuts', 'shortcuts'],
      ['API Keys', 'api-keys'],
      ['Plugins', 'plugins'],
      ['Storage', 'storage'],
      ['Workspace', 'workspace'],
      ['Plan', 'plan'],
    ];

    for (const [label, section] of sections) {
      fireEvent.click(screen.getByText(label));
      expect(onOpenSettings).toHaveBeenCalledWith(section);
    }
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('renders Switch Project with only other projects and switches on select', () => {
    const onSelectProject = jest.fn();
    const onOpenChange = jest.fn();

    render(
      <FileSearchDialog
        open
        onOpenChange={onOpenChange}
        treeData={[]}
        projectId="proj-1"
        projects={[
          { id: 'proj-1', name: 'Current Project' },
          { id: 'proj-2', name: 'Design System' },
          { id: 'proj-3', name: 'Mobile App' },
        ]}
        onSelectProject={onSelectProject}
        onSelectDocument={jest.fn()}
      />,
    );

    expect(screen.getByText('Switch Project')).toBeInTheDocument();
    expect(screen.queryByText('Current Project')).toBeNull();
    expect(screen.getByText('Design System')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Mobile App'));
    expect(onSelectProject).toHaveBeenCalledWith('proj-3');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('parses VS Code / Discord prefix modes accurately', () => {
    expect(parsePaletteQuery('arch')).toEqual({
      mode: 'all',
      prefix: null,
      query: 'arch',
    });
    expect(parsePaletteQuery('>   toggle')).toEqual({
      mode: 'commands',
      prefix: '>',
      query: 'toggle',
    });
    expect(parsePaletteQuery('#oauth')).toEqual({
      mode: 'tickets',
      prefix: '#',
      query: 'oauth',
    });
    expect(parsePaletteQuery('  @ README')).toEqual({
      mode: 'files',
      prefix: '@',
      query: 'README',
    });
    expect(parsePaletteQuery('* mobile')).toEqual({
      mode: 'projects',
      prefix: '*',
      query: 'mobile',
    });
    expect(parsePaletteQuery('! kanban')).toEqual({
      mode: 'views',
      prefix: '!',
      query: 'kanban',
    });
  });

  it('filters tickets locally with # prefix and calls onSelectTicket', () => {
    const onSelectTicket = jest.fn();
    const onOpenChange = jest.fn();
    const tickets: PaletteTicketItem[] = [
      {
        id: 't-oauth',
        title: 'Implement OAuth Token Rotation',
        status: 'col-progress',
        columnName: 'In Progress',
        color: '#3b82f6',
        priority: 'HIGH',
      },
      {
        id: 't-docs',
        title: 'Write MCP Guide',
        status: 'col-todo',
        columnName: 'Todo',
        priority: 'LOW',
      },
    ];

    render(
      <FileSearchDialog
        open
        onOpenChange={onOpenChange}
        treeData={SAMPLE_TREE}
        tickets={tickets}
        onSelectTicket={onSelectTicket}
        onSelectDocument={jest.fn()}
      />,
    );

    const input = screen.getByTestId('file-search-input');
    fireEvent.change(input, { target: { value: '# oauth' } });

    expect(screen.getByText('Kanban Tickets')).toBeInTheDocument();
    expect(screen.queryByText('Files')).toBeNull();
    expect(screen.queryByText('Write MCP Guide')).toBeNull();
    expect(screen.getByTestId('palette-scope-pill')).toHaveTextContent(
      'Tickets',
    );

    const item = screen.getByTestId(
      'ticket-item-implement-oauth-token-rotation',
    );
    expect(within(item).getByText('In Progress')).toBeInTheDocument();
    expect(within(item).getByText('High')).toBeInTheDocument();
    expect(within(item).getByText('High').className).toContain('orange');

    fireEvent.click(item);
    expect(onSelectTicket).toHaveBeenCalledWith('t-oauth');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('resolves Kanban ticket status colors via getStatusColor and respects custom colors', () => {
    const tickets: PaletteTicketItem[] = [
      {
        id: 't-todo',
        title: 'Todo Task',
        status: 'col_todo_1',
        columnName: 'Todo',
        priority: 'LOW',
      },
      {
        id: 't-progress',
        title: 'Progress Task',
        status: 'col_inp_1',
        columnName: 'In Progress',
        priority: 'MEDIUM',
      },
      {
        id: 't-review',
        title: 'Review Task',
        status: 'col_rev_1',
        columnName: 'In Review',
        priority: 'HIGH',
      },
      {
        id: 't-done',
        title: 'Done Task',
        status: 'col_cmp_1',
        columnName: 'Completed',
        priority: 'URGENT',
      },
      {
        id: 't-custom',
        title: 'Custom Task',
        status: 'col_custom_1',
        columnName: 'Blocked',
        color: '#ec4899',
      },
    ];

    render(
      <FileSearchDialog
        open
        initialQuery="# "
        onOpenChange={jest.fn()}
        treeData={[]}
        tickets={tickets}
        onSelectTicket={jest.fn()}
        onSelectDocument={jest.fn()}
      />,
    );

    const expectations: Array<[string, string, string, string?]> = [
      ['ticket-item-todo-task', 'rgb(148, 163, 184)', 'Todo', 'emerald'],
      ['ticket-item-progress-task', 'rgb(59, 130, 246)', 'In Progress', 'amber'],
      ['ticket-item-review-task', 'rgb(168, 85, 247)', 'In Review', 'orange'],
      ['ticket-item-done-task', 'rgb(16, 185, 129)', 'Completed', 'red'],
      ['ticket-item-custom-task', 'rgb(236, 72, 153)', 'Blocked'],
    ];

    for (const [testId, expectedRgb, statusText, priorityToken] of expectations) {
      const row = screen.getByTestId(testId);
      expect(within(row).getByTestId('ticket-status-dot')).toHaveStyle({
        backgroundColor: expectedRgb,
      });
      expect(within(row).getByTestId('ticket-status-badge')).toHaveTextContent(
        statusText,
      );
      if (priorityToken) {
        const badge = within(row).getByText(
          priorityToken === 'emerald'
            ? 'Low'
            : priorityToken === 'amber'
              ? 'Medium'
              : priorityToken === 'orange'
                ? 'High'
                : 'Urgent',
        );
        expect(badge.className).toContain(priorityToken);
      }
    }
  });

  it('scopes results by >, @, *, and ! prefixes and supports Protip chip toggles', () => {
    const onSelectProject = jest.fn();
    const onNavigateView = jest.fn();
    const onOpenSettings = jest.fn();

    render(
      <FileSearchDialog
        open
        onOpenChange={jest.fn()}
        treeData={SAMPLE_TREE}
        projectId="proj-1"
        projects={[
          { id: 'proj-1', name: 'Current Project' },
          { id: 'proj-2', name: 'Design System' },
        ]}
        onSelectProject={onSelectProject}
        onNavigateView={onNavigateView}
        onOpenSettings={onOpenSettings}
        onSelectDocument={jest.fn()}
      />,
    );

    const input = screen.getByTestId('file-search-input') as HTMLInputElement;

    // Click Protip '>' chip -> Commands mode
    fireEvent.click(screen.getByTestId('palette-prefix-commands'));
    expect(input.value).toBe('> ');
    expect(screen.getByText('Quick Actions')).toBeInTheDocument();
    expect(screen.queryByText('Files')).toBeNull();
    expect(screen.queryByText('Views')).toBeNull();

    // Click '@' chip -> Files mode
    fireEvent.click(screen.getByTestId('palette-prefix-files'));
    expect(input.value).toBe('@ ');
    expect(screen.getByTestId('palette-scope-pill')).toHaveTextContent('Files');
    expect(
      screen.getByText('Files', { selector: '[cmdk-group-heading]' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Quick Actions')).toBeNull();

    // Click '*' chip -> Projects mode
    fireEvent.click(screen.getByTestId('palette-prefix-projects'));
    expect(input.value).toBe('* ');
    expect(screen.getByTestId('palette-scope-pill')).toHaveTextContent(
      'Projects',
    );
    expect(screen.getByText('Switch Project')).toBeInTheDocument();
    expect(screen.getByText('Design System')).toBeInTheDocument();
    expect(screen.queryByText('Files')).toBeNull();

    // Click '!' chip -> Views & Settings mode
    fireEvent.click(screen.getByTestId('palette-prefix-views'));
    expect(input.value).toBe('! ');
    expect(screen.getByTestId('palette-scope-pill')).toHaveTextContent('Views');
    expect(
      screen.getByText('Views', { selector: '[cmdk-group-heading]' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Settings', { selector: '[cmdk-group-heading]' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Switch Project')).toBeNull();

    // Clicking active '!' chip clears back to all modes
    fireEvent.click(screen.getByTestId('palette-prefix-views'));
    expect(input.value).toBe('');
    expect(screen.getByText('Files')).toBeInTheDocument();
    expect(screen.getByText('Quick Actions')).toBeInTheDocument();
  });

  it('opens straight into Commands mode when initialQuery="> " is passed', () => {
    render(
      <FileSearchDialog
        open
        initialQuery="> "
        onOpenChange={jest.fn()}
        treeData={SAMPLE_TREE}
        onSelectDocument={jest.fn()}
        onOpenSettings={jest.fn()}
      />,
    );

    const input = screen.getByTestId('file-search-input') as HTMLInputElement;
    expect(input.value).toBe('> ');
    expect(screen.getByTestId('palette-scope-pill')).toHaveTextContent(
      'Commands',
    );
    expect(screen.getByText('Quick Actions')).toBeInTheDocument();
    expect(screen.queryByText('Files')).toBeNull();
  });
});
