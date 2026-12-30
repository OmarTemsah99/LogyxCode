/* global process */
import fs from 'node:fs';
import { withSentryConfig } from '@sentry/nextjs/config';

const webPackage = JSON.parse(
  fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
);
const isDesktopExport = process.env.NEXT_DESKTOP_EXPORT === '1';
const isDesktopDev = process.env.NEXT_DESKTOP_DEV === '1';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  poweredByHeader: false,
  env: {
    NEXT_PUBLIC_APP_VERSION: webPackage.version,
  },
  allowedDevOrigins: isDesktopDev
    ? ['http://localhost:3000', 'http://localhost:3010']
    : ['http://localhost:3000'],
  ...(isDesktopDev ? { distDir: '.next-desktop' } : {}),
  ...(isDesktopExport
    ? {
        output: 'export',
        trailingSlash: true,
        images: {
          unoptimized: true,
        },
      }
    : {
        async headers() {
          return [
            {
              source: '/(.*)',
              headers: [
                {
                  key: 'X-Frame-Options',
                  value: 'SAMEORIGIN',
                },
                {
                  key: 'X-Content-Type-Options',
                  value: 'nosniff',
                },
                {
                  key: 'Referrer-Policy',
                  value: 'strict-origin-when-cross-origin',
                },
                {
                  key: 'Permissions-Policy',
                  value:
                    'camera=(), microphone=(), geolocation=(), browsing-topics=()',
                },
                {
                  key: 'Strict-Transport-Security',
                  value: 'max-age=63072000; includeSubDomains; preload',
                },
                {
                  key: 'X-DNS-Prefetch-Control',
                  value: 'on',
                },
              ],
            },
          ];
        },
        images: {
          formats: ['image/avif', 'image/webp'],
          remotePatterns: [
            {
              protocol: 'https',
              hostname: 'tvyjiddpzcgikydgdmra.supabase.co',
              port: '',
              pathname: '/storage/v1/object/public/**',
            },
            {
              protocol: 'https',
              hostname: 'avatars.githubusercontent.com',
              port: '',
              pathname: '/u/**',
            },
          ],
        },
      }),
};

export default isDesktopExport
  ? nextConfig
  : withSentryConfig(nextConfig, {
      org: 'logyxcode',
      project: 'logyxcode-web',
      authToken: process.env.SENTRY_AUTH_TOKEN,
      // eslint-disable-next-line turbo/no-undeclared-env-vars
      silent: !process.env.CI,
      widenClientFileUpload: true,
      sourcemaps: process.env.SENTRY_AUTH_TOKEN
        ? { delete: true }
        : { disable: true },
    });
