import { nestConfig } from '@repo/jest-config';

// Ensure a dummy API key is present for tests to prevent MailService from crashing
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 're_123';
process.env.BETTER_AUTH_SECRET =
  process.env.BETTER_AUTH_SECRET || 'dummy-secret-at-least-32-chars-long';
process.env.BETTER_AUTH_URL =
  process.env.BETTER_AUTH_URL || 'http://localhost:5000';

export default {
  ...nestConfig,
  transformIgnorePatterns: [
    'node_modules/(?!(.pnpm/.*)?(@paralleldrive/cuid2|@better-auth|@nestjs)/)',
  ],
  moduleNameMapper: {
    ...nestConfig.moduleNameMapper,
    '^@nestjs/throttler$': '<rootDir>/../test/mocks/nestjs-throttler.ts',
    '^@thallesp/nestjs-better-auth$':
      '<rootDir>/../test/mocks/nestjs-better-auth.ts',
    '^better-auth$': '<rootDir>/../test/mocks/better-auth.ts',
    '^better-auth/(.*)$': '<rootDir>/../test/mocks/better-auth.ts',
    '^@better-auth/oauth-provider$':
      '<rootDir>/../test/mocks/better-auth-oauth-provider.ts',
    '^@paralleldrive/cuid2$': '<rootDir>/../test/mocks/cuid2.ts',
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
};
