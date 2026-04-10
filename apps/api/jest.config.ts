import { nestConfig } from '@repo/jest-config';

export default {
  ...nestConfig,
  moduleNameMapper: {
    ...nestConfig.moduleNameMapper,
    '^@thallesp/nestjs-better-auth$':
      '<rootDir>/../test/mocks/nestjs-better-auth.ts',
    '^better-auth$': '<rootDir>/../test/mocks/better-auth.ts',
    '^better-auth/(.*)$': '<rootDir>/../test/mocks/better-auth.ts',
    '^@paralleldrive/cuid2$': '<rootDir>/../test/mocks/cuid2.ts',
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
};
