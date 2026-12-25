import { PlainMarkdownFormatAdapter } from '@logyx/adapters-infra/doc-format/plain-markdown';
import {
  NotFoundError,
  type ActorContext,
  type DocumentEntity,
  type DocumentFormatPort,
  type EventBusPort,
  type FolderEntity,
  type LoggerPort,
  type LogyxKernel,
  type ProjectEntity,
  type UploadEntity,
} from '@logyx/core';
import { parseLogyxBlobUrl } from './desktop-blob-sync.js';
import type {
  TauriIpcTransport,
  TauriUnlistenFn,
  VaultDeleteNoteResult,
  VaultFileChangedEvent,
  VaultMirrorAssetResult,
  VaultPruneResult,
  VaultScannedNote,
  VaultStatus,
  VaultWriteNoteResult,
} from './tauri-ipc.js';

export const VAULT_FILE_CHANGED_EVENT = 'vault:file-changed';
const DEFAULT_MIRROR_DEBOUNCE_MS = 1500;
const DEFAULT_SINGLE_DOC_MIRROR_DEBOUNCE_MS = 500;
const LOCAL_DATA_CHANGED_EVENT = 'desktop:local-data-changed';
const MAX_SEGMENT_LEN = 96;
const WINDOWS_RESERVED_NAMES = new Set([
  'CON',
  'PRN',
  'AUX',
  'NUL',
  'COM1',
  'COM2',
  'COM3',
  'COM4',
  'COM5',
  'COM6',
  'COM7',
  'COM8',
  'COM9',
  'LPT1',
  'LPT2',
  'LPT3',
  'LPT4',
  'LPT5',
  'LPT6',
  'LPT7',
  'LPT8',
  'LPT9',
]);

export interface DocumentMirrorLocation {
  readonly relativeDir?: string | null;
  readonly fileStem?: string | null;
}

export interface WorkspaceMirrorSummary {
  readonly notesMirrored: number;
  readonly assetsMirrored: number;
  readonly removedNotes: number;
  readonly removedAssets: number;
}

export interface DesktopVaultBridgeOptions {
  readonly transport: TauriIpcTransport;
  readonly kernel: LogyxKernel;
  readonly getActor: () => ActorContext;
  readonly defaultProjectId: string;
  readonly workspaceId?: string;
  readonly mirrorDebounceMs?: number;
  readonly singleDocMirrorDebounceMs?: number;
  readonly events?: EventBusPort;
  readonly logger?: LoggerPort;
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

export function sanitizeMirrorSegment(raw: string): string {
  let cleaned = '';
  let lastSpace = false;
  for (const ch of raw) {
    const code = ch.charCodeAt(0);
    const invalid =
      code < 0x20 ||
      code === 0x7f ||
      ch === '/' ||
      ch === '\\' ||
      ch === ':' ||
      ch === '*' ||
      ch === '?' ||
      ch === '"' ||
      ch === '<' ||
      ch === '>' ||
      ch === '|';
    if (invalid || /\s/.test(ch)) {
      if (cleaned.length > 0 && !lastSpace) {
        cleaned += ' ';
        lastSpace = true;
      }
      continue;
    }
    cleaned += ch;
    lastSpace = false;
  }

  const trimmed = cleaned.replace(/^[.\s]+|[.\s]+$/g, '');
  if (!trimmed || trimmed === '.' || trimmed === '..' || raw.trim().toLowerCase() === '.logyx') {
    return 'Untitled';
  }
  const capped = trimmed.slice(0, MAX_SEGMENT_LEN).replace(/[.\s]+$/g, '');
  if (!capped) {
    return 'Untitled';
  }
  const stemUpper = (capped.split('.')[0] ?? capped).toUpperCase();
  return WINDOWS_RESERVED_NAMES.has(stemUpper) ? `${capped}_` : capped;
}

export function sanitizeAssetFilename(raw: string): string {
  const lastDot = raw.lastIndexOf('.');
  if (lastDot > 0 && lastDot < raw.length - 1) {
    const stem = raw.slice(0, lastDot);
    const ext = raw
      .slice(lastDot + 1)
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 16);
    if (ext.length > 0) {
      return `${sanitizeMirrorSegment(stem)}.${ext}`;
    }
  }
  return sanitizeMirrorSegment(raw);
}

