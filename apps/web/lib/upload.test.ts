import type { ApolloClient } from '@apollo/client';
import { UploadContext } from '@/src/gql/graphql';
import { parseLogyxBlobUrl, uploadFile } from './upload';
import {
  acquireSharedDesktopRuntime,
  isTauriRuntime,
} from './desktop-runtime';

jest.mock('./desktop-runtime', () => ({
  isTauriRuntime: jest.fn(() => false),
  acquireSharedDesktopRuntime: jest.fn(),
}));

const mockedIsTauri = isTauriRuntime as jest.MockedFunction<
  typeof isTauriRuntime
>;
const mockedAcquireRuntime = acquireSharedDesktopRuntime as jest.MockedFunction<
  typeof acquireSharedDesktopRuntime
>;

describe('parseLogyxBlobUrl', () => {
  it('parses valid logyx-blob URLs and decodes nested segments', () => {
    expect(
      parseLogyxBlobUrl('logyx-blob://editor-uploads/ws%201/dir/my%20file.png'),
    ).toEqual({
      bucket: 'editor-uploads',
      key: 'ws 1/dir/my file.png',
    });
  });

  it('strips query strings and hashes', () => {
    expect(
      parseLogyxBlobUrl('logyx-blob://avatars/user/pic.webp?v=2#frag'),
    ).toEqual({
      bucket: 'avatars',
      key: 'user/pic.webp',
    });
  });

  it('rejects non-logyx-blob URLs and path traversal', () => {
    expect(parseLogyxBlobUrl('https://example.com/file.png')).toBeNull();
    expect(parseLogyxBlobUrl('logyx-blob://avatars/../secret.png')).toBeNull();
    expect(parseLogyxBlobUrl('logyx-blob://avatars/')).toBeNull();
    expect(parseLogyxBlobUrl('logyx-blob:///missing-bucket.png')).toBeNull();
  });
});

describe('uploadFile', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedIsTauri.mockReturnValue(false);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  function createMockFile(name = 'photo.png', type = 'image/png'): File {
    const file = new File(['hello'], name, { type });
    if (typeof file.arrayBuffer !== 'function') {
      Object.defineProperty(file, 'arrayBuffer', {
        value: async () => new Uint8Array([104, 101, 108, 108, 111]).buffer,
      });
    }
    return file;
  }

  function createMockClient(uploadUrl: string, key: string): ApolloClient {
    const mutate = jest
      .fn()
      .mockResolvedValueOnce({
        data: { getUploadUrl: { uploadUrl, key, token: 'tok' } },
      })
      .mockResolvedValueOnce({
        data: { confirmUpload: { id: 'up_1', url: uploadUrl } },
      });
    return { mutate } as unknown as ApolloClient;
  }

  it('uploads bytes through runtime.blobs.putObject for logyx-blob URLs', async () => {
    const putObject = jest.fn().mockResolvedValue(undefined);
    mockedAcquireRuntime.mockResolvedValue({
      blobs: { putObject },
    } as never);
    const fetchSpy = jest.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const client = createMockClient(
      'logyx-blob://editor-uploads/ws/photo.png',
      'ws/photo.png',
    );
    const result = await uploadFile(
      client,
      createMockFile(),
      UploadContext.EditorInline,
      { workspaceId: 'ws' },
    );

    expect(result).toEqual({
      id: 'up_1',
      url: 'logyx-blob://editor-uploads/ws/photo.png',
      mimeType: 'image/png',
    });
    expect(putObject).toHaveBeenCalledWith(
      'editor-uploads',
      'ws/photo.png',
      expect.any(Uint8Array),
      'image/png',
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('falls back to context bucket when Tauri upload URL is unparseable', async () => {
    mockedIsTauri.mockReturnValue(true);
    const putObject = jest.fn().mockResolvedValue(undefined);
    mockedAcquireRuntime.mockResolvedValue({
      blobs: { putObject },
    } as never);

    const client = createMockClient('local-placeholder', 'u1/avatar.png');
    await uploadFile(client, createMockFile('avatar.png'), UploadContext.UserAvatar);

    expect(putObject).toHaveBeenCalledWith(
      'avatars',
      'u1/avatar.png',
      expect.any(Uint8Array),
      'image/png',
    );
  });

  it('keeps HTTP PUT upload path when running on Web', async () => {
    const fetchSpy = jest.fn().mockResolvedValue({ ok: true, statusText: 'OK' });
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const client = createMockClient(
      'https://storage.example.com/signed-put',
      'ws/photo.png',
    );
    const file = createMockFile();
    const result = await uploadFile(
      client,
      file,
      UploadContext.EditorInline,
    );

    expect(result).toEqual({
      id: 'up_1',
      url: 'https://storage.example.com/signed-put',
      mimeType: 'image/png',
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://storage.example.com/signed-put',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'image/png' },
        body: file,
      },
    );
    expect(mockedAcquireRuntime).not.toHaveBeenCalled();
  });

  it('supports PDF, HTML, QuickTime with empty MIME, and web link files while rejecting docx', async () => {
    const fetchSpy = jest.fn().mockResolvedValue({ ok: true, statusText: 'OK' });
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const cases = [
      { file: createMockFile('spec.pdf', 'application/pdf'), expectedMime: 'application/pdf' },
      { file: createMockFile('page.html', 'text/html'), expectedMime: 'text/html' },
      { file: createMockFile('clip.mov', ''), expectedMime: 'video/quicktime' },
      { file: createMockFile('docs.url', 'text/plain'), expectedMime: 'text/plain' },
    ];

    for (const item of cases) {
      const client = createMockClient('https://storage.example.com/put', `ws/${item.file.name}`);
      const res = await uploadFile(client, item.file, UploadContext.TicketAttachment);
      expect(res.mimeType).toBe(item.expectedMime);
    }

    const docx = createMockFile(
      'report.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    const client = createMockClient('https://storage.example.com/put', 'ws/report.docx');
    await expect(
      uploadFile(client, docx, UploadContext.TicketAttachment),
    ).rejects.toThrow(/Unsupported file type/);
  });
});
