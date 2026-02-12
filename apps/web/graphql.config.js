export default {
  schema: 'http://localhost:5000/graphql',
  ignoreNoDocuments: true,
  documents: ['src/graphql/**/*.graphql'],
  generates: {
    './src/gql/': {
      documents: ['src/graphql/**/*.graphql'],
      preset: 'client',
      plugins: [],
    },
    // "src/gql/types.ts": {
    //   plugins: ["typescript", "typescript-operations", "typed-document-node"],
    // },
    './graphql.schema.json': {
      plugins: ['introspection'],
    },
  },
};