function appendUniqueSuffix(filename: string, id: string): string {
  const suffix = `-${id.slice(-6)}`;
  const lastDot = filename.lastIndexOf('.');
  if (lastDot > 0 && lastDot < filename.length - 1) {
    return `${filename.slice(0, lastDot)}${suffix}${filename.slice(lastDot)}`;
  }
  return `${filename}${suffix}`;
}

export function buildDocumentMirrorPath(
  doc: Pick<DocumentEntity, 'name' | 'projectId' | 'folderId'>,
  projectsById: ReadonlyMap<string, Pick<ProjectEntity, 'id' | 'name'>>,
  foldersById: ReadonlyMap<string, Pick<FolderEntity, 'id' | 'name' | 'parentId'>>,
): { relativeDir: string; fileStem: string } {
  const project = projectsById.get(doc.projectId);
  const segments: string[] = [sanitizeMirrorSegment(project?.name ?? doc.projectId)];

  const folderSegments: string[] = [];
  const visited = new Set<string>();
  let currentFolderId = doc.folderId ?? null;
  while (currentFolderId && !visited.has(currentFolderId)) {
    visited.add(currentFolderId);
    const folder = foldersById.get(currentFolderId);
    if (!folder) {
      break;
    }
    folderSegments.push(sanitizeMirrorSegment(folder.name));
    currentFolderId = folder.parentId ?? null;
  }
  folderSegments.reverse();
  segments.push(...folderSegments);

  return {
    relativeDir: segments.join('/'),
    fileStem: sanitizeMirrorSegment(doc.name || 'Untitled'),
  };
}

