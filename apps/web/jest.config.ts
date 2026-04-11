import { nextConfig } from '@repo/jest-config';
import type { Config } from 'jest';

const customConfig: Config = {
  moduleNameMapper: {
    '^marked$': require.resolve('marked'),
  },
};

const config: () => Promise<Config> = async () => {
  const nextJestConfig = await nextConfig();
  return {
    ...nextJestConfig,
    ...customConfig,
    moduleNameMapper: {
      ...nextJestConfig.moduleNameMapper,
      ...customConfig.moduleNameMapper,
    },
  };
};

export default config;
