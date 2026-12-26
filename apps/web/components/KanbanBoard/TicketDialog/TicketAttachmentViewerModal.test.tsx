import { fireEvent, render, screen } from '@testing-library/react';
import React, { useState } from 'react';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  TicketAttachmentViewerModal,
  type ViewerAttachmentItem,
} from './TicketAttachmentViewerModal';

const mockDownloadAttachmentFile = jest.fn();

jest.mock('../../../lib/download-file', () => ({
  downloadAttachmentFile: (args: unknown) => mockDownloadAttachmentFile(args),
  openAttachmentExternal: jest.fn(),
  isDesktopDownloadRuntime: () => false,
}));

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    } as unknown as typeof ResizeObserver;
  }
  if (typeof globalThis.fetch === 'undefined') {
    globalThis.fetch = jest.fn(async () => ({
      ok: false,
      status: 0,
      blob: async () => new Blob(),
    })) as unknown as typeof fetch;
  }
});

const ATTACHMENTS: ViewerAttachmentItem[] = [
  {
    id: 'att_1',
    upload: {
      id: 'up_1',
      url: 'logyx-blob://attachments/u1/shot.png',
      filename: 'shot.png',
      mimeType: 'image/png',
      size: 2048,
    },
  },
  {
    id: 'att_2',
    upload: {
      id: 'up_2',
      url: 'https://cdn.example.com/spec.pdf',
      filename: 'spec.pdf',
      mimeType: 'application/pdf',
      size: 4096,
    },
  },
];

function ViewerHarness({ initialId }: { initialId: string | null }) {
  const [activeId, setActiveId] = useState<string | null>(initialId);
  return (
    <TooltipProvider>
      <TicketAttachmentViewerModal
        attachments={ATTACHMENTS}
        activeAttachmentId={activeId}
        onSelectAttachment={setActiveId}
        onClose={() => setActiveId(null)}
      />
    </TooltipProvider>
  );
}

describe('TicketAttachmentViewerModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('cycles attachments via buttons and keyboard arrows and triggers download', () => {
    render(<ViewerHarness initialId="up_1" />);
    expect(screen.getByRole('heading', { name: 'shot.png' })).toBeTruthy();
    expect(screen.getByText('1 / 2')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Download' }));
    expect(mockDownloadAttachmentFile).toHaveBeenCalledWith({
      url: 'logyx-blob://attachments/u1/shot.png',
      filename: 'shot.png',
      mimeType: 'image/png',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Next attachment' }));
    expect(screen.getByRole('heading', { name: 'spec.pdf' })).toBeTruthy();
    expect(screen.getByText('2 / 2')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByRole('heading', { name: 'shot.png' })).toBeTruthy();
  });
});
