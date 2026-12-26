import { toast } from 'sonner';
import { downloadAttachmentFile } from './download-file';

const mockSaveBlobToDisk = jest.fn();
const mockSaveUrlToDisk = jest.fn();

jest.mock('sonner', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

jest.mock('./desktop-runtime', () => ({
  acquireSharedDesktopRuntime: async () => ({
    saveBlobToDisk: mockSaveBlobToDisk,
    saveUrlToDisk: mockSaveUrlToDisk,
  }),
}));

describe('downloadAttachmentFile', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
  });

  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  });

  it('uses native saveBlobToDisk for local blob URLs in Tauri desktop', async () => {
    mockSaveBlobToDisk.mockResolvedValue('/Users/omar/Downloads/download.png');

    const saved = await downloadAttachmentFile({
      url: 'logyx-blob://editor-uploads/u1/download.png',
      filename: 'download.png',
    });

    expect(saved).toBe(true);
    expect(mockSaveBlobToDisk).toHaveBeenCalledWith(
      'editor-uploads',
      'u1/download.png',
      'download.png',
    );
    expect(toast.success).toHaveBeenCalledWith('Saved download.png');
  });

  it('returns false without toast when user cancels desktop save dialog', async () => {
    mockSaveUrlToDisk.mockResolvedValue(null);

    const saved = await downloadAttachmentFile({
      url: 'https://cdn.example.com/report.pdf',
      filename: 'report.pdf',
    });

    expect(saved).toBe(false);
    expect(mockSaveUrlToDisk).toHaveBeenCalledWith(
      'https://cdn.example.com/report.pdf',
      'report.pdf',
    );
    expect(toast.success).not.toHaveBeenCalled();
  });
});
