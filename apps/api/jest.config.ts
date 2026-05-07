import { nestConfig } from '@repo/jest-config';

// Ensure a dummy API key is present for tests to prevent MailService from crashing
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 're_123';

export default {
  ...nestConfig,
  moduleNameMapper: {
    ...nestConfig.moduleNameMapper,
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
