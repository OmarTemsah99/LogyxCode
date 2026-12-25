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
              group: [
                'node:*',
                'fs',
                'fs/promises',
                'path',
                'express',
                '@nestjs/*',
                '@prisma/*',
                'react',
                'next',
              ],
              message:
                '@logyx/plugin-daily-standup must remain browser-safe and depend only on @logyx/plugin-sdk.',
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
        Buffer: 'readonly',
      },
    },
  },
];
