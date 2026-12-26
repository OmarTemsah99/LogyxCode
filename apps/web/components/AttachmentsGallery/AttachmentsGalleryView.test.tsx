/**
 * @jest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useMutation, useQuery } from '@apollo/client/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { UploadContext } from '@/src/gql/graphql';
import { AttachmentsGalleryView } from './AttachmentsGalleryView';

const mockDeleteUpload = jest.fn(async () => ({ data: { deleteUpload: true } }));
const mockRestoreUpload = jest.fn(async () => ({ data: { restoreUpload: true } }));
const mockRefetch = jest.fn(async () => ({}));

jest.mock('@apollo/client/react', () => ({
  useQuery: jest.fn(),
  useMutation: jest.fn(),
  useApolloClient: () => ({}),
}));

jest.mock('../../hooks/use-workspace-permissions', () => ({
  useWorkspacePermissions: () => ({ canEditContent: true }),
}));

jest.mock('../../lib/upload', () => ({
  uploadFile: jest.fn(),
}));

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
    loading: jest.fn(() => 't1'),
  },
}));

const mockedUseQuery = useQuery as jest.MockedFunction<typeof useQuery>;
const mockedUseMutation = useMutation as jest.MockedFunction<typeof useMutation>;

describe('AttachmentsGalleryView', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseQuery.mockReturnValue({
      data: {
        projectAttachments: [
          {
            id: 'up_file',
            url: 'https://example.com/spec.pdf',
            filename: 'spec.pdf',
            mimeType: 'application/pdf',
            size: 1024,
            type: 'FILE',
            context: UploadContext.DocumentAttachment,
            createdAt: new Date().toISOString(),
          },
          {
            id: 'up_ticket',
            url: 'https://example.com/bug.png',
            filename: 'bug.png',
            mimeType: 'image/png',
            size: 2048,
            type: 'IMAGE',
            context: UploadContext.TicketAttachment,
            createdAt: new Date().toISOString(),
          },
          {
            id: 'up_inline',
            url: 'https://example.com/diagram.png',
            filename: 'diagram.png',
            mimeType: 'image/png',
            size: 4096,
            type: 'IMAGE',
            context: UploadContext.EditorInline,
            createdAt: new Date().toISOString(),
          },
        ],
      },
      loading: false,
      refetch: mockRefetch,
    } as unknown as ReturnType<typeof useQuery>);

    mockedUseMutation
      .mockReturnValueOnce([mockDeleteUpload, { loading: false }] as unknown as ReturnType<typeof useMutation>)
      .mockReturnValueOnce([mockRestoreUpload, { loading: false }] as unknown as ReturnType<typeof useMutation>)
      .mockReturnValue([mockDeleteUpload, { loading: false }] as unknown as ReturnType<typeof useMutation>);
  });

  it('filters attachments by source and toggles between grid and list views', () => {
    render(
      <TooltipProvider>
        <AttachmentsGalleryView projectId="proj_1" />
      </TooltipProvider>,
    );

    expect(screen.getByText('spec.pdf')).toBeTruthy();
    expect(screen.getByText('bug.png')).toBeTruthy();
    expect(screen.getByText('diagram.png')).toBeTruthy();

    const ticketsTab = screen.getByRole('tab', { name: /Tickets/i });
    fireEvent.mouseDown(ticketsTab, { button: 0 });
    fireEvent.click(ticketsTab);
    expect(screen.getByText('bug.png')).toBeTruthy();
    expect(screen.queryByText('spec.pdf')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'List view' }));
    expect(screen.getByText('image/png')).toBeTruthy();
  });

  it('moves an attachment to Trash via DeleteUpload', async () => {
    render(
      <TooltipProvider>
        <AttachmentsGalleryView projectId="proj_1" />
      </TooltipProvider>,
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Move bug.png to Trash' }),
    );
    await waitFor(() => {
      expect(mockDeleteUpload).toHaveBeenCalledWith({
        variables: { id: 'up_ticket' },
      });
    });
  });
});
