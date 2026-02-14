/* eslint-disable */
import * as types from './graphql';
import type { TypedDocumentNode as DocumentNode } from '@graphql-typed-document-node/core';

/**
 * Map of all GraphQL operations in the project.
 *
 * This map has several performance disadvantages:
 * 1. It is not tree-shakeable, so it will include all operations in the project.
 * 2. It is not minifiable, so the string of a GraphQL query will be multiple times inside the bundle.
 * 3. It does not support dead code elimination, so it will add unused operations.
 *
 * Therefore it is highly recommended to use the babel or swc plugin for production.
 * Learn more about it here: https://the-guild.dev/graphql/codegen/plugins/presets/preset-client#reducing-bundle-size
 */
type Documents = {
    "mutation CreateDocument($createDocumentInput: CreateDocumentInput!) {\n  createDocument(createDocumentInput: $createDocumentInput) {\n    id\n    sid\n    content\n    rawContent\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation UpdateDocument($updateDocumentInput: UpdateDocumentInput!) {\n  updateDocument(updateDocumentInput: $updateDocumentInput) {\n    id\n    sid\n    content\n    rawContent\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation DeleteDocument($id: String!) {\n  removeDocument(id: $id) {\n    id\n  }\n}": typeof types.CreateDocumentDocument,
    "mutation CreatePost($createPostInput: CreatePostInput!) {\n  createPost(createPostInput: $createPostInput) {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}\n\nmutation UpdatePost($updatePostInput: UpdatePostInput!) {\n  updatePost(updatePostInput: $updatePostInput) {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}\n\nmutation DeletePost($id: Int!) {\n  removePost(id: $id) {\n    id\n  }\n}": typeof types.CreatePostDocument,
    "query GetMyDocuments {\n  myDocuments {\n    id\n    sid\n    content\n    rawContent\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nquery GetDocument($id: String!) {\n  document(id: $id) {\n    id\n    sid\n    content\n    rawContent\n    authorId\n    createdAt\n    updatedAt\n  }\n}": typeof types.GetMyDocumentsDocument,
    "query GetPosts {\n  posts {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}": typeof types.GetPostsDocument,
};
const documents: Documents = {
    "mutation CreateDocument($createDocumentInput: CreateDocumentInput!) {\n  createDocument(createDocumentInput: $createDocumentInput) {\n    id\n    sid\n    content\n    rawContent\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation UpdateDocument($updateDocumentInput: UpdateDocumentInput!) {\n  updateDocument(updateDocumentInput: $updateDocumentInput) {\n    id\n    sid\n    content\n    rawContent\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation DeleteDocument($id: String!) {\n  removeDocument(id: $id) {\n    id\n  }\n}": types.CreateDocumentDocument,
    "mutation CreatePost($createPostInput: CreatePostInput!) {\n  createPost(createPostInput: $createPostInput) {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}\n\nmutation UpdatePost($updatePostInput: UpdatePostInput!) {\n  updatePost(updatePostInput: $updatePostInput) {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}\n\nmutation DeletePost($id: Int!) {\n  removePost(id: $id) {\n    id\n  }\n}": types.CreatePostDocument,
    "query GetMyDocuments {\n  myDocuments {\n    id\n    sid\n    content\n    rawContent\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nquery GetDocument($id: String!) {\n  document(id: $id) {\n    id\n    sid\n    content\n    rawContent\n    authorId\n    createdAt\n    updatedAt\n  }\n}": types.GetMyDocumentsDocument,
    "query GetPosts {\n  posts {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}": types.GetPostsDocument,
};

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 *
 *
 * @example
 * ```ts
 * const query = graphql(`query GetUser($id: ID!) { user(id: $id) { name } }`);
 * ```
 *
 * The query argument is unknown!
 * Please regenerate the types.
 */
export function graphql(source: string): unknown;

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "mutation CreateDocument($createDocumentInput: CreateDocumentInput!) {\n  createDocument(createDocumentInput: $createDocumentInput) {\n    id\n    sid\n    content\n    rawContent\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation UpdateDocument($updateDocumentInput: UpdateDocumentInput!) {\n  updateDocument(updateDocumentInput: $updateDocumentInput) {\n    id\n    sid\n    content\n    rawContent\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation DeleteDocument($id: String!) {\n  removeDocument(id: $id) {\n    id\n  }\n}"): (typeof documents)["mutation CreateDocument($createDocumentInput: CreateDocumentInput!) {\n  createDocument(createDocumentInput: $createDocumentInput) {\n    id\n    sid\n    content\n    rawContent\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation UpdateDocument($updateDocumentInput: UpdateDocumentInput!) {\n  updateDocument(updateDocumentInput: $updateDocumentInput) {\n    id\n    sid\n    content\n    rawContent\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation DeleteDocument($id: String!) {\n  removeDocument(id: $id) {\n    id\n  }\n}"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "mutation CreatePost($createPostInput: CreatePostInput!) {\n  createPost(createPostInput: $createPostInput) {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}\n\nmutation UpdatePost($updatePostInput: UpdatePostInput!) {\n  updatePost(updatePostInput: $updatePostInput) {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}\n\nmutation DeletePost($id: Int!) {\n  removePost(id: $id) {\n    id\n  }\n}"): (typeof documents)["mutation CreatePost($createPostInput: CreatePostInput!) {\n  createPost(createPostInput: $createPostInput) {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}\n\nmutation UpdatePost($updatePostInput: UpdatePostInput!) {\n  updatePost(updatePostInput: $updatePostInput) {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}\n\nmutation DeletePost($id: Int!) {\n  removePost(id: $id) {\n    id\n  }\n}"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "query GetMyDocuments {\n  myDocuments {\n    id\n    sid\n    content\n    rawContent\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nquery GetDocument($id: String!) {\n  document(id: $id) {\n    id\n    sid\n    content\n    rawContent\n    authorId\n    createdAt\n    updatedAt\n  }\n}"): (typeof documents)["query GetMyDocuments {\n  myDocuments {\n    id\n    sid\n    content\n    rawContent\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nquery GetDocument($id: String!) {\n  document(id: $id) {\n    id\n    sid\n    content\n    rawContent\n    authorId\n    createdAt\n    updatedAt\n  }\n}"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "query GetPosts {\n  posts {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}"): (typeof documents)["query GetPosts {\n  posts {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}"];

export function graphql(source: string) {
  return (documents as any)[source] ?? {};
}

export type DocumentType<TDocumentNode extends DocumentNode<any, any>> = TDocumentNode extends DocumentNode<  infer TType,  any>  ? TType  : never;