import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  envPrefix: ['VITE_', 'TAURI_ENV_*'],
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules[\\/].*react(-dom)?[\\/]/, priority: 30 },
            { name: 'vendor-graphql', test: /node_modules[\\/].*graphql[\\/]/, priority: 25 },
            { name: 'vendor-ajv', test: /node_modules[\\/].*(ajv|fast-uri|json-schema-traverse|fast-deep-equal)/, priority: 26 },
            { name: 'vendor-zod-schema', test: /node_modules[\\/].*zod-to-json-schema/, priority: 27 },
            { name: 'vendor-mcp', test: /node_modules[\\/].*@modelcontextprotocol/, priority: 25 },
            { name: 'vendor-zod', test: /node_modules[\\/].*zod[\\/]/, priority: 25 },
            { name: 'vendor-tauri', test: /node_modules[\\/].*@tauri-apps[\\/]/, priority: 25 },
            { name: 'vendor', test: /node_modules[\\/]/, priority: 10 },
            { name: 'logyx-core', test: /[\\/]packages[\\/]core[\\/]/, priority: 20 },
            { name: 'logyx-runtime', test: /[\\/]packages[\\/](desktop-runtime|adapter-sqlite|adapters-infra)[\\/]/, priority: 20 },
          ],
        },
      },
    },
  },
});
