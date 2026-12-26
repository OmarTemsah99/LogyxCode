import {
  createWebLinkFile,
  formatAttachmentDisplayName,
  formatFileSize,
  getAttachmentKind,
  getAttachmentLimitLabel,
  getAttachmentMaxBytes,
  isSupportedAttachmentFile,
  isSupportedAvatarFile,
  normalizeWebLinkUrl,
  parseWebLinkContent,
  resolveAttachmentMimeType,
} from './attachment-types';

describe('attachment-types', () => {
  it('resolves fallback MIME types from extension when browser type is empty or octet-stream', () => {
    expect(resolveAttachmentMimeType({ name: 'demo.mov', type: '' })).toBe(
      'video/quicktime',
    );
    expect(
      resolveAttachmentMimeType({
        name: 'recording.mkv',
        type: 'application/octet-stream',
      }),
    ).toBe('video/x-matroska');
    expect(resolveAttachmentMimeType({ name: 'notes.md', type: '' })).toBe(
      'text/markdown',
    );
    expect(
      resolveAttachmentMimeType({
        name: 'page.html',
        type: 'text/html; charset=utf-8',
      }),
    ).toBe('text/html');
    expect(resolveAttachmentMimeType({ name: 'site.url', type: '' })).toBe(
      'text/plain',
    );
  });

  it('allows previewable formats and rejects docx/executables', () => {
    expect(isSupportedAttachmentFile({ name: 'a.pdf', type: 'application/pdf' })).toBe(true);
    expect(isSupportedAttachmentFile({ name: 'a.html', type: 'text/html' })).toBe(true);
    expect(isSupportedAttachmentFile({ name: 'a.mov', type: '' })).toBe(true);
    expect(isSupportedAttachmentFile({ name: 'a.avif', type: 'image/avif' })).toBe(true);
    expect(isSupportedAttachmentFile({ name: 'a.mp3', type: 'audio/mpeg' })).toBe(true);
    expect(isSupportedAttachmentFile({ name: 'a.url', type: 'text/plain' })).toBe(true);

    expect(
      isSupportedAttachmentFile({
        name: 'doc.docx',
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }),
    ).toBe(false);
    expect(
      isSupportedAttachmentFile({
        name: 'installer.exe',
        type: 'application/x-msdownload',
      }),
    ).toBe(false);

    expect(isSupportedAvatarFile({ name: 'a.png', type: 'image/png' })).toBe(true);
    expect(isSupportedAvatarFile({ name: 'a.svg', type: 'image/svg+xml' })).toBe(false);
    expect(isSupportedAvatarFile({ name: 'a.pdf', type: 'application/pdf' })).toBe(false);
  });

  it('returns aligned file size limits', () => {
    expect(getAttachmentMaxBytes('image/png')).toBe(5 * 1024 * 1024);
    expect(getAttachmentLimitLabel('image/png')).toBe('5MB');
    expect(getAttachmentMaxBytes('video/mp4')).toBe(50 * 1024 * 1024);
    expect(getAttachmentLimitLabel('video/mp4')).toBe('50MB');
    expect(getAttachmentMaxBytes('application/pdf')).toBe(20 * 1024 * 1024);
    expect(getAttachmentLimitLabel('application/pdf')).toBe('20MB');
  });

  it('classifies attachment kinds and formats web link display names', () => {
    expect(getAttachmentKind('image/png', 'shot.png')).toBe('image');
    expect(getAttachmentKind('video/quicktime', 'demo.mov')).toBe('video');
    expect(getAttachmentKind('audio/mpeg', 'note.mp3')).toBe('audio');
    expect(getAttachmentKind('application/pdf', 'spec.pdf')).toBe('pdf');
    expect(getAttachmentKind('text/html', 'index.html')).toBe('html');
    expect(getAttachmentKind('text/plain', 'RFC.url')).toBe('link');
    expect(getAttachmentKind('application/json', 'data.json')).toBe('text');
    expect(getAttachmentKind('application/octet-stream', 'blob.bin')).toBe('other');
    expect(formatAttachmentDisplayName('RFC.url', 'link')).toBe('RFC');
    expect(formatAttachmentDisplayName('spec.pdf', 'pdf')).toBe('spec.pdf');
  });

  it('validates, creates, and parses http/https web link shortcuts safely', () => {
    expect(normalizeWebLinkUrl('example.com/spec')).toBe('https://example.com/spec');
    expect(() => normalizeWebLinkUrl('javascript:alert(1)')).toThrow();
    expect(() => normalizeWebLinkUrl('data:text/html,hi')).toThrow();
    expect(() => normalizeWebLinkUrl('file:///etc/passwd')).toThrow();

    const created = createWebLinkFile('https://logyxcode.dev/docs', 'API: Docs/Guide');
    expect(created.file.name).toBe('API Docs Guide.url');
    expect(created.file.type).toBe('text/plain');
    expect(created.normalizedUrl).toBe('https://logyxcode.dev/docs');

    expect(parseWebLinkContent('[InternetShortcut]\nURL=https://logyxcode.dev/docs\n')).toBe(
      'https://logyxcode.dev/docs',
    );
    expect(parseWebLinkContent('https://example.com/a')).toBe('https://example.com/a');
    expect(parseWebLinkContent('[InternetShortcut]\nURL=javascript:alert(1)')).toBeNull();
  });

  it('formats file sizes with non-breaking spaces', () => {
    expect(formatFileSize(0)).toBe('0\u00A0B');
    expect(formatFileSize(512)).toBe('512\u00A0B');
    expect(formatFileSize(1536)).toBe('1.5\u00A0KB');
    expect(formatFileSize(42 * 1024)).toBe('42\u00A0KB');
    expect(formatFileSize(2.5 * 1024 * 1024)).toBe('2.50\u00A0MB');
  });
});
