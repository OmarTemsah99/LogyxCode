import { useCallback, useEffect, useState } from 'react';
import type {
  DesktopRuntime,
  VaultFileChangedEvent,
  VaultScannedNote,
  VaultStatus,
} from '../runtime/index.js';
import { getErrorMessage } from './types.js';

interface VaultPanelProps {
  readonly runtime: DesktopRuntime | null;
  readonly events: readonly VaultFileChangedEvent[];
}

export function VaultPanel({ runtime, events }: VaultPanelProps) {
  const [vaultDirInput, setVaultDirInput] = useState('');
  const [status, setStatus] = useState<VaultStatus | null>(null);
  const [notes, setNotes] = useState<VaultScannedNote[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshStatus = useCallback(async (): Promise<void> => {
    if (!runtime) {
      return;
    }
    const next = await runtime.vaultBridge.status();
    setStatus(next);
    if (next.vaultDir) {
      setVaultDirInput(next.vaultDir);
    }
  }, [runtime]);

  useEffect(() => {
    void refreshStatus().catch((error: unknown) => {
      setErrorMessage(getErrorMessage(error));
    });
  }, [refreshStatus]);

  const handleConfigure = async (dir: string | null): Promise<void> => {
    if (!runtime) {
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const next = await runtime.vaultBridge.configure(dir);
      setStatus(next);
      setStatusMessage(
        next.vaultDir
          ? `Watching vault directory: ${next.vaultDir}`
          : 'Vault mirror disabled.',
      );
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const handleExportAll = async (): Promise<void> => {
    if (!runtime) {
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const count = await runtime.vaultBridge.exportAllDocuments(
        runtime.workspaceId,
        runtime.projectId,
      );
      setStatusMessage(`Exported ${count} document(s) to Markdown vault.`);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const handleScan = async (): Promise<void> => {
    if (!runtime) {
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const scanned = await runtime.vaultBridge.scanNotes();
      setNotes(scanned);
      setStatusMessage(`Scanned ${scanned.length} Markdown note(s).`);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="main-panel">
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Markdown Vault Mirror</h2>
            <p className="card-subtitle">
              Two-way mirror between local SQLite documents and frontmatter-tagged <code>.md</code> files.
            </p>
          </div>
          <span className={`pill ${status?.watching ? 'pill--ok' : ''}`}>
            <span className="pill-dot" />
            {status?.watching ? 'Watching' : 'Idle'}
          </span>
        </div>

        <div className="row" style={{ marginBottom: 12 }}>
          <input
            className="input mono"
            style={{ flex: 1 }}
            aria-label="Vault directory path"
            placeholder="/Users/you/LogyxVault"
            value={vaultDirInput}
            disabled={!runtime || busy}
            onChange={(event) => setVaultDirInput(event.target.value)}
          />
          <button
            type="button"
            className="btn btn--primary"
            disabled={!runtime || busy || !vaultDirInput.trim()}
            onClick={() => void handleConfigure(vaultDirInput.trim())}
          >
            Set Directory
          </button>
          <button
            type="button"
            className="btn"
            disabled={!runtime || busy || !status?.vaultDir}
            onClick={() => void handleConfigure(null)}
          >
            Detach
          </button>
        </div>

        <div className="row">
          <button
            type="button"
            className="btn"
            disabled={!runtime || busy || !status?.vaultDir}
            onClick={() => void handleExportAll()}
          >
            Export All Notes
          </button>
          <button
            type="button"
            className="btn"
            disabled={!runtime || busy || !status?.vaultDir}
            onClick={() => void handleScan()}
          >
            Scan Notes
          </button>
        </div>

        {statusMessage && <div className="feedback feedback--ok">{statusMessage}</div>}
        {errorMessage && <div className="feedback feedback--error">{errorMessage}</div>}
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <h3 className="card-title">Scanned Notes ({notes.length})</h3>
          </div>
          {notes.length === 0 ? (
            <div className="empty-state">Configure a vault folder and run Scan Notes.</div>
          ) : (
            <div className="list">
              {notes.map((note) => (
                <div key={note.relativePath} className="list-item">
                  <div>
                    <p className="list-item-title">{note.title}</p>
                    <p className="list-item-meta">
                      {note.relativePath}
                      <br />
                      docId: {note.docId ?? 'unlinked'} · project: {note.projectId ?? 'default'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-header">
            <h3 className="card-title">Live Watch Events ({events.length})</h3>
          </div>
          {events.length === 0 ? (
            <div className="empty-state">
              File updates emitted on <code>vault:file-changed</code> appear here live.
            </div>
          ) : (
            <div className="list">
              {events.map((event, index) => (
                <div key={`${event.relativePath}-${event.kind}-${index}`} className="list-item">
                  <div>
                    <p className="list-item-title">
                      {event.kind.toUpperCase()} · {event.title ?? event.relativePath}
                    </p>
                    <p className="list-item-meta">
                      {event.relativePath}
                      <br />
                      docId: {event.docId ?? 'none'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
