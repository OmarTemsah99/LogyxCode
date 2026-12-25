import type { WorkspaceClaimResult } from '@logyx/core';
import { useEffect, useState } from 'react';
import {
  CLOUD_GRAPHQL_ENDPOINT,
  DEFAULT_SYNC_TOKEN_ACCOUNT,
  LOCAL_GRAPHQL_ENDPOINT,
  type DesktopRuntime,
  type DesktopSyncState,
} from '../runtime/index.js';
import { formatTimestamp, getErrorMessage } from './types.js';

interface SyncPanelProps {
  readonly runtime: DesktopRuntime | null;
}

export function SyncPanel({ runtime }: SyncPanelProps) {
  const [endpoint, setEndpoint] = useState(LOCAL_GRAPHQL_ENDPOINT);
  const [tokenInput, setTokenInput] = useState('');
  const [hasStoredToken, setHasStoredToken] = useState(false);
  const [cloudWorkspaceId, setCloudWorkspaceId] = useState('');
  const [syncState, setSyncState] = useState<DesktopSyncState | null>(null);
  const [claimResult, setClaimResult] = useState<WorkspaceClaimResult | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!runtime) {
      return;
    }
    const unsubscribe = runtime.syncController.subscribe((next) => {
      setSyncState(next);
    });
    void runtime.keychain
      .get(DEFAULT_SYNC_TOKEN_ACCOUNT)
      .then((value) => setHasStoredToken(Boolean(value && value.length > 0)))
      .catch(() => setHasStoredToken(false));
    return unsubscribe;
  }, [runtime]);

  const applyEndpoint = (nextEndpoint: string): void => {
    setEndpoint(nextEndpoint);
    if (runtime) {
      runtime.updateSyncEndpoint(nextEndpoint);
      setStatusMessage(`Sync endpoint set to ${nextEndpoint}`);
      setErrorMessage(null);
    }
  };

  const handleSaveToken = async (): Promise<void> => {
    if (!runtime || !tokenInput.trim()) {
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    try {
      await runtime.keychain.set(DEFAULT_SYNC_TOKEN_ACCOUNT, tokenInput.trim());
      setTokenInput('');
      setHasStoredToken(true);
      setStatusMessage('Bearer token saved securely in OS Keychain.');
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const handleClearToken = async (): Promise<void> => {
    if (!runtime) {
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    try {
      await runtime.keychain.delete(DEFAULT_SYNC_TOKEN_ACCOUNT);
      setHasStoredToken(false);
      setStatusMessage('Bearer token removed from OS Keychain.');
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const handleSyncNow = async (): Promise<void> => {
    if (!runtime) {
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      runtime.updateSyncEndpoint(endpoint.trim());
      const result = await runtime.syncController.syncNow();
      setStatusMessage(
        `Synced: pushed ${result.pushedCount}, pulled ${result.pulledCount}, applied ${result.appliedCount}, cursor ${result.cursorSeq}.`,
      );
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const handleClaimWorkspace = async (): Promise<void> => {
    if (!runtime || !cloudWorkspaceId.trim()) {
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      runtime.updateSyncEndpoint(endpoint.trim());
      const result = await runtime.syncController.claimWorkspace({
        cloudWorkspaceId: cloudWorkspaceId.trim(),
      });
      setClaimResult(result);
      setStatusMessage(
        `Claimed local workspace "${result.localWorkspaceId}" into "${result.cloudWorkspaceId}" (cursor ${result.cursorSeq}).`,
      );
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
            <h2 className="card-title">Cloud Sync &amp; OS Keychain</h2>
            <p className="card-subtitle">
              Bidirectional GraphQL replication powered by SyncReplicator with exponential backoff.
            </p>
          </div>
          <button
            type="button"
            className="btn btn--primary"
            disabled={!runtime || busy}
            onClick={() => void handleSyncNow()}
          >
            Sync Now
          </button>
        </div>

        <div className="grid-3">
          <div className="stat">
            <div className="stat-label">Sync Status</div>
            <div className="stat-value">
              {syncState ? `${syncState.status.toUpperCase()} · ${syncState.online ? 'online' : 'offline'}` : '—'}
            </div>
          </div>
          <div className="stat">
            <div className="stat-label">Last Synced</div>
            <div className="stat-value">{formatTimestamp(syncState?.lastSyncedAt ?? null)}</div>
          </div>
          <div className="stat">
            <div className="stat-label">Backoff / Failures</div>
            <div className="stat-value">
              {syncState
                ? `${syncState.consecutiveFailures} failure(s)${syncState.nextRetryAt ? ` · retry ${formatTimestamp(syncState.nextRetryAt)}` : ''}`
                : '—'}
            </div>
          </div>
        </div>
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">GraphQL Endpoint &amp; Token</h3>
              <p className="card-subtitle">Better Auth bearer tokens are stored in OS Keychain only.</p>
            </div>
          </div>

          <div className="field">
            <label htmlFor="sync-endpoint">Endpoint URL</label>
            <input
              id="sync-endpoint"
              className="input mono"
              value={endpoint}
              onChange={(event) => setEndpoint(event.target.value)}
            />
          </div>

          <div className="row" style={{ marginBottom: 14 }}>
            <button type="button" className="btn" onClick={() => applyEndpoint(LOCAL_GRAPHQL_ENDPOINT)}>
              Local API (:8000)
            </button>
            <button type="button" className="btn" onClick={() => applyEndpoint(CLOUD_GRAPHQL_ENDPOINT)}>
              Cloud (api.logyxcode.dev)
            </button>
          </div>

          <div className="field">
            <label htmlFor="sync-token">
              Bearer Token ({hasStoredToken ? 'stored in Keychain' : 'not set'})
            </label>
            <input
              id="sync-token"
              type="password"
              className="input mono"
              placeholder="Paste Better Auth session token..."
              value={tokenInput}
              disabled={!runtime || busy}
              onChange={(event) => setTokenInput(event.target.value)}
            />
          </div>

          <div className="row">
            <button
              type="button"
              className="btn btn--primary"
              disabled={!runtime || busy || !tokenInput.trim()}
              onClick={() => void handleSaveToken()}
            >
              Save to Keychain
            </button>
            <button
              type="button"
              className="btn btn--danger"
              disabled={!runtime || busy || !hasStoredToken}
              onClick={() => void handleClearToken()}
            >
              Clear Token
            </button>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Claim Local Workspace</h3>
              <p className="card-subtitle">
                Export local SQLite snapshot and remap ownership into a cloud organization.
              </p>
            </div>
          </div>

          <div className="field">
            <label htmlFor="cloud-ws-id">Target Cloud Workspace ID</label>
            <input
              id="cloud-ws-id"
              className="input mono"
              placeholder="org_..."
              value={cloudWorkspaceId}
              disabled={!runtime || busy}
              onChange={(event) => setCloudWorkspaceId(event.target.value)}
            />
          </div>

          <button
            type="button"
            className="btn btn--primary"
            disabled={!runtime || busy || !cloudWorkspaceId.trim()}
            onClick={() => void handleClaimWorkspace()}
          >
            Claim Workspace
          </button>

          {claimResult && (
            <div className="preview-box mono">
              {JSON.stringify(claimResult.remappedCounts, null, 2)}
            </div>
          )}

          {syncState?.lastError && (
            <div className="feedback feedback--error">Last error: {syncState.lastError}</div>
          )}
          {statusMessage && <div className="feedback feedback--ok">{statusMessage}</div>}
          {errorMessage && <div className="feedback feedback--error">{errorMessage}</div>}
        </section>
      </div>
    </div>
  );
}
