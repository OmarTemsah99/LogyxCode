import { config as baseConfig } from '@repo/eslint-config/base';

/** @type {import("eslint").Linter.Config[]} */
export default [
  {
    ignores: ['dist/**', 'coverage/**'],
  },
  ...baseConfig,
  {
    files: ['src/**/*.ts'],
    ignores: ['src/**/__tests__/**/*.ts', 'src/**/*.{spec,test}.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['node:*', '@logyx/adapter-sqlite/node'],
              message:
                '@logyx/desktop-runtime must remain browser-safe (no node:* or Node SQLite imports).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/**/__tests__/**/*.ts', 'src/**/*.{spec,test}.ts'],
    languageOptions: {
      globals: {
        describe: 'readonly',
        it: 'readonly',
        test: 'readonly',
        expect: 'readonly',
        beforeAll: 'readonly',
        afterAll: 'readonly',
        beforeEach: 'readonly',
        afterEach: 'readonly',
        jest: 'readonly',
        process: 'readonly',
        Buffer: 'readonly',
      },
    },
  },
];
