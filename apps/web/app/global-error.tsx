'use client';

import * as Sentry from '@sentry/nextjs';
import React, { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
}): React.ReactElement {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#121218',
          color: '#f2f2f7',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          padding: '24px',
        }}
      >
        <main
          style={{
            maxWidth: '420px',
            width: '100%',
            borderRadius: '14px',
            border: '1px solid rgba(255,255,255,0.12)',
            backgroundColor: '#191922',
            padding: '28px',
            textAlign: 'center',
          }}
        >
          <h1 style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 8px' }}>
            Something went wrong
          </h1>
          <p
            style={{
              fontSize: '14px',
              lineHeight: 1.5,
              color: '#a1a1b5',
              margin: '0 0 20px',
            }}
          >
            An unexpected error occurred and has been reported. Try reloading
            this view.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              borderRadius: '8px',
              border: '1px solid rgba(97,85,245,0.5)',
              backgroundColor: '#6155f5',
              color: '#f5f5fa',
              fontSize: '14px',
              fontWeight: 600,
              padding: '9px 18px',
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
