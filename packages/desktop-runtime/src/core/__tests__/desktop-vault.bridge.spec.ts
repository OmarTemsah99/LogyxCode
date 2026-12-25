import { describe, expect, it, jest } from '@jest/globals';
import {
  NotFoundError,
  type ActorContext,
  type DocumentEntity,
  type FolderEntity,
  type LogyxKernel,
  type ProjectEntity,
  type UploadEntity,
} from '@logyx/core';
import {
  DesktopVaultBridge,
  buildDocumentMirrorPath,
  sanitizeAssetFilename,
  sanitizeMirrorSegment,
} from '../desktop-vault.bridge.js';
import type {
  TauriEventEnvelope,
  TauriIpcTransport,
  VaultFileChangedEvent,
} from '../tauri-ipc.js';

const actor: ActorContext = {
  userId: 'local_owner',
  name: 'Local Owner',
  email: 'local@test',
  emailVerified: true,
  activeOrganizationId: 'local_ws',
  mode: 'local',
  readOnly: false,
};

function makeDoc(overrides: Partial<DocumentEntity> = {}): DocumentEntity {
  return {
    id: 'doc_1',
    sid: 1,
    name: 'Architecture Note',
    rawContent: '# Hello Vault',
    content: [],
    authorId: 'local_owner',
    projectId: 'local_proj',
    folderId: 'local_folder',
    isPublic: false,
    shareToken: null,
    version: 1,
    updatedBy: null,
    createdAt: new Date('2026-12-25T10:00:00.000Z'),
    updatedAt: new Date('2026-12-25T12:00:00.000Z'),
    deletedAt: null,
    ...overrides,
  };
}

