/**
 * @jest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useMutation, useQuery } from '@apollo/client/react';
import { toast } from 'sonner';
import {
  DeleteUploadDocument,
  ProjectAttachmentsDocument,
  UpdateUploadDocument,
} from '../src/gql/graphql';
import { TooltipProvider } from './ui/tooltip';
import { FilePreview, formatFileSize } from './file-preview';

jest.mock('@apollo/client/react', () => ({
  useQuery: jest.fn(),
  useMutation: jest.fn(),
}));

jest.mock('next/image', () => ({
  __esModule: true,
  default: ({
    alt,
    src,
    className,
    onError,
  }: {
    alt: string;
    src: string;
    className?: string;
    onError?: () => void;
  }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt} src={src} className={className} onError={onError} />
  ),
}));

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

const mockSetActiveAttachmentId = jest.fn();
jest.mock('../store/useActiveDocumentStore', () => ({
  useActiveDocumentStore: (
    selector: (state: { setActiveAttachmentId: typeof mockSetActiveAttachmentId }) => unknown,
  ) => selector({ setActiveAttachmentId: mockSetActiveAttachmentId }),
}));

const mockedUseQuery = useQuery as jest.MockedFunction<typeof useQuery>;
const mockedUseMutation = useMutation as jest.MockedFunction<typeof useMutation>;

const mockAttachment = {
  id: 'att-1',
  filename: 'diagram.png',
  url: 'https://example.com/diagram.png',
  mimeType: 'image/png',
  size: 42 * 1024,
  type: 'IMAGE',
  folderId: null,
  createdAt: '2026-12-25T00:00:00.000Z',
};

function renderFilePreview(
  props: Partial<React.ComponentProps<typeof FilePreview>> = {},
) {
  const onClose = props.onClose ?? jest.fn();
  return {
    onClose,
    ...render(
      <TooltipProvider delayDuration={300} skipDelayDuration={250}>
        <FilePreview
          attachmentId="att-1"
          projectId="proj-1"
          onClose={onClose}
          {...props}
        />
      </TooltipProvider>,
    ),
  };
}

function openMoreMenu() {
  const moreBtn = screen.getByRole('button', { name: 'More actions' });
  fireEvent.keyDown(moreBtn, { key: 'ArrowDown' });
  return moreBtn;
}

describe('FilePreview', () => {
  let mockDeleteUpload: jest.Mock;
  let mockUpdateUpload: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockDeleteUpload = jest.fn().mockResolvedValue({ data: { deleteUpload: true } });
    mockUpdateUpload = jest.fn().mockResolvedValue({
      data: { updateUpload: { ...mockAttachment, filename: 'renamed.png' } },
    });

    mockedUseQuery.mockImplementation((doc) => {
      if (doc === ProjectAttachmentsDocument) {
        return {
          data: { projectAttachments: [mockAttachment] },
          loading: false,
        } as ReturnType<typeof useQuery>;
      }
      return { data: undefined, loading: false } as ReturnType<typeof useQuery>;
    });

    mockedUseMutation.mockImplementation((doc) => {
      if (doc === DeleteUploadDocument) {
        return [mockDeleteUpload, { loading: false }] as unknown as ReturnType<
          typeof useMutation
        >;
      }
      if (doc === UpdateUploadDocument) {
        return [mockUpdateUpload, { loading: false }] as unknown as ReturnType<
          typeof useMutation
        >;
      }
      return [jest.fn(), { loading: false }] as unknown as ReturnType<
        typeof useMutation
      >;
    });
  });

  it('formats file sizes adaptively with non-breaking spaces', () => {
    expect(formatFileSize(0)).toBe('0\u00A0B');
    expect(formatFileSize(512)).toBe('512\u00A0B');
    expect(formatFileSize(1536)).toBe('1.5\u00A0KB');
    expect(formatFileSize(42 * 1024)).toBe('42\u00A0KB');
    expect(formatFileSize(2.5 * 1024 * 1024)).toBe('2.50\u00A0MB');
  });

  it('renders grouped toolbar actions, vertical separator, adaptive size, and no raw title attributes', () => {
    renderFilePreview();

    expect(screen.getByText('diagram.png')).toBeTruthy();
    expect(screen.getByText(/42\sKB\s•\simage\/png/)).toBeTruthy();

    const toolbar = screen.getByRole('toolbar', { name: 'File actions' });
    expect(toolbar).toBeTruthy();
    expect(
      screen.getByRole('group', { name: 'Attachment actions' }),
    ).toBeTruthy();
    const separator = screen.getByRole('separator');
    expect(separator.getAttribute('aria-orientation')).toBe('vertical');
    expect(separator.className).toContain('h-4');
    expect(separator.className).toContain('w-px');
    expect(separator.className).not.toContain('h-full');

    const downloadBtn = screen.getByRole('button', { name: 'Download' });
    const moreBtn = screen.getByRole('button', { name: 'More actions' });
    const closeBtn = screen.getByRole('button', { name: 'Close preview' });

    expect(moreBtn.getAttribute('aria-haspopup')).toBe('menu');
    expect(downloadBtn.getAttribute('title')).toBeNull();
    expect(moreBtn.getAttribute('title')).toBeNull();
    expect(closeBtn.getAttribute('title')).toBeNull();
  });

  it('shows Rename and Delete separated in More actions without duplicating Download', async () => {
    renderFilePreview();

    openMoreMenu();

    const menu = await screen.findByRole('menu');
    const renameItem = within(menu).getByRole('menuitem', { name: 'Rename' });
    const deleteItem = within(menu).getByRole('menuitem', { name: 'Delete' });
    expect(renameItem).toBeTruthy();
    expect(deleteItem).toBeTruthy();
    expect(within(menu).queryByRole('menuitem', { name: 'Download' })).toBeNull();
    expect(within(menu).getByRole('separator')).toBeTruthy();
  });

  it('supports inline rename submission with Enter and cancellation with Escape', async () => {
    renderFilePreview();

    openMoreMenu();

    const renameItem = await screen.findByRole('menuitem', { name: 'Rename' });
    fireEvent.click(renameItem);

    const input = (await screen.findByRole('textbox', {
      name: 'Rename attachment',
    })) as HTMLInputElement;
    expect(input.value).toBe('diagram.png');

    fireEvent.change(input, { target: { value: 'temp.png' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(
      screen.queryByRole('textbox', { name: 'Rename attachment' }),
    ).toBeNull();
    expect(mockUpdateUpload).not.toHaveBeenCalled();

    openMoreMenu();
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }));

    const inputAgain = await screen.findByRole('textbox', {
      name: 'Rename attachment',
    });
    fireEvent.change(inputAgain, { target: { value: 'architecture.png' } });
    fireEvent.keyDown(inputAgain, { key: 'Enter' });

    await waitFor(() => {
      expect(mockUpdateUpload).toHaveBeenCalledWith({
        variables: { input: { id: 'att-1', filename: 'architecture.png' } },
      });
    });
    expect(toast.success).toHaveBeenCalledWith('Attachment renamed');
  });

  it('requires confirmation before deleting an attachment and closes after confirm', async () => {
    const { onClose } = renderFilePreview();

    openMoreMenu();

    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));

    expect(mockDeleteUpload).not.toHaveBeenCalled();
    expect((await screen.findByRole('alertdialog')).textContent).toContain(
      'Delete attachment?',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(mockDeleteUpload).toHaveBeenCalledWith({
        variables: { id: 'att-1' },
      });
      expect(onClose).toHaveBeenCalledTimes(1);
    });
    expect(toast.success).toHaveBeenCalledWith('Attachment deleted');
  });

  it('calls onClose when clicking Close preview', () => {
    const { onClose } = renderFilePreview();

    fireEvent.click(screen.getByRole('button', { name: 'Close preview' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders a not-found state with Close button when loading is false and attachment is missing', () => {
    mockedUseQuery.mockReturnValue({
      data: { projectAttachments: [] },
      loading: false,
    } as ReturnType<typeof useQuery>);

    const { onClose } = renderFilePreview();

    expect(screen.getByText('Attachment not found')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders fallback UI when the image fails to load', () => {
    renderFilePreview();

    fireEvent.error(screen.getByRole('img', { name: 'diagram.png' }));

    expect(screen.getByText('File Preview Unavailable')).toBeTruthy();
    expect(
      screen.getByText(
        'This preview failed to load or its link expired. Download it to view.',
      ),
    ).toBeTruthy();
  });

  it('applies wrap-anywhere to the delete confirmation description for long filenames', async () => {
    const longFilename =
      'super-long-unbreakable-filename-without-spaces-20261226-final-v2.png';
    mockedUseQuery.mockReturnValue({
      data: { projectAttachments: [{ ...mockAttachment, filename: longFilename }] },
      loading: false,
    } as ReturnType<typeof useQuery>);

    renderFilePreview();
    openMoreMenu();
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));

    const dialog = await screen.findByRole('alertdialog');
    const description = within(dialog).getByText(new RegExp(longFilename));
    expect(description.className).toContain('wrap-anywhere');
  });
});
