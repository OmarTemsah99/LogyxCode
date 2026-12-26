/**
 * @jest-environment jsdom
 */
import { renderHook, waitFor } from '@testing-library/react';
import {
  clearDesktopAssetUrlCacheForTests,
  resolveDesktopAssetUrl,
  useDesktopAssetUrl,
} from './desktop-asset-url';

const mockDownloadObject = jest.fn<Promise<Uint8Array>, [string, string]>();
const mockCacheRemoteAssetToBlob = jest.fn<
  Promise<{ bucket: string; key: string; url: string }>,
  [string, string?]
>();

jest.mock('./desktop-runtime', () => ({
  acquireSharedDesktopRuntime: jest.fn(async () => ({
    blobs: {
      downloadObject: mockDownloadObject,
    },
    cacheRemoteAssetToBlob: mockCacheRemoteAssetToBlob,
  })),
}));

describe('desktop-asset-url', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  let objectUrlSeq = 0;

  beforeEach(() => {
    jest.clearAllMocks();
    objectUrlSeq = 0;
    URL.createObjectURL = jest.fn(() => `blob:test-${++objectUrlSeq}`);
    URL.revokeObjectURL = jest.fn();
    clearDesktopAssetUrlCacheForTests();
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  });

  afterAll(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('passes URLs through unchanged outside Tauri runtime', async () => {
    const url = 'https://example.com/photo.png';
    expect(await resolveDesktopAssetUrl(url, 'image/png')).toBe(url);

    const { result } = renderHook(() => useDesktopAssetUrl(url, 'image/png'));
    expect(result.current).toEqual({ src: url, loading: false, error: false });
    expect(mockDownloadObject).not.toHaveBeenCalled();
  });

  it('reads local logyx-blob URLs via IPC into cached blob object URLs on Desktop', async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    mockDownloadObject.mockResolvedValue(new Uint8Array([137, 80, 78, 71]));

    const first = await resolveDesktopAssetUrl(
      'logyx-blob://attachments/u1/shot.png',
      'image/png',
    );
    const second = await resolveDesktopAssetUrl(
      'logyx-blob://attachments/u1/shot.png',
      'image/png',
    );

    expect(first).toBe('blob:test-1');
    expect(second).toBe('blob:test-1');
    expect(mockDownloadObject).toHaveBeenCalledTimes(1);
    expect(mockDownloadObject).toHaveBeenCalledWith('attachments', 'u1/shot.png');
  });

  it('caches remote HTTP assets into local blob store and resolves a blob object URL', async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    mockCacheRemoteAssetToBlob.mockResolvedValue({
      bucket: 'preview-cache',
      key: 'abc123.png',
      url: 'logyx-blob://preview-cache/abc123.png',
    });
    mockDownloadObject.mockResolvedValue(new Uint8Array([1, 2, 3, 4]));

    const { result } = renderHook(() =>
      useDesktopAssetUrl('https://api.logyxcode.dev/internal/local-blobs/attachments/u1/a.png', 'image/png'),
    );

    expect(result.current.loading).toBe(true);
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.src).toBe('blob:test-1');
    expect(mockCacheRemoteAssetToBlob).toHaveBeenCalledWith(
      'https://api.logyxcode.dev/internal/local-blobs/attachments/u1/a.png',
      'image/png',
    );
    expect(mockDownloadObject).toHaveBeenCalledWith('preview-cache', 'abc123.png');
  });

  it('deduplicates concurrent loads and handles Windows localhost blob URLs', async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    mockDownloadObject.mockResolvedValue(new Uint8Array([1, 2, 3]));

    const [a, b] = await Promise.all([
      resolveDesktopAssetUrl(
        'http://logyx-blob.localhost/attachments/u1/file.pdf',
        'application/pdf',
      ),
      resolveDesktopAssetUrl(
        'http://logyx-blob.localhost/attachments/u1/file.pdf',
        'application/pdf',
      ),
    ]);

    expect(a).toBe('blob:test-1');
    expect(b).toBe('blob:test-1');
    expect(mockDownloadObject).toHaveBeenCalledTimes(1);
    expect(mockDownloadObject).toHaveBeenCalledWith('attachments', 'u1/file.pdf');
  });
});
