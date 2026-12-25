import { type ChangeEvent, useEffect, useState } from 'react';
import type { DesktopRuntime } from '../runtime/index.js';
import { type BlobRecord, formatBytes, getErrorMessage } from './types.js';

interface BlobsPanelProps {
  readonly runtime: DesktopRuntime | null;
}

const DEFAULT_BUCKET = 'attachments';

export function BlobsPanel({ runtime }: BlobsPanelProps) {
  const [rootDir, setRootDir] = useState<string | null>(null);
  const [bucket, setBucket] = useState(DEFAULT_BUCKET);
  const [items, setItems] = useState<BlobRecord[]>([]);
  const [previewRecord, setPreviewRecord] = useState<BlobRecord | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!runtime) {
      return;
    }
    void runtime.blobs
      .info()
      .then((info) => setRootDir(info.rootDir))
      .catch((error: unknown) => setErrorMessage(getErrorMessage(error)));
  }, [runtime]);

  const handleFileUpload = async (
    event: ChangeEvent<HTMLInputElement>,
  ): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!runtime || !file) {
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const key = `${runtime.userId}/${Date.now()}-${file.name}`;
      const contentType = file.type || 'application/octet-stream';
      const result = await runtime.blobs.putObjectWithResult(
        bucket,
        key,
        bytes,
        contentType,
      );
      const record: BlobRecord = {
        bucket: result.bucket,
        key: result.key,
        size: result.size,
        contentType,
        url: result.url,
        createdAt: new Date().toISOString(),
      };
      setItems((prev) => [record, ...prev]);
      setStatusMessage(`Stored ${result.url}`);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const handleQuickSample = async (): Promise<void> => {
    if (!runtime) {
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const payload = `LogyxCode native blob check\nTimestamp: ${new Date().toISOString()}\n`;
      const bytes = new TextEncoder().encode(payload);
      const key = `${runtime.userId}/sample-${Date.now()}.txt`;
      const result = await runtime.blobs.putObjectWithResult(
        bucket,
        key,
        bytes,
        'text/plain',
      );
      const record: BlobRecord = {
        bucket: result.bucket,
        key: result.key,
        size: result.size,
        contentType: 'text/plain',
        url: result.url,
        createdAt: new Date().toISOString(),
      };
      setItems((prev) => [record, ...prev]);
      setStatusMessage(`Created sample blob ${result.url}`);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const handlePreview = async (record: BlobRecord): Promise<void> => {
    if (!runtime) {
      return;
    }
    setErrorMessage(null);
    setPreviewRecord(record);
    if (record.contentType.startsWith('text/') || record.contentType.includes('json')) {
      try {
        const bytes = await runtime.blobs.downloadObject(record.bucket, record.key);
        setPreviewText(new TextDecoder().decode(bytes));
      } catch (error) {
        setErrorMessage(getErrorMessage(error));
        setPreviewText(null);
      }
      return;
    }
    setPreviewText(null);
  };

  const handleDelete = async (record: BlobRecord): Promise<void> => {
    if (!runtime) {
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    try {
      const result = await runtime.blobs.deleteObjectsWithResult(record.bucket, [
        record.key,
      ]);
      setItems((prev) =>
        prev.filter((item) => !(item.bucket === record.bucket && item.key === record.key)),
      );
      if (previewRecord?.key === record.key) {
        setPreviewRecord(null);
        setPreviewText(null);
      }
      setStatusMessage(`Deleted ${result.deleted} blob object(s).`);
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
            <h2 className="card-title">Native Blobs (<code>logyx-blob://</code>)</h2>
            <p className="card-subtitle">
              Atomic filesystem blob storage served by the custom Rust URI scheme handler.
            </p>
          </div>
          <div className="row">
            <input
              className="input mono"
              style={{ width: 150 }}
              aria-label="Blob bucket"
              value={bucket}
              disabled={!runtime || busy}
              onChange={(event) => setBucket(event.target.value)}
            />
            <label className="btn btn--primary" style={{ opacity: !runtime || busy ? 0.45 : 1 }}>
              Upload File
              <input
                type="file"
                hidden
                disabled={!runtime || busy}
                onChange={(event) => void handleFileUpload(event)}
              />
            </label>
            <button
              type="button"
              className="btn"
              disabled={!runtime || busy}
              onClick={() => void handleQuickSample()}
            >
              Put Sample .txt
            </button>
          </div>
        </div>

        <div className="stat">
          <div className="stat-label">Native Blob Root Directory</div>
          <div className="stat-value">{rootDir ?? 'Tauri runtime offline'}</div>
        </div>

        {statusMessage && <div className="feedback feedback--ok">{statusMessage}</div>}
        {errorMessage && <div className="feedback feedback--error">{errorMessage}</div>}
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <h3 className="card-title">Session Objects ({items.length})</h3>
          </div>

          {items.length === 0 ? (
            <div className="empty-state">
              Upload a file or create a sample text blob to inspect its <code>logyx-blob://</code> URL.
            </div>
          ) : (
            <div className="list">
              {items.map((item) => (
                <div
                  key={`${item.bucket}/${item.key}`}
                  className={`list-item ${previewRecord?.key === item.key ? 'list-item--selected' : ''}`}
                >
                  <div style={{ minWidth: 0 }}>
                    <p className="list-item-title">{item.key}</p>
                    <p className="list-item-meta">
                      {item.contentType} · {formatBytes(item.size)}
                      <br />
                      {item.url}
                    </p>
                  </div>
                  <div className="row">
                    <button type="button" className="btn" onClick={() => void handlePreview(item)}>
                      Preview
                    </button>
                    <button
                      type="button"
                      className="btn btn--danger"
                      disabled={busy}
                      onClick={() => void handleDelete(item)}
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
            <h3 className="card-title">Blob Preview</h3>
          </div>
          {!previewRecord ? (
            <div className="empty-state">Select a stored blob to preview text or image output.</div>
          ) : (
            <div>
              <div className="mono" style={{ color: 'var(--text-secondary)', wordBreak: 'break-all' }}>
                {previewRecord.url}
              </div>
              <div className="preview-box">
                {previewRecord.contentType.startsWith('image/') ? (
                  <img
                    className="preview-image"
                    src={previewRecord.url}
                    alt={previewRecord.key}
                  />
                ) : previewText !== null ? (
                  <pre className="mono" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                    {previewText}
                  </pre>
                ) : (
                  <div className="mono" style={{ color: 'var(--text-muted)' }}>
                    Binary blob ({formatBytes(previewRecord.size)}, {previewRecord.contentType})
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
