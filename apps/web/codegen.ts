import type { CodegenConfig } from '@graphql-codegen/cli';

const url =
  process.env.NEXT_PUBLIC_GRAPHQL_URL || 'http://localhost:5000/graphql';

const config: CodegenConfig = {
  schema: [
    {
      [url]: {
        headers: {},
      },
    },
  ],
  overwrite: true,
  documents: [
    'src/app/**/*.gql',
    'src/app/**/*.ts',
    'src/app/**/*.graphql',
    'src/graphql/**/*.graphql',
    'src/modules/**/*.graphql',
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
        emitLegacyCommonJSImports: false,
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
