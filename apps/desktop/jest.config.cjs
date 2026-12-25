/** @type {import('jest').Config} */
const config = {
  rootDir: 'src',
  testRegex: '.*\\.(test|spec)\\.ts$',
  testEnvironment: 'node',
  extensionsToTreatAsEsm: ['.ts', '.tsx'],
  moduleNameMapper: {
    '^(\\.\\.?\\/.+)\\.js$': '$1',
  },
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        useESM: true,
        tsconfig: {
          module: 'NodeNext',
          moduleResolution: 'NodeNext',
          target: 'ES2022',
          jsx: 'react-jsx',
          strict: true,
          noUncheckedIndexedAccess: true,
          esModuleInterop: true,
        },
      },
    ],
  },
  collectCoverage: true,
  collectCoverageFrom: [
    'runtime/**/*.ts',
    '!runtime/index.ts',
    '!runtime/__tests__/**',
    '!**/*.test.ts',
    '!**/*.spec.ts',
  ],
  coverageDirectory: '../coverage',
  coverageProvider: 'v8',
  coverageThreshold: {
    global: {
      branches: 70,
      functions: 70,
      lines: 70,
      statements: 70,
    },
  },
};

module.exports = config;