describe('DesktopVaultBridge', () => {
  it('sanitizes mirror path segments and builds nested paths with cycle protection', () => {
    expect(sanitizeMirrorSegment('Specs: Q1/Q2?*')).toBe('Specs Q1 Q2');
    expect(sanitizeMirrorSegment('.logyx')).toBe('Untitled');
    expect(sanitizeMirrorSegment('CON')).toBe('CON_');
    expect(sanitizeAssetFilename('hero:banner?.png')).toBe('hero banner.png');

    const projects = new Map<string, Pick<ProjectEntity, 'id' | 'name'>>([
      ['p1', { id: 'p1', name: 'LogyxCode' }],
    ]);
    const folders = new Map<string, Pick<FolderEntity, 'id' | 'name' | 'parentId'>>([
      ['f1', { id: 'f1', name: 'Architecture', parentId: null }],
      ['f2', { id: 'f2', name: 'Specs', parentId: 'f1' }],
      ['fc1', { id: 'fc1', name: 'CycleA', parentId: 'fc2' }],
      ['fc2', { id: 'fc2', name: 'CycleB', parentId: 'fc1' }],
    ]);

    expect(
      buildDocumentMirrorPath(
        { name: 'Overview', projectId: 'p1', folderId: 'f2' },
        projects,
        folders,
      ),
    ).toEqual({
      relativeDir: 'LogyxCode/Architecture/Specs',
      fileStem: 'Overview',
    });

    expect(
      buildDocumentMirrorPath(
        { name: 'Safe', projectId: 'p1', folderId: 'fc1' },
        projects,
        folders,
      ),
    ).toEqual({
      relativeDir: 'LogyxCode/CycleB/CycleA',
      fileStem: 'Safe',
    });
  });

  it('configures, checks status, exports docs, scans, and deletes notes via IPC', async () => {
    const invoke = jest.fn<TauriIpcTransport['invoke']>(async (cmd) => {
      if (cmd === 'vault_configure' || cmd === 'vault_status') {
        return { vaultDir: '/vault', watching: true };
      }
      if (cmd === 'vault_write_note') {
        return { relativePath: 'architecture-note--doc_1.md' };
      }
      if (cmd === 'vault_delete_note') {
        return { deleted: true };
      }
      if (cmd === 'vault_scan_notes') {
        return [
          {
            docId: 'doc_1',
            projectId: 'local_proj',
            folderId: 'local_folder',
            title: 'Architecture Note',
            markdown: '# Hello Vault',
            relativePath: 'architecture-note--doc_1.md',
            updatedAt: '2026-12-25T12:00:00.000Z',
          },
        ];
      }
      throw new Error(`Unexpected IPC cmd: ${cmd}`);
    });

    const docs = [
      makeDoc(),
      makeDoc({
        id: 'doc_2',
        name: 'Block Only',
        rawContent: null,
        content: [
          {
            id: 'b1',
            type: 'heading',
            props: { level: 2 },
            content: [{ type: 'text', text: 'From Blocks' }],
            children: [],
          },
        ],
      }),
    ];

    const kernel = {
      executeQuery: jest.fn(async () => docs),
      executeCommand: jest.fn(async () => ({})),
    } as unknown as LogyxKernel;

    const bridge = new DesktopVaultBridge({
      transport: { invoke, listen: jest.fn(async () => () => undefined) },
      kernel,
      getActor: () => actor,
      defaultProjectId: 'local_proj',
    });

    expect(await bridge.configure('/vault')).toEqual({
      vaultDir: '/vault',
      watching: true,
    });
    expect(await bridge.status()).toEqual({
      vaultDir: '/vault',
      watching: true,
    });

    const count = await bridge.exportAllDocuments('local_ws', 'local_proj');
    expect(count).toBe(2);
    expect(invoke).toHaveBeenCalledWith(
      'vault_write_note',
      expect.objectContaining({
        docId: 'doc_2',
        markdown: '## From Blocks',
      }),
    );

    const notes = await bridge.scanNotes();
    expect(notes).toHaveLength(1);
    expect(await bridge.deleteNote('doc_1')).toEqual({ deleted: true });
  });

  it('mirrors hierarchical notes and assets, disambiguates duplicate asset filenames, and prunes stale items', async () => {
    const projects: ProjectEntity[] = [
      {
        id: 'proj_1',
        name: 'LogyxCode',
        organizationId: 'local_ws',
        ownerId: 'local_owner',
        description: null,
        icon: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      } as ProjectEntity,
    ];
    const folders: FolderEntity[] = [
      {
        id: 'f_root',
        name: 'Docs',
        projectId: 'proj_1',
        parentId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      } as FolderEntity,
      {
        id: 'f_sub',
        name: 'Design',
        projectId: 'proj_1',
        parentId: 'f_root',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      } as FolderEntity,
    ];
    const docs = [
      makeDoc({ id: 'doc_1', projectId: 'proj_1', folderId: 'f_sub', name: 'UI Guide' }),
    ];
    const uploads: UploadEntity[] = [
      {
        id: 'upl_aaaaaa',
        filename: 'shot.png',
        url: 'logyx-blob://attachments/u1/a.png',
        mimeType: 'image/png',
        size: 10,
        key: 'u1/a.png',
        context: 'DOCUMENT_ATTACHMENT',
        type: 'IMAGE',
        userId: 'local_owner',
        projectId: 'proj_1',
        documentId: null,
        folderId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      } as UploadEntity,
      {
        id: 'upl_bbbbbb',
        filename: 'shot.png',
        url: 'logyx-blob://attachments/u1/b.png',
        mimeType: 'image/png',
        size: 10,
        key: 'u1/b.png',
        context: 'DOCUMENT_ATTACHMENT',
        type: 'IMAGE',
        userId: 'local_owner',
        projectId: 'proj_1',
        documentId: null,
        folderId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      } as UploadEntity,
      {
        id: 'upl_remote',
        filename: 'missing.png',
        url: 'logyx-blob://attachments/u1/missing.png',
        mimeType: 'image/png',
        size: 10,
        key: 'u1/missing.png',
        context: 'DOCUMENT_ATTACHMENT',
        type: 'IMAGE',
        userId: 'local_owner',
        projectId: 'proj_1',
        documentId: null,
        folderId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      } as UploadEntity,
    ];

    const invoke = jest.fn<TauriIpcTransport['invoke']>(async (cmd, args) => {
      if (cmd === 'vault_status') {
        return { vaultDir: '/workspace', watching: true };
      }
      if (cmd === 'vault_write_note') {
        return {
          relativePath: `${String(args?.relativeDir)}/${String(args?.fileStem)}.md`,
        };
      }
      if (cmd === 'vault_mirror_asset') {
        if (args?.key === 'u1/missing.png') {
          throw new Error('Blob not found');
        }
        return { relativePath: String(args?.relativePath), bytes: 10, skipped: false };
      }
      if (cmd === 'vault_prune_stale') {
        return { removedNotes: 1, removedAssets: 2 };
      }
      throw new Error(`Unexpected cmd: ${cmd}`);
    });

    const kernel = {
      executeQuery: jest.fn(async (name: string) => {
        if (name === 'projects.listMine') return projects;
        if (name === 'folders.listByProject') return folders;
        if (name === 'uploads.projectAttachments') return uploads;
        if (name === 'documents.list') return docs;
        return [];
      }),
      executeCommand: jest.fn(async () => ({})),
    } as unknown as LogyxKernel;

    const bridge = new DesktopVaultBridge({
      transport: { invoke, listen: jest.fn(async () => () => undefined) },
      kernel,
      getActor: () => actor,
      defaultProjectId: 'proj_1',
      workspaceId: 'local_ws',
    });

    const summary = await bridge.syncWorkspaceMirror('local_ws');
    expect(summary).toEqual({
      notesMirrored: 1,
      assetsMirrored: 2,
      removedNotes: 1,
      removedAssets: 2,
    });
    expect(invoke).toHaveBeenCalledWith(
      'vault_write_note',
      expect.objectContaining({
        docId: 'doc_1',
        relativeDir: 'LogyxCode/Docs/Design',
        fileStem: 'UI Guide',
      }),
    );
    expect(invoke).toHaveBeenCalledWith(
      'vault_mirror_asset',
      expect.objectContaining({
        key: 'u1/a.png',
        relativePath: 'LogyxCode/assets/shot.png',
      }),
    );
    expect(invoke).toHaveBeenCalledWith(
      'vault_mirror_asset',
      expect.objectContaining({
        key: 'u1/b.png',
        relativePath: 'LogyxCode/assets/shot-bbbbbb.png',
      }),
    );
    expect(invoke).toHaveBeenCalledWith('vault_prune_stale', {
      keepRelativePaths: [
        'LogyxCode/Docs/Design/UI Guide.md',
        'LogyxCode/assets/shot.png',
        'LogyxCode/assets/shot-bbbbbb.png',
      ],
    });
  });

  it('syncs vault:file-changed events, imports untagged notes with folders, skips no-ops, and handles deletes', async () => {
    let listener:
      | ((envelope: TauriEventEnvelope<VaultFileChangedEvent>) => void)
      | null = null;
    const unlistenSpy = jest.fn();

    const invoke = jest.fn<TauriIpcTransport['invoke']>(async (cmd) => {
      if (cmd === 'vault_write_note') {
        return { relativePath: 'LogyxCode/NewFolder/Untagged.md' };
      }
      return {};
    });

    const transport: TauriIpcTransport = {
      invoke,
      listen: jest.fn(async (_event, handler) => {
        listener = handler as typeof listener;
        return unlistenSpy;
      }),
    };

    const existingDocs = new Map<string, DocumentEntity>([
      ['doc_1', makeDoc({ id: 'doc_1', projectId: 'local_proj', folderId: null })],
      [
        'doc_same',
        makeDoc({
          id: 'doc_same',
          name: 'Unchanged',
          rawContent: 'Same body',
          folderId: null,
        }),
      ],
    ]);
    const executeCommand = jest.fn(async (name: string, input: Record<string, unknown>) => {
      if (name === 'folders.create') {
        return {
          id: 'folder_created_1',
          name: input.name,
          projectId: input.projectId,
          parentId: input.parentId ?? null,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        };
      }
      if (name === 'documents.create') {
        return makeDoc({
          id: 'doc_imported_1',
          name: String(input.name),
          projectId: String(input.projectId),
          folderId: (input.folderId as string | null) ?? null,
          rawContent: String(input.rawContent ?? ''),
        });
      }
      return {};
    });
    const kernel = {
      executeQuery: jest.fn(async (name: string, input: { id?: string }) => {
        if (name === 'documents.findOne') {
          const doc = existingDocs.get(String(input.id));
          if (!doc) throw new NotFoundError('missing');
          return doc;
        }
        if (name === 'projects.listMine') {
          return [
            {
              id: 'local_proj',
              name: 'LogyxCode',
              organizationId: 'local_ws',
              deletedAt: null,
            },
          ];
        }
        if (name === 'folders.listByProject') {
          return [];
        }
        return [];
      }),
      executeCommand,
    } as unknown as LogyxKernel;

    const observed: VaultFileChangedEvent[] = [];
    const bridge = new DesktopVaultBridge({
      transport,
      kernel,
      getActor: () => actor,
      defaultProjectId: 'local_proj',
      workspaceId: 'local_ws',
      onEvent: (event) => observed.push(event),
    });

    await bridge.startWatching();
    expect(listener).not.toBeNull();

    listener!({
      payload: {
        path: '/vault/updated--doc_1.md',
        relativePath: 'updated--doc_1.md',
        kind: 'upsert',
        docId: 'doc_1',
        projectId: 'local_proj',
        folderId: null,
        title: 'Updated Title',
        markdown: '# Updated',
      },
    });
    listener!({
      payload: {
        path: '/vault/unchanged--doc_same.md',
        relativePath: 'unchanged--doc_same.md',
        kind: 'upsert',
        docId: 'doc_same',
        projectId: 'local_proj',
        folderId: null,
        title: 'Unchanged',
        markdown: 'Same body',
      },
    });
    listener!({
      payload: {
        path: '/vault/new--doc_new.md',
        relativePath: 'new--doc_new.md',
        kind: 'upsert',
        docId: 'doc_new',
        projectId: 'local_proj',
        folderId: 'f_1',
        title: 'New Note',
        markdown: 'Body line',
      },
    });
    listener!({
      payload: {
        path: '/vault/deleted--doc_1.md',
        relativePath: 'deleted--doc_1.md',
        kind: 'delete',
        docId: 'doc_1',
        projectId: null,
        folderId: null,
        title: null,
        markdown: null,
      },
    });
    listener!({
      payload: {
        path: '/vault/missing--doc_missing.md',
        relativePath: 'missing--doc_missing.md',
        kind: 'delete',
        docId: 'doc_missing',
        projectId: null,
        folderId: null,
        title: null,
        markdown: null,
      },
    });
    listener!({
      payload: {
        path: '/vault/LogyxCode/NewFolder/Untagged.md',
        relativePath: 'LogyxCode/NewFolder/Untagged.md',
        kind: 'upsert',
        docId: null,
        projectId: null,
        folderId: null,
        title: 'Untagged',
        markdown: 'Dropped in Finder',
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 60));

    expect(observed).toHaveLength(6);
    expect(executeCommand).toHaveBeenCalledWith(
      'documents.update',
      expect.objectContaining({
        id: 'doc_1',
        name: 'Updated Title',
        rawContent: '# Updated',
      }),
      actor,
    );
    expect(executeCommand).not.toHaveBeenCalledWith(
      'documents.update',
      expect.objectContaining({ id: 'doc_same' }),
      actor,
    );
    expect(executeCommand).toHaveBeenCalledWith(
      'documents.create',
      expect.objectContaining({
        name: 'New Note',
        projectId: 'local_proj',
        folderId: 'f_1',
        rawContent: 'Body line',
      }),
      actor,
    );
    expect(executeCommand).toHaveBeenCalledWith(
      'documents.softDelete',
      { id: 'doc_1' },
      actor,
    );
    expect(executeCommand).toHaveBeenCalledWith(
      'folders.create',
      {
        name: 'NewFolder',
        projectId: 'local_proj',
        parentId: null,
      },
      actor,
    );
    expect(executeCommand).toHaveBeenCalledWith(
      'documents.create',
      expect.objectContaining({
        name: 'Untagged',
        projectId: 'local_proj',
        folderId: 'folder_created_1',
        rawContent: 'Dropped in Finder',
      }),
      actor,
    );
    expect(invoke).toHaveBeenCalledWith(
      'vault_write_note',
      expect.objectContaining({
        docId: 'doc_imported_1',
        relativeDir: 'LogyxCode/NewFolder',
        fileStem: 'Untagged',
      }),
    );

    bridge.stopWatching();
    expect(unlistenSpy).toHaveBeenCalledTimes(1);
  });

  it('debounces scheduleWorkspaceMirror only when auto-mirror is enabled', async () => {
    const invoke = jest.fn<TauriIpcTransport['invoke']>(async (cmd) => {
      if (cmd === 'vault_status') return { vaultDir: '/ws', watching: true };
      if (cmd === 'vault_prune_stale') return { removedNotes: 0, removedAssets: 0 };
      return {};
    });
    const kernel = {
      executeQuery: jest.fn(async () => []),
      executeCommand: jest.fn(async () => ({})),
    } as unknown as LogyxKernel;

    const bridge = new DesktopVaultBridge({
      transport: { invoke, listen: jest.fn(async () => () => undefined) },
      kernel,
      getActor: () => actor,
      defaultProjectId: 'p1',
      mirrorDebounceMs: 25,
    });

    bridge.scheduleWorkspaceMirror('local_ws');
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(invoke).not.toHaveBeenCalled();

    bridge.setAutoMirrorEnabled(true);
    bridge.scheduleWorkspaceMirror('local_ws');
    bridge.scheduleWorkspaceMirror('local_ws');
    bridge.scheduleWorkspaceMirror('local_ws');
    await new Promise((resolve) => setTimeout(resolve, 70));

    expect(
      invoke.mock.calls.filter(([cmd]) => cmd === 'vault_prune_stale'),
    ).toHaveLength(1);
  });

  it('exports only changed document(s) via scheduleDocumentMirror and emits local-data-changed on inbound edits', async () => {
    const invoke = jest.fn<TauriIpcTransport['invoke']>(async (cmd) => {
      if (cmd === 'vault_status') return { vaultDir: '/ws', watching: true };
      if (cmd === 'vault_write_note') return { relativePath: 'Proj/DocA.md' };
      return {};
    });
    const published: Array<{ event: string; payload: unknown }> = [];
    const events = {
      publish: jest.fn(async (event: string, payload: unknown) => {
        published.push({ event, payload });
      }),
      subscribe: jest.fn(() => () => undefined),
    };
    let capturedListener: ((env: { payload: unknown }) => void) | null = null;
    const kernel = {
      executeQuery: jest.fn(async (name: string, input: { id?: string }) => {
        if (name === 'projects.listMine') {
          return [{ id: 'p1', name: 'Proj', deletedAt: null }];
        }
        if (name === 'folders.listByProject') {
          return [];
        }
        if (name === 'documents.findOne') {
          return {
            id: input.id,
            name: 'DocA',
            projectId: 'p1',
            folderId: null,
            rawContent: '# Updated',
            content: [],
            updatedAt: new Date('2026-12-25T12:00:00.000Z'),
            deletedAt: null,
          };
        }
        return [];
      }),
      executeCommand: jest.fn(async () => ({})),
    } as unknown as LogyxKernel;

    const bridge = new DesktopVaultBridge({
      transport: {
        invoke,
        listen: jest.fn(async (_event, handler) => {
          capturedListener = handler as (env: { payload: unknown }) => void;
          return () => undefined;
        }),
      },
      kernel,
      getActor: () => actor,
      defaultProjectId: 'p1',
      workspaceId: 'local_ws',
      singleDocMirrorDebounceMs: 20,
      events,
    });

    bridge.setAutoMirrorEnabled(true);
    bridge.scheduleDocumentMirror('local_ws', 'doc_1');
    bridge.scheduleDocumentMirror('local_ws', 'doc_1');
    await new Promise((resolve) => setTimeout(resolve, 60));

    expect(
      invoke.mock.calls.filter(([cmd]) => cmd === 'vault_write_note'),
    ).toHaveLength(1);
    expect(
      invoke.mock.calls.filter(([cmd]) => cmd === 'vault_prune_stale'),
    ).toHaveLength(0);

    await bridge.startWatching();
    capturedListener?.({
      payload: {
        kind: 'upsert',
        relativePath: 'Proj/DocA.md',
        docId: 'doc_1',
        title: 'DocA',
        markdown: '# Edited in Finder',
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(published).toContainEqual({
      event: 'desktop:local-data-changed',
      payload: {
        source: 'vault',
        workspaceId: 'local_ws',
        operation: 'upsert',
      },
    });
    bridge.stopWatching();
  });
});
