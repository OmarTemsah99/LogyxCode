import {
  isExternalHttpUrl,
  parseAnyLogyxBlobUrl,
  resolveBlobUrl,
} from './blob-url';

describe('blob-url', () => {
  const originalUserAgent = navigator.userAgent;

  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    Object.defineProperty(navigator, 'userAgent', {
      value: originalUserAgent,
      configurable: true,
    });
  });

  it('rewrites logyx-blob:// to http://logyx-blob.localhost/ on Windows Tauri WebView', () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      configurable: true,
    });

    expect(
      resolveBlobUrl('logyx-blob://editor-uploads/u1/download.png'),
    ).toBe('http://logyx-blob.localhost/editor-uploads/u1/download.png');
    expect(resolveBlobUrl('https://cdn.example.com/a.png')).toBe(
      'https://cdn.example.com/a.png',
    );
  });

  it('leaves logyx-blob:// unchanged on non-Windows runtimes and web', () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)',
      configurable: true,
    });
    expect(resolveBlobUrl('logyx-blob://attachments/u1/file.pdf')).toBe(
      'logyx-blob://attachments/u1/file.pdf',
    );
  });

  it('parses all logyx blob URL variants and rejects traversal', () => {
    expect(
      parseAnyLogyxBlobUrl('logyx-blob://attachments/u1/my%20file.png'),
    ).toEqual({ bucket: 'attachments', key: 'u1/my file.png' });
    expect(
      parseAnyLogyxBlobUrl(
        'http://logyx-blob.localhost/editor-uploads/u1/shot.png?v=1',
      ),
    ).toEqual({ bucket: 'editor-uploads', key: 'u1/shot.png' });
    expect(
      parseAnyLogyxBlobUrl('https://logyx-blob.localhost/avatars/u1/pic.webp'),
    ).toEqual({ bucket: 'avatars', key: 'u1/pic.webp' });
    expect(parseAnyLogyxBlobUrl('logyx-blob://avatars/../secret.png')).toBeNull();
  });

  it('distinguishes external http(s) URLs from local blob host URLs', () => {
    expect(isExternalHttpUrl('https://example.com/doc.pdf')).toBe(true);
    expect(isExternalHttpUrl('http://localhost:8000/blob')).toBe(true);
    expect(isExternalHttpUrl('http://logyx-blob.localhost/a/b.png')).toBe(false);
    expect(isExternalHttpUrl('logyx-blob://a/b.png')).toBe(false);
  });
});
