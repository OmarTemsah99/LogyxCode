import { PlainMarkdownFormatAdapter } from '@logyx/adapters-infra/doc-format/plain-markdown';
import {
  NotFoundError,
  type ActorContext,
  type DocumentEntity,
  type DocumentFormatPort,
  type LogyxKernel,
} from '@logyx/core';
import type {
  TauriIpcTransport,
  TauriUnlistenFn,
  VaultDeleteNoteResult,
  VaultFileChangedEvent,
  VaultScannedNote,
  VaultStatus,
  VaultWriteNoteResult,
} from './tauri-ipc.js';

export const VAULT_FILE_CHANGED_EVENT = 'vault:file-changed';

export interface DesktopVaultBridgeOptions {
  readonly transport: TauriIpcTransport;
  readonly kernel: LogyxKernel;
  readonly getActor: () => ActorContext;
  readonly defaultProjectId: string;
  readonly docFormat?: DocumentFormatPort;
  readonly onEvent?: (event: VaultFileChangedEvent) => void;
}

function asObject(value: unknown, command: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${command} IPC command returned an invalid object`);
  }
  return value as Record<string, unknown>;
}

function parseVaultStatus(raw: unknown, command: string): VaultStatus {
  const rec = asObject(raw, command);
  return {
    vaultDir: typeof rec.vaultDir === 'string' ? rec.vaultDir : null,
    watching: rec.watching === true,
  };
}

async function extractMarkdown(
  doc: DocumentEntity,
  docFormat: DocumentFormatPort,
): Promise<string> {
  if (typeof doc.rawContent === 'string' && doc.rawContent.length > 0) {
    return doc.rawContent;
  }
  if (Array.isArray(doc.content)) {
    return docFormat.blocksToMarkdown(doc.content);
  }
  return '';
}

async function findExistingDocument(
  kernel: LogyxKernel,
  docId: string,
  actor: ActorContext,
): Promise<DocumentEntity | null> {
  try {
    return await kernel.executeQuery<DocumentEntity | null>(
      'documents.findOne',
      { id: docId },
      actor,
    );
  } catch (error) {
    if (error instanceof NotFoundError) {
      return null;
    }
    throw error;
  }
}

async function applyVaultFileEvent(
  options: DesktopVaultBridgeOptions,
  docFormat: DocumentFormatPort,
  event: VaultFileChangedEvent,
): Promise<void> {
  const actor = options.getActor();
  if (!event.docId) {
    return;
  }

  if (event.kind === 'delete') {
    const existing = await findExistingDocument(options.kernel, event.docId, actor);
    if (!existing) {
      return;
    }
    await options.kernel.executeCommand(
      'documents.softDelete',
      { id: event.docId },
      actor,
    );
    return;
  }

  const markdown = event.markdown ?? '';
  const blocks = await docFormat.markdownToBlocks(markdown);
  const existing = await findExistingDocument(options.kernel, event.docId, actor);
  if (existing) {
    await options.kernel.executeCommand(
      'documents.update',
      {
        id: event.docId,
        name: event.title ?? existing.name,
        rawContent: markdown,
        content: blocks,
      },
      actor,
    );
    return;
  }

  await options.kernel.executeCommand(
    'documents.create',
    {
      name: event.title ?? 'Untitled Vault Note',
      projectId: event.projectId ?? options.defaultProjectId,
      folderId: event.folderId ?? null,
      rawContent: markdown,
      content: blocks,
    },
    actor,
  );
}

export class DesktopVaultBridge {
  private readonly docFormat: DocumentFormatPort;
  private unlisten: TauriUnlistenFn | null = null;

  constructor(private readonly options: DesktopVaultBridgeOptions) {
    this.docFormat = options.docFormat ?? new PlainMarkdownFormatAdapter();
  }

  public async configure(vaultDir: string | null): Promise<VaultStatus> {
    const raw = await this.options.transport.invoke('vault_configure', {
      vaultDir,
    });
    return parseVaultStatus(raw, 'vault_configure');
  }

  public async status(): Promise<VaultStatus> {
    const raw = await this.options.transport.invoke('vault_status');
    return parseVaultStatus(raw, 'vault_status');
  }

  public async exportDocument(doc: DocumentEntity): Promise<VaultWriteNoteResult> {
    const markdown = await extractMarkdown(doc, this.docFormat);
    const raw = await this.options.transport.invoke('vault_write_note', {
      docId: doc.id,
      projectId: doc.projectId,
      folderId: doc.folderId ?? null,
      title: doc.name,
      markdown,
      updatedAt: doc.updatedAt.toISOString(),
    });
    const rec = asObject(raw, 'vault_write_note');
    return {
      relativePath: typeof rec.relativePath === 'string' ? rec.relativePath : '',
    };
  }

  public async exportAllDocuments(
    workspaceId: string,
    projectId?: string,
  ): Promise<number> {
    const docs = await this.options.kernel.executeQuery<DocumentEntity[]>(
      'documents.list',
      {
        workspaceId,
        ...(projectId ? { projectId } : {}),
        includeContent: true,
      },
      this.options.getActor(),
    );
    for (const doc of docs) {
      await this.exportDocument(doc);
    }
    return docs.length;
  }

  public async deleteNote(docId: string): Promise<VaultDeleteNoteResult> {
    const raw = await this.options.transport.invoke('vault_delete_note', {
      docId,
    });
    const rec = asObject(raw, 'vault_delete_note');
    return {
      deleted: rec.deleted === true,
    };
  }

  public async scanNotes(): Promise<VaultScannedNote[]> {
    const raw = await this.options.transport.invoke('vault_scan_notes');
    if (!Array.isArray(raw)) {
      throw new Error('vault_scan_notes IPC command must return an array');
    }
    return raw as VaultScannedNote[];
  }

  public async startWatching(): Promise<TauriUnlistenFn> {
    if (this.unlisten) {
      return () => this.stopWatching();
    }
    const dispose = await this.options.transport.listen<VaultFileChangedEvent>(
      VAULT_FILE_CHANGED_EVENT,
      (envelope) => {
        const event = envelope.payload;
        this.options.onEvent?.(event);
        void applyVaultFileEvent(this.options, this.docFormat, event).catch(
          () => undefined,
        );
      },
    );
    this.unlisten = dispose;
    return () => this.stopWatching();
  }

  public stopWatching(): void {
    if (this.unlisten) {
      this.unlisten();
      this.unlisten = null;
    }
  }
}
