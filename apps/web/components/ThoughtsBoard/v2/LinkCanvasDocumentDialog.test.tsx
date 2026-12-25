/**
 * @jest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { useMutation, useQuery } from '@apollo/client/react';
import { LinkCanvasDocumentDialog } from './LinkCanvasDocumentDialog';

jest.mock('@apollo/client/react', () => ({
  useQuery: jest.fn(),
  useMutation: jest.fn(),
}));

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock('../../../src/gql/graphql', () => ({
  CreateDocumentDocument: {},
  GetMyDocumentsDocument: {},
}));

jest.mock('../../ui/dialog', () => ({
  Dialog: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div role="dialog">{children}</div> : null,
  DialogContent: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => (
    <div data-testid="dialog-content" className={className}>
      {children}
    </div>
  ),
  DialogHeader: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DialogTitle: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => <h2 className={className}>{children}</h2>,
  DialogBody: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => (
    <div data-testid="dialog-body" className={className}>
      {children}
    </div>
  ),
  DialogFooter: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));

jest.mock('../../ui/scroll-area', () => ({
  ScrollArea: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => (
    <div data-testid="scroll-area" className={className}>
      {children}
    </div>
  ),
}));

jest.mock('../../ui/button', () => ({
  Button: ({
    children,
    className,
    onClick,
    type,
    disabled,
  }: {
    children: React.ReactNode;
    className?: string;
    onClick?: () => void;
    type?: 'button' | 'submit' | 'reset';
    disabled?: boolean;
  }) => (
    <button
      type={type ?? 'button'}
      className={className}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  ),
}));

const mockedUseQuery = useQuery as unknown as jest.Mock;
const mockedUseMutation = useMutation as unknown as jest.Mock;

describe('LinkCanvasDocumentDialog', () => {
  beforeEach(() => {
    mockedUseMutation.mockReturnValue([jest.fn()]);
    mockedUseQuery.mockReturnValue({
      loading: false,
      refetch: jest.fn(),
      data: {
        myDocuments: [
          {
            id: 'doc_long_1',
            name: 'Hexagonal Kernel & 4-DB Adapters With A Very Long Architecture Specification Title',
          },
          {
            id: 'doc_long_2',
            name: 'Local-First Desktop & Bidirectional Sync Engine Reference Document Title',
          },
        ],
      },
    });
  });

  it('truncates long labels and titles while preventing Linked and Link badges from shrinking', () => {
    const onToggleDocumentLink = jest.fn();
    const longElementLabel =
      '4-DB Adapters (Live Parity) With An Unusually Long Canvas Element Heading';

    render(
      <LinkCanvasDocumentDialog
        open
        onOpenChange={jest.fn()}
        workspaceId="ws_1"
        projectId="proj_1"
        elementLabel={longElementLabel}
        linkedDocumentIds={['doc_long_1']}
        onToggleDocumentLink={onToggleDocumentLink}
      />,
    );

    const dialogBody = screen.getByTestId('dialog-body');
    expect(dialogBody.className).toContain('min-w-0');

    const scrollArea = screen.getByTestId('scroll-area');
    expect(scrollArea.className).toContain('w-full');
    expect(scrollArea.className).not.toContain('p-2');

    const createLabel = screen.getByText(
      new RegExp(`Create & Link New RFC from`, 'i'),
    );
    expect(createLabel.className).toContain('min-w-0');
    expect(createLabel.className).toContain('flex-1');
    expect(createLabel.className).toContain('truncate');

    const linkedDocTitle = screen.getByText(
      'Hexagonal Kernel & 4-DB Adapters With A Very Long Architecture Specification Title',
    );
    expect(linkedDocTitle.className).toContain('min-w-0');
    expect(linkedDocTitle.className).toContain('flex-1');
    expect(linkedDocTitle.className).toContain('truncate');

    const linkedBadge = screen.getByText('Linked');
    expect(linkedBadge.className).toContain('shrink-0');

    const unlinkedBadge = screen.getByText('Link');
    expect(unlinkedBadge.className).toContain('shrink-0');

    fireEvent.click(linkedDocTitle);
    expect(onToggleDocumentLink).toHaveBeenCalledWith(
      'doc_long_1',
      'Hexagonal Kernel & 4-DB Adapters With A Very Long Architecture Specification Title',
    );
  });
});
