import * as Sentry from '@sentry/nextjs';
import { APP_VERSION_TAG } from './lib/app-version';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();

if (dsn) {
  Sentry.init({
    dsn,
    release: APP_VERSION_TAG,
    tracesSampleRate: process.env.NODE_ENV === 'development' ? 1.0 : 0.1,
    integrations: [Sentry.replayIntegration()],
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
