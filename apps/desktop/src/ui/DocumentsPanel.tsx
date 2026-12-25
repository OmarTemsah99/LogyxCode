import type { DocumentEntity, WorkspaceSearchResult } from '@logyx/core';
import { useCallback, useEffect, useState } from 'react';
import type { DesktopRuntime, SqliteInfo } from '../runtime/index.js';
import { formatTimestamp, getErrorMessage } from './types.js';

interface DocumentsPanelProps {
  readonly runtime: DesktopRuntime | null;
}

export function DocumentsPanel({ runtime }: DocumentsPanelProps) {
  const [sqliteInfo, setSqliteInfo] = useState<SqliteInfo | null>(null);
  const [docs, setDocs] = useState<DocumentEntity[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [markdown, setMarkdown] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<WorkspaceSearchResult[] | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadWorkspaceData = useCallback(async (): Promise<void> => {
    if (!runtime) {
      return;
    }
    const [info, list] = await Promise.all([
      runtime.sqliteInfo(),
      runtime.kernel.executeQuery<DocumentEntity[]>(
        'documents.list',
        {
          workspaceId: runtime.workspaceId,
          projectId: runtime.projectId,
          includeContent: true,
        },
        runtime.actor,
      ),
    ]);
    setSqliteInfo(info);
    setDocs(list);
  }, [runtime]);

  useEffect(() => {
    void loadWorkspaceData().catch((error: unknown) => {
      setErrorMessage(getErrorMessage(error));
    });
  }, [loadWorkspaceData]);

  const selectDocument = (doc: DocumentEntity): void => {
    setSelectedId(doc.id);
    setTitle(doc.name);
    setMarkdown(doc.rawContent ?? '');
    setStatusMessage(null);
    setErrorMessage(null);
  };

  const resetEditor = (): void => {
    setSelectedId(null);
    setTitle('');
    setMarkdown('');
  };

  const handleSave = async (): Promise<void> => {
    if (!runtime || !title.trim()) {
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      if (selectedId) {
        const updated = await runtime.kernel.executeCommand<DocumentEntity>(
          'documents.update',
          {
            id: selectedId,
            name: title.trim(),
            rawContent: markdown,
          },
          runtime.actor,
        );
        setStatusMessage(`Updated "${updated.name}" (v${updated.version}).`);
      } else {
        const created = await runtime.kernel.executeCommand<DocumentEntity>(
          'documents.create',
          {
            name: title.trim(),
            rawContent: markdown,
            projectId: runtime.projectId,
            folderId: runtime.folderId,
          },
          runtime.actor,
        );
        setSelectedId(created.id);
        setStatusMessage(`Created encrypted document "${created.name}".`);
      }
      await loadWorkspaceData();
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (docId: string): Promise<void> => {
    if (!runtime) {
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await runtime.kernel.executeCommand(
        'documents.softDelete',
        { id: docId },
        runtime.actor,
      );
      if (selectedId === docId) {
        resetEditor();
      }
      setStatusMessage('Document moved to trash.');
      await loadWorkspaceData();
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const handleSearch = async (): Promise<void> => {
    if (!runtime) {
      return;
    }
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    setErrorMessage(null);
    try {
      const results = await runtime.kernel.executeQuery<WorkspaceSearchResult[]>(
        'search.workspace',
        {
          query: q,
          workspaceId: runtime.workspaceId,
          type: 'document',
          limit: 20,
        },
        runtime.actor,
      );
      setSearchResults(results);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    }
  };

  return (
    <div className="main-panel">
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Local SQLite Workspace</h2>
            <p className="card-subtitle">
              All 16 @logyx/core plugins backed by rusqlite over Tauri IPC with Web Crypto AES-256-GCM.
            </p>
          </div>
          <button
            type="button"
            className="btn"
            disabled={!runtime || busy}
            onClick={() => void loadWorkspaceData()}
          >
            Refresh
          </button>
        </div>

        <div className="grid-3">
          <div className="stat">
            <div className="stat-label">Database Path</div>
            <div className="stat-value">{sqliteInfo?.dbPath ?? 'Tauri runtime offline'}</div>
          </div>
          <div className="stat">
            <div className="stat-label">Journal / FK</div>
            <div className="stat-value">
              {sqliteInfo
                ? `${sqliteInfo.journalMode.toUpperCase()} · FK ${sqliteInfo.foreignKeys ? 'ON' : 'OFF'}`
                : '—'}
            </div>
          </div>
          <div className="stat">
            <div className="stat-label">Documents</div>
            <div className="stat-value">{runtime ? `${docs.length} active` : '—'}</div>
          </div>
        </div>
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Documents &amp; FTS5 Search</h3>
              <p className="card-subtitle">Search titles and manage local records.</p>
            </div>
            <button type="button" className="btn" disabled={!runtime} onClick={resetEditor}>
              New Doc
            </button>
          </div>

          <div className="row" style={{ marginBottom: 12 }}>
            <input
              className="input"
              style={{ flex: 1 }}
              aria-label="Search documents"
              placeholder="Search workspace via SQLite FTS5..."
              value={searchQuery}
              disabled={!runtime}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  void handleSearch();
                }
              }}
            />
            <button
              type="button"
              className="btn"
              disabled={!runtime}
              onClick={() => void handleSearch()}
            >
              Search
            </button>
            {searchResults && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults(null);
                }}
              >
                Clear
              </button>
            )}
          </div>

          {searchResults ? (
            <div className="list">
              {searchResults.length === 0 ? (
                <div className="empty-state">No FTS5 matches found.</div>
              ) : (
                searchResults.map((item) => (
                  <div key={item.id} className="list-item">
                    <div>
                      <p className="list-item-title">{item.title}</p>
                      <p className="list-item-meta">{item.id}</p>
                    </div>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        const match = docs.find((doc) => doc.id === item.id);
                        if (match) {
                          selectDocument(match);
                        }
                      }}
                    >
                      Open
                    </button>
                  </div>
                ))
              )}
            </div>
          ) : docs.length === 0 ? (
            <div className="empty-state">
              {runtime ? 'No documents yet. Create one in the editor.' : 'Launch with pnpm tauri:dev to query SQLite.'}
            </div>
          ) : (
            <div className="list">
              {docs.map((doc) => (
                <div
                  key={doc.id}
                  className={`list-item ${selectedId === doc.id ? 'list-item--selected' : ''}`}
                >
                  <div style={{ minWidth: 0 }}>
                    <p className="list-item-title">{doc.name}</p>
                    <p className="list-item-meta">
                      sid:{doc.sid} · v{doc.version} · {formatTimestamp(doc.updatedAt)}
                    </p>
                  </div>
                  <div className="row">
                    <button type="button" className="btn" onClick={() => selectDocument(doc)}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn--danger"
                      disabled={busy}
                      onClick={() => void handleDelete(doc.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">{selectedId ? 'Edit Document' : 'Create Document'}</h3>
              <p className="card-subtitle">
                Markdown is converted to blocks and encrypted at rest using the OS Keychain master key.
              </p>
            </div>
          </div>

          <div className="field">
            <label htmlFor="doc-title">Title</label>
            <input
              id="doc-title"
              className="input"
              placeholder="Architecture notes"
              value={title}
              disabled={!runtime || busy}
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="doc-markdown">Markdown Body</label>
            <textarea
              id="doc-markdown"
              className="textarea"
              style={{ minHeight: 200 }}
              placeholder="# Local-first docs&#10;&#10;Stored encrypted in SQLite."
              value={markdown}
              disabled={!runtime || busy}
              onChange={(event) => setMarkdown(event.target.value)}
            />
          </div>

          <div className="row">
            <button
              type="button"
              className="btn btn--primary"
              disabled={!runtime || busy || !title.trim()}
              onClick={() => void handleSave()}
            >
              {selectedId ? 'Save Changes' : 'Create Document'}
            </button>
            {selectedId && (
              <button type="button" className="btn" onClick={resetEditor}>
                Cancel
              </button>
            )}
          </div>

          {statusMessage && <div className="feedback feedback--ok">{statusMessage}</div>}
          {errorMessage && <div className="feedback feedback--error">{errorMessage}</div>}
        </section>
      </div>
    </div>
  );
}
