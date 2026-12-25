import { useEffect, useState } from 'react';
import {
  createDesktopRuntime,
  isTauriRuntime,
  type DesktopRuntime,
  type VaultFileChangedEvent,
} from './runtime/index.js';
import { BlobsPanel } from './ui/BlobsPanel.js';
import { DocumentsPanel } from './ui/DocumentsPanel.js';
import { LogyxCodeLogo } from './ui/LogyxCodeLogo.js';
import { SyncPanel } from './ui/SyncPanel.js';
import { VaultPanel } from './ui/VaultPanel.js';
import { type WorkbenchTab, getErrorMessage } from './ui/types.js';

interface TabDefinition {
  readonly id: WorkbenchTab;
  readonly label: string;
  readonly hint: string;
}

const TABS: readonly TabDefinition[] = [
  { id: 'documents', label: 'Documents & SQLite', hint: 'CRUD, encryption & FTS5' },
  { id: 'blobs', label: 'Native Blobs', hint: 'logyx-blob:// storage' },
  { id: 'sync', label: 'Cloud Sync', hint: 'Keychain & claim' },
  { id: 'vault', label: 'Vault Mirror', hint: 'Markdown watch bridge' },
];

type VaultEventListener = (event: VaultFileChangedEvent) => void;

let sharedRuntimePromise: Promise<DesktopRuntime> | null = null;
const vaultListeners = new Set<VaultEventListener>();

function acquireSharedRuntime(): Promise<DesktopRuntime> {
  if (sharedRuntimePromise) {
    return sharedRuntimePromise;
  }

  const next = (async (): Promise<DesktopRuntime> => {
    const created = await createDesktopRuntime({
      onVaultEvent: (event) => {
        for (const listener of vaultListeners) {
          listener(event);
        }
      },
    });
    await created.vaultBridge.startWatching();
    created.syncController.start();
    return created;
  })().catch((error: unknown) => {
    sharedRuntimePromise = null;
    throw error;
  });

  sharedRuntimePromise = next;
  return next;
}

function getStatusPill(
  runtime: DesktopRuntime | null,
  booting: boolean,
  bootError: string | null,
): { readonly className: string; readonly label: string } {
  if (runtime) {
    return { className: 'pill pill--ok', label: 'IPC Ready' };
  }
  if (booting) {
    return { className: 'pill pill--warn', label: 'Booting…' };
  }
  if (bootError) {
    return { className: 'pill pill--danger', label: 'Boot Error' };
  }
  return { className: 'pill pill--warn', label: 'Browser Preview' };
}

export function App() {
  const tauriAvailable = isTauriRuntime();
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('documents');
  const [runtime, setRuntime] = useState<DesktopRuntime | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [booting, setBooting] = useState(tauriAvailable);
  const [vaultEvents, setVaultEvents] = useState<VaultFileChangedEvent[]>([]);

  useEffect(() => {
    if (!tauriAvailable) {
      return;
    }

    let cancelled = false;
    const listener: VaultEventListener = (event) => {
      if (!cancelled) {
        setVaultEvents((prev) => [event, ...prev].slice(0, 50));
      }
    };
    vaultListeners.add(listener);

    const boot = async (): Promise<void> => {
      try {
        const created = await acquireSharedRuntime();
        if (!cancelled) {
          setRuntime(created);
        }
      } catch (error) {
        if (!cancelled) {
          setBootError(getErrorMessage(error));
        }
      } finally {
        if (!cancelled) {
          setBooting(false);
        }
      }
    };

    void boot();

    return () => {
      cancelled = true;
      vaultListeners.delete(listener);
    };
  }, [tauriAvailable]);

  const statusPill = getStatusPill(runtime, booting, bootError);

  return (
    <div className="workbench">
      <header className="topbar">
        <div className="brand">
          <LogyxCodeLogo size={32} />
          <div>
            <h1 className="brand-title">LogyxCode Desktop Workbench</h1>
            <p className="brand-subtitle">Local-first Tauri v2 host · 16 @logyx/core plugins</p>
          </div>
        </div>
        <div className="topbar-meta">
          <span className={statusPill.className}>
            <span className="pill-dot" />
            {statusPill.label}
          </span>
          {runtime && (
            <span className="pill mono">{runtime.deviceId.slice(0, 18)}</span>
          )}
        </div>
      </header>

      {!tauriAvailable && (
        <div className="banner" role="status">
          <span>
            Native Tauri IPC is unavailable in a standard browser tab. Launch the desktop host with{' '}
            <code>pnpm tauri:dev</code> inside <code>apps/desktop</code> to enable SQLite, Blobs, OS Keychain, and Vault watching.
          </span>
        </div>
      )}

      {bootError && (
        <div className="banner banner--error" role="alert">
          <span>Desktop runtime failed to initialize: {bootError}</span>
        </div>
      )}

      <div className="shell">
        <nav className="sidebar" aria-label="Workbench sections">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`nav-btn ${activeTab === tab.id ? 'nav-btn--active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <span className="nav-btn-label">{tab.label}</span>
              <span className="nav-btn-hint">{tab.hint}</span>
            </button>
          ))}

          <div className="sidebar-footer mono">
            Workspace: {runtime?.workspaceId ?? 'local_ws'}
            <br />
            Project: {runtime?.projectId ?? 'local_proj'}
            <br />
            Crypto: Web Crypto AES-256-GCM
          </div>
        </nav>

        <main>
          {activeTab === 'documents' && <DocumentsPanel runtime={runtime} />}
          {activeTab === 'blobs' && <BlobsPanel runtime={runtime} />}
          {activeTab === 'sync' && <SyncPanel runtime={runtime} />}
          {activeTab === 'vault' && <VaultPanel runtime={runtime} events={vaultEvents} />}
        </main>
      </div>
    </div>
  );
}