function deriveTitleAndStemFromRelativePath(relativePath: string): {
  title: string;
  fileStem: string;
  dirParts: string[];
} {
  const parts = relativePath.split('/').filter(Boolean);
  const filename = parts[parts.length - 1] ?? 'Untitled.md';
  const withoutExt = filename.replace(/\.md$/i, '');
  const title = withoutExt.trim() || 'Untitled';
  return {
    title,
    fileStem: sanitizeMirrorSegment(title),
    dirParts: parts.slice(0, -1),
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

async function listActiveProjects(
  kernel: LogyxKernel,
  workspaceId: string,
  actor: ActorContext,
): Promise<ProjectEntity[]> {
  try {
    const projects = await kernel.executeQuery<ProjectEntity[]>(
      'projects.listMine',
      { workspaceId },
      actor,
    );
    return projects.filter((proj) => proj.deletedAt === null);
  } catch {
    return [];
  }
}

async function listActiveFoldersByProject(
  kernel: LogyxKernel,
  projectId: string,
  actor: ActorContext,
): Promise<FolderEntity[]> {
  try {
    const folders = await kernel.executeQuery<FolderEntity[]>(
      'folders.listByProject',
      { projectId },
      actor,
    );
    return folders.filter((folder) => folder.deletedAt === null);
  } catch {
    return [];
  }
}

async function listActiveProjectUploads(
  kernel: LogyxKernel,
  projectId: string,
  actor: ActorContext,
): Promise<UploadEntity[]> {
  try {
    const uploads = await kernel.executeQuery<UploadEntity[]>(
      'uploads.projectAttachments',
      { projectId },
      actor,
    );
    return uploads.filter((upload) => upload.deletedAt === null);
  } catch {
    return [];
  }
}

async function resolveOrCreateNestedFolderId(
  kernel: LogyxKernel,
  projectId: string,
  folderSegments: readonly string[],
  actor: ActorContext,
  createMissing: boolean,
): Promise<string | null> {
  if (folderSegments.length === 0) {
    return null;
  }
  const existingFolders = await listActiveFoldersByProject(
    kernel,
    projectId,
    actor,
  );
  let parentId: string | null = null;
  for (const segment of folderSegments) {
    const targetKey = sanitizeMirrorSegment(segment).toLowerCase();
    const match = existingFolders.find(
      (folder) =>
        (folder.parentId ?? null) === parentId &&
        sanitizeMirrorSegment(folder.name).toLowerCase() === targetKey,
    );
    if (match) {
      parentId = match.id;
      continue;
    }
    if (!createMissing) {
      return null;
    }
    const created: FolderEntity = await kernel.executeCommand<FolderEntity>(
      'folders.create',
      {
        name: sanitizeMirrorSegment(segment),
        projectId,
        parentId,
      },
      actor,
    );
    existingFolders.push(created);
    parentId = created.id;
  }
  return parentId;
}

async function resolvePathLocation(
  options: DesktopVaultBridgeOptions,
  relativePath: string,
  actor: ActorContext,
  createMissingFolders: boolean,
): Promise<{ projectId: string; folderId: string | null; dirParts: string[] }> {
  const { dirParts } = deriveTitleAndStemFromRelativePath(relativePath);
  const workspaceId = options.workspaceId ?? actor.activeOrganizationId ?? '';
  let projectId = options.defaultProjectId;
  let folderSegments = dirParts;

  if (workspaceId && dirParts.length > 0) {
    const projects = await listActiveProjects(options.kernel, workspaceId, actor);
    const firstKey = sanitizeMirrorSegment(dirParts[0] ?? '').toLowerCase();
    const matchedProject = projects.find(
      (proj) => sanitizeMirrorSegment(proj.name).toLowerCase() === firstKey,
    );
    if (matchedProject) {
      projectId = matchedProject.id;
      folderSegments = dirParts.slice(1);
    }
  }

  const folderId = await resolveOrCreateNestedFolderId(
    options.kernel,
    projectId,
    folderSegments,
    actor,
    createMissingFolders,
  );

  return { projectId, folderId, dirParts };
}

export class DesktopVaultBridge {
  private readonly docFormat: DocumentFormatPort;
  private readonly mirrorDebounceMs: number;
  private readonly singleDocMirrorDebounceMs: number;
  private unlisten: TauriUnlistenFn | null = null;
  private autoMirrorEnabled = false;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private singleDocTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingDocIds = new Set<string>();
  private pendingDocWorkspaceId: string | null = null;
  private pendingWorkspaceId: string | null = null;
  private inflightMirror: Promise<WorkspaceMirrorSummary> | null = null;
  private mirrorDirty = false;
  private inboundDepth = 0;

  constructor(private readonly options: DesktopVaultBridgeOptions) {
    this.docFormat = options.docFormat ?? new PlainMarkdownFormatAdapter();
    this.mirrorDebounceMs =
      options.mirrorDebounceMs ?? DEFAULT_MIRROR_DEBOUNCE_MS;
    this.singleDocMirrorDebounceMs =
      options.singleDocMirrorDebounceMs ?? DEFAULT_SINGLE_DOC_MIRROR_DEBOUNCE_MS;
  }

  public setAutoMirrorEnabled(enabled: boolean): void {
    this.autoMirrorEnabled = enabled;
    if (!enabled) {
      this.clearDebounceTimer();
      this.clearSingleDocTimer();
      this.pendingDocIds.clear();
      this.pendingDocWorkspaceId = null;
      this.pendingWorkspaceId = null;
      this.mirrorDirty = false;
    }
  }

  public isAutoMirrorEnabled(): boolean {
    return this.autoMirrorEnabled;
  }

  public scheduleDocumentMirror(workspaceId: string, docId: string): void {
    if (!this.autoMirrorEnabled || this.inboundDepth > 0 || !workspaceId || !docId) {
      return;
    }
    if (this.debounceTimer !== null || this.inflightMirror) {
      return;
    }
    this.pendingDocWorkspaceId = workspaceId;
    this.pendingDocIds.add(docId);
    this.clearSingleDocTimer();
    this.singleDocTimer = setTimeout(() => {
      this.singleDocTimer = null;
      const targetWs = this.pendingDocWorkspaceId;
      const docIds = Array.from(this.pendingDocIds);
      this.pendingDocWorkspaceId = null;
      this.pendingDocIds.clear();
      if (!targetWs || docIds.length === 0 || !this.autoMirrorEnabled) {
        return;
      }
      if (this.debounceTimer !== null || this.inflightMirror) {
        return;
      }
      void this.mirrorDocumentsById(targetWs, docIds).catch((error: unknown) => {
        this.options.logger?.warn?.('Single-document mirror sync failed', {
          error: error instanceof Error ? error.message : String(error),
        });
      });
    }, this.singleDocMirrorDebounceMs);
  }

  public scheduleWorkspaceMirror(workspaceId: string): void {
    if (!this.autoMirrorEnabled || this.inboundDepth > 0 || !workspaceId) {
      return;
    }
    this.clearSingleDocTimer();
    this.pendingDocIds.clear();
    this.pendingDocWorkspaceId = null;
    this.pendingWorkspaceId = workspaceId;
    if (this.inflightMirror) {
      this.mirrorDirty = true;
      return;
    }
    this.clearDebounceTimer();
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      const targetWs = this.pendingWorkspaceId;
      this.pendingWorkspaceId = null;
      if (!targetWs || !this.autoMirrorEnabled) {
        return;
      }
      void this.syncWorkspaceMirror(targetWs).catch((error: unknown) => {
        this.options.logger?.warn?.('Workspace mirror sync failed', {
          error: error instanceof Error ? error.message : String(error),
        });
      });
    }, this.mirrorDebounceMs);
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

  public async exportDocument(
    doc: DocumentEntity,
    location?: DocumentMirrorLocation,
  ): Promise<VaultWriteNoteResult> {
    const markdown = await extractMarkdown(doc, this.docFormat);
    const args: Record<string, unknown> = {
      docId: doc.id,
      projectId: doc.projectId,
      folderId: doc.folderId ?? null,
      title: doc.name,
      markdown,
      updatedAt: doc.updatedAt.toISOString(),
    };
    if (location?.relativeDir !== undefined) {
      args.relativeDir = location.relativeDir;
    }
    if (location?.fileStem !== undefined) {
      args.fileStem = location.fileStem;
    }
    const raw = await this.options.transport.invoke('vault_write_note', args);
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

  public async syncWorkspaceMirror(
    workspaceId: string,
  ): Promise<WorkspaceMirrorSummary> {
    if (this.inflightMirror) {
      this.mirrorDirty = true;
      this.pendingWorkspaceId = workspaceId;
      return this.inflightMirror;
    }

    const task = this.runWorkspaceMirror(workspaceId).finally(() => {
      this.inflightMirror = null;
      if (this.mirrorDirty && this.autoMirrorEnabled && this.pendingWorkspaceId) {
        const nextWs = this.pendingWorkspaceId;
        this.mirrorDirty = false;
        this.scheduleWorkspaceMirror(nextWs);
      }
    });
    this.inflightMirror = task;
    return task;
  }

  private async runWorkspaceMirror(
    workspaceId: string,
  ): Promise<WorkspaceMirrorSummary> {
    const currentStatus = await this.status();
    if (!currentStatus.vaultDir) {
      return {
        notesMirrored: 0,
        assetsMirrored: 0,
        removedNotes: 0,
        removedAssets: 0,
      };
    }

    const actor = this.options.getActor();
    const projects = await listActiveProjects(this.options.kernel, workspaceId, actor);
    const projectsById = new Map<string, ProjectEntity>(
      projects.map((proj) => [proj.id, proj]),
    );
    const foldersById = new Map<string, FolderEntity>();
    const uploadsByProject = new Map<string, UploadEntity[]>();

    for (const project of projects) {
      const [folders, uploads] = await Promise.all([
        listActiveFoldersByProject(this.options.kernel, project.id, actor),
        listActiveProjectUploads(this.options.kernel, project.id, actor),
      ]);
      for (const folder of folders) {
        foldersById.set(folder.id, folder);
      }
      uploadsByProject.set(project.id, uploads);
    }

    const docs = await this.options.kernel.executeQuery<DocumentEntity[]>(
      'documents.list',
      { workspaceId, includeContent: true },
      actor,
    );
    const activeDocs = docs.filter((doc) => doc.deletedAt === null);

    const keepPaths: string[] = [];
    let notesMirrored = 0;
    for (const doc of activeDocs) {
      const location = buildDocumentMirrorPath(doc, projectsById, foldersById);
      const written = await this.exportDocument(doc, location);
      if (written.relativePath) {
        keepPaths.push(written.relativePath);
      }
      notesMirrored += 1;
    }

    let assetsMirrored = 0;
    for (const project of projects) {
      const uploads = uploadsByProject.get(project.id) ?? [];
      if (uploads.length === 0) {
        continue;
      }
      const projectSeg = sanitizeMirrorSegment(project.name);
      const usedNames = new Set<string>();
      for (const upload of uploads) {
        const parsedBlob = parseLogyxBlobUrl(upload.url);
        if (!parsedBlob) {
          continue;
        }
        let safeFilename = sanitizeAssetFilename(upload.filename);
        if (usedNames.has(safeFilename.toLowerCase())) {
          safeFilename = appendUniqueSuffix(safeFilename, upload.id);
        }
        usedNames.add(safeFilename.toLowerCase());
        const relativePath = `${projectSeg}/assets/${safeFilename}`;
        try {
          const rawAsset = await this.options.transport.invoke(
            'vault_mirror_asset',
            {
              bucket: parsedBlob.bucket,
              key: parsedBlob.key,
              relativePath,
            },
          );
          const rec = asObject(rawAsset, 'vault_mirror_asset') as unknown as VaultMirrorAssetResult;
          keepPaths.push(rec.relativePath || relativePath);
          assetsMirrored += 1;
        } catch (error) {
          this.options.logger?.warn?.('Skipped missing blob during workspace mirror', {
            uploadId: upload.id,
            relativePath,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    }

    const rawPruned = await this.options.transport.invoke('vault_prune_stale', {
      keepRelativePaths: keepPaths,
    });
    const prunedRec = asObject(rawPruned, 'vault_prune_stale') as Partial<VaultPruneResult>;

    return {
      notesMirrored,
      assetsMirrored,
      removedNotes:
        typeof prunedRec.removedNotes === 'number' ? prunedRec.removedNotes : 0,
      removedAssets:
        typeof prunedRec.removedAssets === 'number' ? prunedRec.removedAssets : 0,
    };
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
        void this.applyInboundEvent(event).catch(() => undefined);
      },
    );
    this.unlisten = dispose;
    return () => this.stopWatching();
  }

  public stopWatching(): void {
    this.clearDebounceTimer();
    this.clearSingleDocTimer();
    this.pendingDocIds.clear();
    this.pendingDocWorkspaceId = null;
    if (this.unlisten) {
      this.unlisten();
      this.unlisten = null;
    }
  }

  private clearDebounceTimer(): void {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  private clearSingleDocTimer(): void {
    if (this.singleDocTimer !== null) {
      clearTimeout(this.singleDocTimer);
      this.singleDocTimer = null;
    }
  }

  private async mirrorDocumentsById(
    workspaceId: string,
    docIds: readonly string[],
  ): Promise<void> {
    const currentStatus = await this.status();
    if (!currentStatus.vaultDir) {
      return;
    }
    const actor = this.options.getActor();
    const projects = await listActiveProjects(this.options.kernel, workspaceId, actor);
    const projectsById = new Map<string, ProjectEntity>(
      projects.map((proj) => [proj.id, proj]),
    );
    const foldersByProject = new Map<string, Map<string, FolderEntity>>();

    for (const docId of docIds) {
      const doc = await findExistingDocument(this.options.kernel, docId, actor);
      if (!doc || doc.deletedAt !== null) {
        continue;
      }
      let foldersById = foldersByProject.get(doc.projectId);
      if (!foldersById) {
        const folders = await listActiveFoldersByProject(
          this.options.kernel,
          doc.projectId,
          actor,
        );
        foldersById = new Map(folders.map((folder) => [folder.id, folder]));
        foldersByProject.set(doc.projectId, foldersById);
      }
      const location = buildDocumentMirrorPath(doc, projectsById, foldersById);
      await this.exportDocument(doc, location);
    }
  }

  private emitLocalDataChanged(actor: ActorContext, operation: string): void {
    if (!this.options.events) {
      return;
    }
    const workspaceId = this.options.workspaceId ?? actor.activeOrganizationId ?? '';
    void this.options.events
      .publish(LOCAL_DATA_CHANGED_EVENT, {
        source: 'vault',
        workspaceId,
        operation,
      })
      .catch(() => undefined);
  }

  private async applyInboundEvent(event: VaultFileChangedEvent): Promise<void> {
    const parts = event.relativePath.split('/').filter(Boolean);
    if (parts.some((seg) => seg.startsWith('.') || seg === 'assets')) {
      return;
    }

    this.inboundDepth += 1;
    try {
      const actor = this.options.getActor();

      if (event.kind === 'delete') {
        if (!event.docId) {
          return;
        }
        const existing = await findExistingDocument(
          this.options.kernel,
          event.docId,
          actor,
        );
        if (!existing) {
          return;
        }
        await this.options.kernel.executeCommand(
          'documents.softDelete',
          { id: event.docId },
          actor,
        );
        this.emitLocalDataChanged(actor, event.kind);
        return;
      }

      const markdown = event.markdown ?? '';
      const blocks = await this.docFormat.markdownToBlocks(markdown);

      if (event.docId) {
        const existing = await findExistingDocument(
          this.options.kernel,
          event.docId,
          actor,
        );
        if (existing) {
          const nextTitle = event.title ?? existing.name;
          let nextFolderId = existing.folderId ?? null;
          if (event.relativePath.includes('/')) {
            const loc = await resolvePathLocation(
              this.options,
              event.relativePath,
              actor,
              false,
            );
            if (loc.projectId === existing.projectId && loc.folderId !== null) {
              nextFolderId = loc.folderId;
            }
          }
          if (
            existing.name === nextTitle &&
            (existing.rawContent ?? '') === markdown &&
            (existing.folderId ?? null) === nextFolderId
          ) {
            return;
          }
          await this.options.kernel.executeCommand(
            'documents.update',
            {
              id: event.docId,
              name: nextTitle,
              rawContent: markdown,
              content: blocks,
              ...(nextFolderId !== (existing.folderId ?? null)
                ? { folderId: nextFolderId }
                : {}),
            },
            actor,
          );
          this.emitLocalDataChanged(actor, event.kind);
          return;
        }

        await this.options.kernel.executeCommand(
          'documents.create',
          {
            name: event.title ?? 'Untitled Vault Note',
            projectId: event.projectId ?? this.options.defaultProjectId,
            folderId: event.folderId ?? null,
            rawContent: markdown,
            content: blocks,
          },
          actor,
        );
        this.emitLocalDataChanged(actor, event.kind);
        return;
      }

      // Brand-new untagged Markdown file dropped into the mirrored workspace folder.
      const derived = deriveTitleAndStemFromRelativePath(event.relativePath);
      const loc = await resolvePathLocation(
        this.options,
        event.relativePath,
        actor,
        true,
      );
      const created = await this.options.kernel.executeCommand<DocumentEntity>(
        'documents.create',
        {
          name: event.title ?? derived.title,
          projectId: loc.projectId,
          folderId: loc.folderId,
          rawContent: markdown,
          content: blocks,
        },
        actor,
      );
      if (created && typeof created.id === 'string') {
        await this.exportDocument(created, {
          relativeDir: derived.dirParts.length > 0 ? derived.dirParts.join('/') : null,
          fileStem: derived.fileStem,
        });
      }
      this.emitLocalDataChanged(actor, event.kind);
    } finally {
      this.inboundDepth -= 1;
    }
  }
}
