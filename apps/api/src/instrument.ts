import 'dotenv/config';
import * as Sentry from '@sentry/nestjs';
import { readFileSync } from 'node:fs';

let release = 'v0.1.7';
try {
  const pkg = JSON.parse(
    readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
  ) as { version?: string };
  if (pkg.version) {
    release = `v${pkg.version}`;
  }
} catch {
  // Keep fallback release label if package.json cannot be read.
}

const dsn = process.env.SENTRY_DSN?.trim();

if (dsn) {
  Sentry.init({
    dsn,
    release,
    environment:
      process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development',
    tracesSampleRate: process.env.NODE_ENV === 'development' ? 1.0 : 0.1,
    integrations: [
      Sentry.consoleLoggingIntegration({ levels: ['warn', 'error'] }),
    ],
  });
}
