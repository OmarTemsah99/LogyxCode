/**
 * @jest-environment jsdom
 */
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AttachmentPreviewContent } from './AttachmentPreviewContent';

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

describe('AttachmentPreviewContent', () => {
  const originalFetch = globalThis.fetch;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    jest.clearAllMocks();
    URL.createObjectURL = jest.fn(() => 'blob:mock-pdf');
    URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('renders native img for dynamic blob URLs without next/image', () => {
    render(
      <AttachmentPreviewContent
        url="http://localhost:8000/internal/local-blobs/ticket-attachment/u1/shot.jpg"
        filename="shot.jpg"
        mimeType="image/jpeg"
      />,
    );
    const img = screen.getByRole('img', { name: 'shot.jpg' }) as HTMLImageElement;
    expect(img.src).toContain('/internal/local-blobs/ticket-attachment/u1/shot.jpg');
  });

  it('renders video and audio players for media attachments', () => {
    const { container, rerender } = render(
      <AttachmentPreviewContent
        url="http://localhost:8000/internal/local-blobs/attachments/u1/demo.mov"
        filename="demo.mov"
        mimeType="video/quicktime"
      />,
    );
    expect(container.querySelector('video')).toBeTruthy();

    rerender(
      <AttachmentPreviewContent
        url="http://localhost:8000/internal/local-blobs/attachments/u1/memo.mp3"
        filename="memo.mp3"
        mimeType="audio/mpeg"
        size={4096}
      />,
    );
    expect(container.querySelector('audio')).toBeTruthy();
  });

  it('renders PDF preview inside an iframe backed by a blob URL', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      blob: async () => new Blob(['%PDF-1.7'], { type: 'application/pdf' }),
    }) as unknown as typeof fetch;

    render(
      <AttachmentPreviewContent
        url="http://localhost:8000/internal/local-blobs/attachments/u1/spec.pdf"
        filename="spec.pdf"
        mimeType="application/pdf"
      />,
    );

    const frame = await screen.findByTitle('spec.pdf');
    await waitFor(() => {
      expect(frame.getAttribute('src')).toBe('blob:mock-pdf');
    });
  });

  it('renders HTML previews strictly sandboxed with empty sandbox attribute', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: async () => '<html><body><script>alert(1)</script><h1>Demo</h1></body></html>',
    }) as unknown as typeof fetch;

    render(
      <AttachmentPreviewContent
        url="http://localhost:8000/internal/local-blobs/attachments/u1/mockup.html"
        filename="mockup.html"
        mimeType="text/html"
      />,
    );

    const frame = await screen.findByTitle('mockup.html');
    expect(frame.getAttribute('sandbox')).toBe('');
    expect(frame.getAttribute('srcdoc')).toContain('<h1>Demo</h1>');
    expect(screen.getByText('Sandboxed preview · Scripts disabled')).toBeTruthy();
    const sourceTab = screen.getByRole('tab', { name: 'Source' });
    fireEvent.mouseDown(sourceTab, { button: 0 });
    fireEvent.click(sourceTab);
    expect(await screen.findByText(/<h1>Demo<\/h1>/)).toBeTruthy();
  });

  it('renders validated web link cards from .url shortcut attachments', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: async () => '[InternetShortcut]\nURL=https://logyxcode.dev/docs\n',
    }) as unknown as typeof fetch;

    render(
      <AttachmentPreviewContent
        url="http://localhost:8000/internal/local-blobs/attachments/u1/Docs.url"
        filename="Docs.url"
        mimeType="text/plain"
      />,
    );

    const openLink = await screen.findByRole('link', { name: 'Open Link' });
    expect(openLink.getAttribute('href')).toBe('https://logyxcode.dev/docs');
    expect(screen.getByText('logyxcode.dev')).toBeTruthy();
  });

  it('pretty-prints JSON text attachments', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: async () => '{"hello":"world"}',
    }) as unknown as typeof fetch;

    render(
      <AttachmentPreviewContent
        url="http://localhost:8000/internal/local-blobs/attachments/u1/data.json"
        filename="data.json"
        mimeType="application/json"
      />,
    );

    expect(await screen.findByText(/"hello": "world"/)).toBeTruthy();
  });
});
