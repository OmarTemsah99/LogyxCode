import { describe, expect, it, jest } from '@jest/globals';
import {
  NotFoundError,
  type ActorContext,
  type DocumentEntity,
  type LogyxKernel,
} from '@logyx/core';
import { DesktopVaultBridge } from '../desktop-vault.bridge.js';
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

  it('syncs vault:file-changed events into documents.create, update, and softDelete', async () => {
    let listener:
      | ((envelope: TauriEventEnvelope<VaultFileChangedEvent>) => void)
      | null = null;
    const unlistenSpy = jest.fn();

    const transport: TauriIpcTransport = {
      invoke: jest.fn(async () => ({})),
      listen: jest.fn(async (_event, handler) => {
        listener = handler as typeof listener;
        return unlistenSpy;
      }),
    };

    const existingDocs = new Map<string, DocumentEntity>([['doc_1', makeDoc()]]);
    const executeCommand = jest.fn(async () => ({}));
    const kernel = {
      executeQuery: jest.fn(async (_name: string, input: { id: string }) => {
        const doc = existingDocs.get(input.id);
        if (!doc) {
          throw new NotFoundError('missing');
        }
        return doc;
      }),
      executeCommand,
    } as unknown as LogyxKernel;

    const observed: VaultFileChangedEvent[] = [];
    const bridge = new DesktopVaultBridge({
      transport,
      kernel,
      getActor: () => actor,
      defaultProjectId: 'local_proj',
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
        path: '/vault/untagged.md',
        relativePath: 'untagged.md',
        kind: 'upsert',
        docId: null,
        projectId: null,
        folderId: null,
        title: 'Untagged',
        markdown: 'Ignored',
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 40));

    expect(observed).toHaveLength(5);
    expect(executeCommand).toHaveBeenCalledWith(
      'documents.update',
      expect.objectContaining({
        id: 'doc_1',
        name: 'Updated Title',
        rawContent: '# Updated',
      }),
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

    bridge.stopWatching();
    expect(unlistenSpy).toHaveBeenCalledTimes(1);
  });
});
