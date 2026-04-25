import type { CodegenConfig } from '@graphql-codegen/cli';

const config: CodegenConfig = {
  schema: '../api/src/schema.gql',
  overwrite: true,
  documents: [
    'src/app/**/*.gql',
    'src/app/**/*.ts',
    'src/app/**/*.graphql',
    'src/graphql/**/*.graphql',
    'src/modules/**/*.graphql',
    'app/**/*.tsx',
    'app/**/*.ts',
    'components/**/*.tsx',
    'components/**/*.ts',
  ],
  generates: {
    './src/gql/': {
      preset: 'client',
      plugins: [],
      config: {
        scalars: {
          DateTime: 'Date',
          JSON: 'any',
          JSONObject: 'Record<string, any>',
          BigInt: 'bigint',
        },
        avoidOptionals: {
          field: true,
        },
        disableDescriptions: false,
        emitLegacyCommonJSImports: true,
        addTypename: true,
        skipTypename: false,
        useTypeImports: true,
        skipDocumentsValidation: false,
        omitOperationSuffix: false,
        dedupeFragments: true,
        noGraphQLTag: true,
        skipESLintDisable: true,
      },
    },
    './graphql.schema.json': {
      plugins: ['introspection'],
    },
  },
};

export default config;
