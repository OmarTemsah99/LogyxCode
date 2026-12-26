/* global process */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const mode = process.argv[2];

if (mode !== 'dev' && mode !== 'build') {
  console.error('Usage: node scripts/run-desktop-next.mjs <dev|build>');
  process.exit(1);
}

const require = createRequire(import.meta.url);
const nextBin = require.resolve('next/dist/bin/next');

const args =
  mode === 'dev'
    ? [nextBin, 'dev', '--turbopack', '--port', '3010']
    : [nextBin, 'build'];

const env =
  mode === 'dev'
    ? {
        ...process.env,
        NEXT_DESKTOP_DEV: '1',
        NEXT_PUBLIC_DESKTOP_MODE: '1',
      }
    : {
        ...process.env,
        NEXT_DESKTOP_EXPORT: '1',
        NEXT_PUBLIC_DESKTOP_MODE: '1',
      };

const child = spawn(process.execPath, args, {
  stdio: 'inherit',
  env,
});

child.on('error', (error) => {
  console.error('Failed to launch Next.js for desktop:', error);
  process.exit(1);
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.exit(1);
  }
  process.exit(code ?? 0);
});
