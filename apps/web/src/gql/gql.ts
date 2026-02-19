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
    "mutation CreateDocument($createDocumentInput: CreateDocumentInput!) {\n  createDocument(createDocumentInput: $createDocumentInput) {\n    id\n    sid\n    name\n    content\n    rawContent\n    authorId\n    projectId\n    folderId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation UpdateDocument($updateDocumentInput: UpdateDocumentInput!) {\n  updateDocument(updateDocumentInput: $updateDocumentInput) {\n    id\n    sid\n    name\n    content\n    rawContent\n    authorId\n    projectId\n    folderId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation DeleteDocument($id: String!) {\n  removeDocument(id: $id) {\n    id\n  }\n}": typeof types.CreateDocumentDocument,
    "mutation CreateFolder($createFolderInput: CreateFolderInput!) {\n  createFolder(createFolderInput: $createFolderInput) {\n    id\n    name\n    authorId\n    projectId\n    parentId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation UpdateFolder($updateFolderInput: UpdateFolderInput!) {\n  updateFolder(updateFolderInput: $updateFolderInput) {\n    id\n    name\n    authorId\n    projectId\n    parentId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation DeleteFolder($id: String!) {\n  removeFolder(id: $id) {\n    id\n  }\n}": typeof types.CreateFolderDocument,
    "mutation CreatePost($createPostInput: CreatePostInput!) {\n  createPost(createPostInput: $createPostInput) {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}\n\nmutation UpdatePost($updatePostInput: UpdatePostInput!) {\n  updatePost(updatePostInput: $updatePostInput) {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}\n\nmutation DeletePost($id: Int!) {\n  removePost(id: $id) {\n    id\n  }\n}": typeof types.CreatePostDocument,
    "mutation CreateProject($createProjectInput: CreateProjectInput!) {\n  createProject(createProjectInput: $createProjectInput) {\n    id\n    name\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation UpdateProject($updateProjectInput: UpdateProjectInput!) {\n  updateProject(updateProjectInput: $updateProjectInput) {\n    id\n    name\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation DeleteProject($id: String!) {\n  removeProject(id: $id) {\n    id\n  }\n}": typeof types.CreateProjectDocument,
    "query GetMyDocuments($projectId: String) {\n  myDocuments(projectId: $projectId) {\n    id\n    sid\n    name\n    content\n    rawContent\n    authorId\n    projectId\n    folderId\n    createdAt\n    updatedAt\n  }\n}\n\nquery GetDocument($id: String!) {\n  document(id: $id) {\n    id\n    sid\n    name\n    content\n    rawContent\n    authorId\n    projectId\n    folderId\n    createdAt\n    updatedAt\n  }\n}": typeof types.GetMyDocumentsDocument,
    "query GetMyFolders($projectId: String!) {\n  myFolders(projectId: $projectId) {\n    id\n    name\n    authorId\n    projectId\n    parentId\n    createdAt\n    updatedAt\n  }\n}\n\nquery GetFolder($id: String!) {\n  folder(id: $id) {\n    id\n    name\n    authorId\n    projectId\n    parentId\n    createdAt\n    updatedAt\n  }\n}": typeof types.GetMyFoldersDocument,
    "query GetPosts {\n  posts {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}": typeof types.GetPostsDocument,
    "query GetMyProjects {\n  myProjects {\n    id\n    name\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nquery GetProject($id: String!) {\n  project(id: $id) {\n    id\n    name\n    authorId\n    createdAt\n    updatedAt\n  }\n}": typeof types.GetMyProjectsDocument,
};
const documents: Documents = {
    "mutation CreateDocument($createDocumentInput: CreateDocumentInput!) {\n  createDocument(createDocumentInput: $createDocumentInput) {\n    id\n    sid\n    name\n    content\n    rawContent\n    authorId\n    projectId\n    folderId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation UpdateDocument($updateDocumentInput: UpdateDocumentInput!) {\n  updateDocument(updateDocumentInput: $updateDocumentInput) {\n    id\n    sid\n    name\n    content\n    rawContent\n    authorId\n    projectId\n    folderId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation DeleteDocument($id: String!) {\n  removeDocument(id: $id) {\n    id\n  }\n}": types.CreateDocumentDocument,
    "mutation CreateFolder($createFolderInput: CreateFolderInput!) {\n  createFolder(createFolderInput: $createFolderInput) {\n    id\n    name\n    authorId\n    projectId\n    parentId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation UpdateFolder($updateFolderInput: UpdateFolderInput!) {\n  updateFolder(updateFolderInput: $updateFolderInput) {\n    id\n    name\n    authorId\n    projectId\n    parentId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation DeleteFolder($id: String!) {\n  removeFolder(id: $id) {\n    id\n  }\n}": types.CreateFolderDocument,
    "mutation CreatePost($createPostInput: CreatePostInput!) {\n  createPost(createPostInput: $createPostInput) {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}\n\nmutation UpdatePost($updatePostInput: UpdatePostInput!) {\n  updatePost(updatePostInput: $updatePostInput) {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}\n\nmutation DeletePost($id: Int!) {\n  removePost(id: $id) {\n    id\n  }\n}": types.CreatePostDocument,
    "mutation CreateProject($createProjectInput: CreateProjectInput!) {\n  createProject(createProjectInput: $createProjectInput) {\n    id\n    name\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation UpdateProject($updateProjectInput: UpdateProjectInput!) {\n  updateProject(updateProjectInput: $updateProjectInput) {\n    id\n    name\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation DeleteProject($id: String!) {\n  removeProject(id: $id) {\n    id\n  }\n}": types.CreateProjectDocument,
    "query GetMyDocuments($projectId: String) {\n  myDocuments(projectId: $projectId) {\n    id\n    sid\n    name\n    content\n    rawContent\n    authorId\n    projectId\n    folderId\n    createdAt\n    updatedAt\n  }\n}\n\nquery GetDocument($id: String!) {\n  document(id: $id) {\n    id\n    sid\n    name\n    content\n    rawContent\n    authorId\n    projectId\n    folderId\n    createdAt\n    updatedAt\n  }\n}": types.GetMyDocumentsDocument,
    "query GetMyFolders($projectId: String!) {\n  myFolders(projectId: $projectId) {\n    id\n    name\n    authorId\n    projectId\n    parentId\n    createdAt\n    updatedAt\n  }\n}\n\nquery GetFolder($id: String!) {\n  folder(id: $id) {\n    id\n    name\n    authorId\n    projectId\n    parentId\n    createdAt\n    updatedAt\n  }\n}": types.GetMyFoldersDocument,
    "query GetPosts {\n  posts {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}": types.GetPostsDocument,
    "query GetMyProjects {\n  myProjects {\n    id\n    name\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nquery GetProject($id: String!) {\n  project(id: $id) {\n    id\n    name\n    authorId\n    createdAt\n    updatedAt\n  }\n}": types.GetMyProjectsDocument,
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
export function graphql(source: "mutation CreateDocument($createDocumentInput: CreateDocumentInput!) {\n  createDocument(createDocumentInput: $createDocumentInput) {\n    id\n    sid\n    name\n    content\n    rawContent\n    authorId\n    projectId\n    folderId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation UpdateDocument($updateDocumentInput: UpdateDocumentInput!) {\n  updateDocument(updateDocumentInput: $updateDocumentInput) {\n    id\n    sid\n    name\n    content\n    rawContent\n    authorId\n    projectId\n    folderId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation DeleteDocument($id: String!) {\n  removeDocument(id: $id) {\n    id\n  }\n}"): (typeof documents)["mutation CreateDocument($createDocumentInput: CreateDocumentInput!) {\n  createDocument(createDocumentInput: $createDocumentInput) {\n    id\n    sid\n    name\n    content\n    rawContent\n    authorId\n    projectId\n    folderId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation UpdateDocument($updateDocumentInput: UpdateDocumentInput!) {\n  updateDocument(updateDocumentInput: $updateDocumentInput) {\n    id\n    sid\n    name\n    content\n    rawContent\n    authorId\n    projectId\n    folderId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation DeleteDocument($id: String!) {\n  removeDocument(id: $id) {\n    id\n  }\n}"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "mutation CreateFolder($createFolderInput: CreateFolderInput!) {\n  createFolder(createFolderInput: $createFolderInput) {\n    id\n    name\n    authorId\n    projectId\n    parentId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation UpdateFolder($updateFolderInput: UpdateFolderInput!) {\n  updateFolder(updateFolderInput: $updateFolderInput) {\n    id\n    name\n    authorId\n    projectId\n    parentId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation DeleteFolder($id: String!) {\n  removeFolder(id: $id) {\n    id\n  }\n}"): (typeof documents)["mutation CreateFolder($createFolderInput: CreateFolderInput!) {\n  createFolder(createFolderInput: $createFolderInput) {\n    id\n    name\n    authorId\n    projectId\n    parentId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation UpdateFolder($updateFolderInput: UpdateFolderInput!) {\n  updateFolder(updateFolderInput: $updateFolderInput) {\n    id\n    name\n    authorId\n    projectId\n    parentId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation DeleteFolder($id: String!) {\n  removeFolder(id: $id) {\n    id\n  }\n}"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "mutation CreatePost($createPostInput: CreatePostInput!) {\n  createPost(createPostInput: $createPostInput) {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}\n\nmutation UpdatePost($updatePostInput: UpdatePostInput!) {\n  updatePost(updatePostInput: $updatePostInput) {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}\n\nmutation DeletePost($id: Int!) {\n  removePost(id: $id) {\n    id\n  }\n}"): (typeof documents)["mutation CreatePost($createPostInput: CreatePostInput!) {\n  createPost(createPostInput: $createPostInput) {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}\n\nmutation UpdatePost($updatePostInput: UpdatePostInput!) {\n  updatePost(updatePostInput: $updatePostInput) {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}\n\nmutation DeletePost($id: Int!) {\n  removePost(id: $id) {\n    id\n  }\n}"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "mutation CreateProject($createProjectInput: CreateProjectInput!) {\n  createProject(createProjectInput: $createProjectInput) {\n    id\n    name\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation UpdateProject($updateProjectInput: UpdateProjectInput!) {\n  updateProject(updateProjectInput: $updateProjectInput) {\n    id\n    name\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation DeleteProject($id: String!) {\n  removeProject(id: $id) {\n    id\n  }\n}"): (typeof documents)["mutation CreateProject($createProjectInput: CreateProjectInput!) {\n  createProject(createProjectInput: $createProjectInput) {\n    id\n    name\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation UpdateProject($updateProjectInput: UpdateProjectInput!) {\n  updateProject(updateProjectInput: $updateProjectInput) {\n    id\n    name\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nmutation DeleteProject($id: String!) {\n  removeProject(id: $id) {\n    id\n  }\n}"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "query GetMyDocuments($projectId: String) {\n  myDocuments(projectId: $projectId) {\n    id\n    sid\n    name\n    content\n    rawContent\n    authorId\n    projectId\n    folderId\n    createdAt\n    updatedAt\n  }\n}\n\nquery GetDocument($id: String!) {\n  document(id: $id) {\n    id\n    sid\n    name\n    content\n    rawContent\n    authorId\n    projectId\n    folderId\n    createdAt\n    updatedAt\n  }\n}"): (typeof documents)["query GetMyDocuments($projectId: String) {\n  myDocuments(projectId: $projectId) {\n    id\n    sid\n    name\n    content\n    rawContent\n    authorId\n    projectId\n    folderId\n    createdAt\n    updatedAt\n  }\n}\n\nquery GetDocument($id: String!) {\n  document(id: $id) {\n    id\n    sid\n    name\n    content\n    rawContent\n    authorId\n    projectId\n    folderId\n    createdAt\n    updatedAt\n  }\n}"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "query GetMyFolders($projectId: String!) {\n  myFolders(projectId: $projectId) {\n    id\n    name\n    authorId\n    projectId\n    parentId\n    createdAt\n    updatedAt\n  }\n}\n\nquery GetFolder($id: String!) {\n  folder(id: $id) {\n    id\n    name\n    authorId\n    projectId\n    parentId\n    createdAt\n    updatedAt\n  }\n}"): (typeof documents)["query GetMyFolders($projectId: String!) {\n  myFolders(projectId: $projectId) {\n    id\n    name\n    authorId\n    projectId\n    parentId\n    createdAt\n    updatedAt\n  }\n}\n\nquery GetFolder($id: String!) {\n  folder(id: $id) {\n    id\n    name\n    authorId\n    projectId\n    parentId\n    createdAt\n    updatedAt\n  }\n}"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "query GetPosts {\n  posts {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}"): (typeof documents)["query GetPosts {\n  posts {\n    id\n    title\n    content\n    published\n    authorId\n  }\n}"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "query GetMyProjects {\n  myProjects {\n    id\n    name\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nquery GetProject($id: String!) {\n  project(id: $id) {\n    id\n    name\n    authorId\n    createdAt\n    updatedAt\n  }\n}"): (typeof documents)["query GetMyProjects {\n  myProjects {\n    id\n    name\n    authorId\n    createdAt\n    updatedAt\n  }\n}\n\nquery GetProject($id: String!) {\n  project(id: $id) {\n    id\n    name\n    authorId\n    createdAt\n    updatedAt\n  }\n}"];

export function graphql(source: string) {
  return (documents as any)[source] ?? {};
}

export type DocumentType<TDocumentNode extends DocumentNode<any, any>> = TDocumentNode extends DocumentNode<  infer TType,  any>  ? TType  : never;