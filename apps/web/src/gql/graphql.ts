/* eslint-disable */
import type { TypedDocumentNode as DocumentNode } from '@graphql-typed-document-node/core';
export type Maybe<T> = T | null;
export type InputMaybe<T> = T | null | undefined;
export type Exact<T extends { [key: string]: unknown }> = {
  [K in keyof T]: T[K];
};
export type MakeOptional<T, K extends keyof T> = Omit<T, K> & {
  [SubKey in K]?: Maybe<T[SubKey]>;
};
export type MakeMaybe<T, K extends keyof T> = Omit<T, K> & {
  [SubKey in K]: Maybe<T[SubKey]>;
};
export type MakeEmpty<
  T extends { [key: string]: unknown },
  K extends keyof T,
> = { [_ in K]?: never };
export type Incremental<T> =
  | T
  | {
      [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never;
    };
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string };
  String: { input: string; output: string };
  Boolean: { input: boolean; output: boolean };
  Int: { input: number; output: number };
  Float: { input: number; output: number };
  /** A date-time string at UTC, such as 2019-12-03T09:54:33Z, compliant with the date-time format. */
  DateTime: { input: Date; output: Date };
  /** The `JSON` scalar type represents JSON values as specified by [ECMA-404](http://www.ecma-international.org/publications/files/ECMA-ST/ECMA-404.pdf). */
  JSON: { input: any; output: any };
};

export type ActiveWorkspace = {
  __typename?: 'ActiveWorkspace';
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  slug: Scalars['String']['output'];
};

export type ApiKey = {
  __typename?: 'ApiKey';
  createdAt: Scalars['DateTime']['output'];
  expiresAt: Maybe<Scalars['DateTime']['output']>;
  id: Scalars['ID']['output'];
  lastUsedAt: Maybe<Scalars['DateTime']['output']>;
  name: Scalars['String']['output'];
  prefix: Scalars['String']['output'];
  userId: Scalars['String']['output'];
};

export type ApiKeyWithPlaintext = {
  __typename?: 'ApiKeyWithPlaintext';
  createdAt: Scalars['DateTime']['output'];
  expiresAt: Maybe<Scalars['DateTime']['output']>;
  id: Scalars['ID']['output'];
  key: Scalars['String']['output'];
  lastUsedAt: Maybe<Scalars['DateTime']['output']>;
  name: Scalars['String']['output'];
  prefix: Scalars['String']['output'];
  userId: Scalars['String']['output'];
};

export enum BoardType {
  Personal = 'PERSONAL',
  Team = 'TEAM',
}

export type Bookmark = {
  __typename?: 'Bookmark';
  createdAt: Scalars['DateTime']['output'];
  document: Document;
  documentId: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  projectId: Scalars['String']['output'];
  userId: Scalars['String']['output'];
};

export type CreateApiKeyInput = {
  expiresAt?: InputMaybe<Scalars['DateTime']['input']>;
  name: Scalars['String']['input'];
};

export type CreateCommentInput = {
  content: Scalars['String']['input'];
  ticketId: Scalars['ID']['input'];
};

export type CreateDocumentInput = {
  content?: InputMaybe<Scalars['JSON']['input']>;
  folderId?: InputMaybe<Scalars['String']['input']>;
  name: Scalars['String']['input'];
  projectId: Scalars['String']['input'];
  rawContent?: InputMaybe<Scalars['String']['input']>;
};

export type CreateFolderInput = {
  name: Scalars['String']['input'];
  parentId?: InputMaybe<Scalars['String']['input']>;
  projectId: Scalars['String']['input'];
};

export type CreateProjectInput = {
  name: Scalars['String']['input'];
  workspaceId: Scalars['String']['input'];
};

export type CreateTicketInput = {
  assigneeIds?: InputMaybe<Array<Scalars['String']['input']>>;
  description?: InputMaybe<Scalars['String']['input']>;
  dueDate?: InputMaybe<Scalars['DateTime']['input']>;
  priority?: InputMaybe<TicketPriority>;
  projectId: Scalars['String']['input'];
  title: Scalars['String']['input'];
};

export type CurrentUser = {
  __typename?: 'CurrentUser';
  email: Scalars['String']['output'];
  id: Scalars['String']['output'];
  image: Maybe<Scalars['String']['output']>;
  name: Maybe<Scalars['String']['output']>;
};

export type Document = {
  __typename?: 'Document';
  author: Maybe<User>;
  authorId: Scalars['String']['output'];
  content: Maybe<Scalars['JSON']['output']>;
  createdAt: Scalars['DateTime']['output'];
  deletedAt: Maybe<Scalars['DateTime']['output']>;
  folderId: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  isPublic: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
  projectId: Scalars['String']['output'];
  rawContent: Maybe<Scalars['String']['output']>;
  shareToken: Maybe<Scalars['String']['output']>;
  sid: Scalars['Int']['output'];
  updatedAt: Scalars['DateTime']['output'];
  updatedBy: Maybe<Scalars['String']['output']>;
  version: Scalars['Int']['output'];
};

export type DocumentGraph = {
  __typename?: 'DocumentGraph';
  edges: Array<DocumentGraphEdge>;
  nodes: Array<DocumentGraphNode>;
};

export type DocumentGraphEdge = {
  __typename?: 'DocumentGraphEdge';
  sourceId: Scalars['String']['output'];
  targetId: Scalars['String']['output'];
};

export type DocumentGraphNode = {
  __typename?: 'DocumentGraphNode';
  id: Scalars['ID']['output'];
  linkCount: Scalars['Int']['output'];
  name: Scalars['String']['output'];
};

export type DocumentPresenceResult = {
  __typename?: 'DocumentPresenceResult';
  activeUsers: Array<PresenceState>;
  lockedBy: Maybe<Scalars['String']['output']>;
  lockedByName: Maybe<Scalars['String']['output']>;
  locks: Array<LockState>;
};

export type DocumentUpdatedEvent = {
  __typename?: 'DocumentUpdatedEvent';
  documentId: Scalars['String']['output'];
  documentName: Maybe<Scalars['String']['output']>;
  updatedBy: Scalars['String']['output'];
  updatedByName: Maybe<Scalars['String']['output']>;
};

export type Fokera = {
  __typename?: 'Fokera';
  color: Maybe<Scalars['String']['output']>;
  content: Maybe<Scalars['JSON']['output']>;
  createdAt: Scalars['DateTime']['output'];
  height: Scalars['Float']['output'];
  id: Scalars['ID']['output'];
  name: Maybe<Scalars['String']['output']>;
  positionX: Scalars['Float']['output'];
  positionY: Scalars['Float']['output'];
  thoughtBubble: Maybe<ThoughtBubble>;
  thoughtBubbleId: Maybe<Scalars['String']['output']>;
  thoughtsBoard: ThoughtsBoard;
  thoughtsBoardId: Scalars['String']['output'];
  updatedAt: Scalars['DateTime']['output'];
  width: Scalars['Float']['output'];
};

export type Folder = {
  __typename?: 'Folder';
  author: User;
  authorId: Scalars['String']['output'];
  createdAt: Scalars['DateTime']['output'];
  deletedAt: Maybe<Scalars['DateTime']['output']>;
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  parentId: Maybe<Scalars['String']['output']>;
  projectId: Scalars['String']['output'];
  updatedAt: Scalars['DateTime']['output'];
};

export type KanbanTicket = {
  __typename?: 'KanbanTicket';
  assigneeIds: Maybe<Array<Scalars['String']['output']>>;
  assignees: Maybe<Array<User>>;
  attachmentCount: Scalars['Int']['output'];
  attachments: Maybe<Array<TicketAttachment>>;
  author: User;
  authorId: Scalars['String']['output'];
  commentCount: Scalars['Int']['output'];
  comments: Maybe<Array<TicketComment>>;
  createdAt: Scalars['DateTime']['output'];
  description: Maybe<Scalars['JSON']['output']>;
  documentLinks: Maybe<Array<TicketDocumentLink>>;
  dueDate: Maybe<Scalars['DateTime']['output']>;
  fokeraLinks: Maybe<Array<TicketFokeraLink>>;
  id: Scalars['ID']['output'];
  position: Scalars['Int']['output'];
  priority: TicketPriority;
  projectId: Scalars['String']['output'];
  status: TicketStatus;
  title: Scalars['String']['output'];
  updatedAt: Scalars['DateTime']['output'];
  watchers: Maybe<Array<TicketWatcher>>;
};

export type LockState = {
  __typename?: 'LockState';
  blockId: Scalars['String']['output'];
  lastSeen: Scalars['DateTime']['output'];
  name: Scalars['String']['output'];
  userId: Scalars['ID']['output'];
};

export type MemberEntity = {
  __typename?: 'MemberEntity';
  createdAt: Scalars['DateTime']['output'];
  email: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  organizationId: Scalars['String']['output'];
  role: Scalars['String']['output'];
  user: Maybe<User>;
  userId: Scalars['String']['output'];
};

export type MoveTicketInput = {
  id: Scalars['ID']['input'];
  position: Scalars['Int']['input'];
  status: TicketStatus;
};

export type Mutation = {
  __typename?: 'Mutation';
  addTicketAttachment: Scalars['Boolean']['output'];
  addTicketComment: TicketComment;
  assignFokeraToBubble: Fokera;
  clearBoard: Scalars['Boolean']['output'];
  clearCompletedTickets: Scalars['Boolean']['output'];
  confirmUpload: Upload;
  createApiKey: ApiKeyWithPlaintext;
  createDocument: Document;
  createFokera: Fokera;
  createFolder: Folder;
  createKanbanTicket: KanbanTicket;
  createProject: Project;
  createThoughtBubble: ThoughtBubble;
  deleteFokera: Scalars['Boolean']['output'];
  deleteFokeras: Scalars['Boolean']['output'];
  deleteKanbanTicket: Scalars['Boolean']['output'];
  deleteThoughtBubble: Scalars['Boolean']['output'];
  deleteThoughtBubbles: Scalars['Boolean']['output'];
  deleteTicketComment: Scalars['Boolean']['output'];
  deleteUpload: Scalars['Boolean']['output'];
  emptyAllTrash: Scalars['Int']['output'];
  forgotPassword: Scalars['Boolean']['output'];
  generateShareLink: Scalars['String']['output'];
  /** Generate a short-lived one-time token for WebSocket authentication */
  generateWsToken: Scalars['String']['output'];
  getUploadUrl: PresignedUploadResult;
  hardDeleteDocument: Scalars['Boolean']['output'];
  hardDeleteFolder: Scalars['Boolean']['output'];
  hardDeleteProject: Scalars['Boolean']['output'];
  hardDeleteUpload: Scalars['Boolean']['output'];
  importFromPersonalBoard: ThoughtsBoard;
  linkDocumentToTicket: Scalars['Boolean']['output'];
  linkFokeraToTicket: Scalars['Boolean']['output'];
  markAllNotificationsAsRead: Scalars['Boolean']['output'];
  markNotificationAsRead: Maybe<Notification>;
  moveDocument: Document;
  moveFolder: Folder;
  moveKanbanTicket: KanbanTicket;
  removeDocument: Document;
  removeFolder: Folder;
  removePresence: DocumentPresenceResult;
  removeProject: Project;
  removeTicketAttachment: Scalars['Boolean']['output'];
  removeUser: User;
  renameDocument: Document;
  renameFolder: Folder;
  renameProject: Project;
  reorderDocuments: Array<Document>;
  resendVerificationEmail: Scalars['Boolean']['output'];
  resetPassword: Scalars['Boolean']['output'];
  restoreDocument: Document;
  restoreFolder: Folder;
  restoreProject: Project;
  restoreUpload: Scalars['Boolean']['output'];
  revokeApiKey: Scalars['Boolean']['output'];
  revokeShareLink: Scalars['Boolean']['output'];
  syncDocumentBlocks: Document;
  syncDocumentLinks: Scalars['Boolean']['output'];
  toggleBoardPublic: ThoughtsBoard;
  toggleBookmark: Scalars['Boolean']['output'];
  toggleTicketWatcher: Scalars['Boolean']['output'];
  unlinkDocumentFromTicket: Scalars['Boolean']['output'];
  unlinkFokeraFromTicket: Scalars['Boolean']['output'];
  updateBoardStrings: ThoughtsBoard;
  updateDocument: Document;
  updateFokeraColor: Fokera;
  updateFokeraContent: Fokera;
  updateFokeraName: Fokera;
  updateFokeraPosition: Fokera;
  updateFokeraSize: Fokera;
  updateFolder: Folder;
  updateKanbanTicket: KanbanTicket;
  updatePresence: DocumentPresenceResult;
  updateProject: Project;
  updateThoughtBubble: ThoughtBubble;
  updateThoughtBubblePosition: ThoughtBubble;
  updateThoughtBubbleSize: ThoughtBubble;
  updateUpload: Upload;
  updateUser: User;
};

export type MutationAddTicketAttachmentArgs = {
  ticketId: Scalars['ID']['input'];
  uploadId: Scalars['ID']['input'];
};

export type MutationAddTicketCommentArgs = {
  input: CreateCommentInput;
};

export type MutationAssignFokeraToBubbleArgs = {
  bubbleId?: InputMaybe<Scalars['ID']['input']>;
  fokeraId: Scalars['ID']['input'];
};

export type MutationClearBoardArgs = {
  boardId: Scalars['ID']['input'];
};

export type MutationClearCompletedTicketsArgs = {
  projectId: Scalars['String']['input'];
};

export type MutationConfirmUploadArgs = {
  context: UploadContext;
  documentId?: InputMaybe<Scalars['String']['input']>;
  filename: Scalars['String']['input'];
  key: Scalars['String']['input'];
  mimeType: Scalars['String']['input'];
  projectId?: InputMaybe<Scalars['String']['input']>;
  size: Scalars['Int']['input'];
};

export type MutationCreateApiKeyArgs = {
  input: CreateApiKeyInput;
};

export type MutationCreateDocumentArgs = {
  createDocumentInput: CreateDocumentInput;
};

export type MutationCreateFokeraArgs = {
  name?: InputMaybe<Scalars['String']['input']>;
  positionX: Scalars['Float']['input'];
  positionY: Scalars['Float']['input'];
  thoughtsBoardId: Scalars['ID']['input'];
};

export type MutationCreateFolderArgs = {
  createFolderInput: CreateFolderInput;
};

export type MutationCreateKanbanTicketArgs = {
  input: CreateTicketInput;
};

export type MutationCreateProjectArgs = {
  createProjectInput: CreateProjectInput;
};

export type MutationCreateThoughtBubbleArgs = {
  label?: InputMaybe<Scalars['String']['input']>;
  positionX: Scalars['Float']['input'];
  positionY: Scalars['Float']['input'];
  thoughtBubbleId?: InputMaybe<Scalars['ID']['input']>;
  thoughtsBoardId: Scalars['ID']['input'];
};

export type MutationDeleteFokeraArgs = {
  boardId: Scalars['ID']['input'];
  id: Scalars['ID']['input'];
  strings: Array<RedStringInput>;
};

export type MutationDeleteFokerasArgs = {
  boardId: Scalars['ID']['input'];
  ids: Array<Scalars['ID']['input']>;
  strings: Array<RedStringInput>;
};

export type MutationDeleteKanbanTicketArgs = {
  id: Scalars['ID']['input'];
};

export type MutationDeleteThoughtBubbleArgs = {
  deleteFokeras: Scalars['Boolean']['input'];
  id: Scalars['ID']['input'];
};

export type MutationDeleteThoughtBubblesArgs = {
  deleteFokeras: Scalars['Boolean']['input'];
  ids: Array<Scalars['ID']['input']>;
};

export type MutationDeleteTicketCommentArgs = {
  id: Scalars['ID']['input'];
};

export type MutationDeleteUploadArgs = {
  id: Scalars['ID']['input'];
};

export type MutationEmptyAllTrashArgs = {
  workspaceId?: InputMaybe<Scalars['ID']['input']>;
};

export type MutationForgotPasswordArgs = {
  email: Scalars['String']['input'];
};

export type MutationGenerateShareLinkArgs = {
  id: Scalars['String']['input'];
};

export type MutationGetUploadUrlArgs = {
  context: UploadContext;
  filename: Scalars['String']['input'];
  mimeType: Scalars['String']['input'];
  size: Scalars['Int']['input'];
  workspaceId?: InputMaybe<Scalars['String']['input']>;
};

export type MutationHardDeleteDocumentArgs = {
  id: Scalars['ID']['input'];
};

export type MutationHardDeleteFolderArgs = {
  id: Scalars['ID']['input'];
};

export type MutationHardDeleteProjectArgs = {
  id: Scalars['ID']['input'];
};

export type MutationHardDeleteUploadArgs = {
  id: Scalars['ID']['input'];
};

export type MutationImportFromPersonalBoardArgs = {
  bubbleIds?: InputMaybe<Array<Scalars['String']['input']>>;
  fokeraIds?: InputMaybe<Array<Scalars['String']['input']>>;
  projectId: Scalars['String']['input'];
};

export type MutationLinkDocumentToTicketArgs = {
  documentId: Scalars['ID']['input'];
  ticketId: Scalars['ID']['input'];
};

export type MutationLinkFokeraToTicketArgs = {
  fokeraId: Scalars['ID']['input'];
  ticketId: Scalars['ID']['input'];
};

export type MutationMarkAllNotificationsAsReadArgs = {
  userId: Scalars['ID']['input'];
};

export type MutationMarkNotificationAsReadArgs = {
  id: Scalars['ID']['input'];
};

export type MutationMoveDocumentArgs = {
  folderId?: InputMaybe<Scalars['String']['input']>;
  id: Scalars['String']['input'];
};

export type MutationMoveFolderArgs = {
  id: Scalars['String']['input'];
  parentId?: InputMaybe<Scalars['String']['input']>;
};

export type MutationMoveKanbanTicketArgs = {
  input: MoveTicketInput;
};

export type MutationRemoveDocumentArgs = {
  id: Scalars['String']['input'];
};

export type MutationRemoveFolderArgs = {
  id: Scalars['String']['input'];
};

export type MutationRemovePresenceArgs = {
  docId: Scalars['String']['input'];
};

export type MutationRemoveProjectArgs = {
  id: Scalars['String']['input'];
};

export type MutationRemoveTicketAttachmentArgs = {
  ticketId: Scalars['ID']['input'];
  uploadId: Scalars['ID']['input'];
};

export type MutationRemoveUserArgs = {
  id: Scalars['ID']['input'];
};

export type MutationRenameDocumentArgs = {
  renameDocumentInput: RenameDocumentInput;
};

export type MutationRenameFolderArgs = {
  renameFolderInput: RenameFolderInput;
};

export type MutationRenameProjectArgs = {
  renameProjectInput: RenameProjectInput;
};

export type MutationReorderDocumentsArgs = {
  input: Array<ReorderDocumentInput>;
};

export type MutationResetPasswordArgs = {
  newPassword: Scalars['String']['input'];
  token: Scalars['String']['input'];
};

export type MutationRestoreDocumentArgs = {
  id: Scalars['String']['input'];
};

export type MutationRestoreFolderArgs = {
  id: Scalars['String']['input'];
};

export type MutationRestoreProjectArgs = {
  id: Scalars['String']['input'];
};

export type MutationRestoreUploadArgs = {
  id: Scalars['ID']['input'];
};

export type MutationRevokeApiKeyArgs = {
  id: Scalars['String']['input'];
};

export type MutationRevokeShareLinkArgs = {
  id: Scalars['String']['input'];
};

export type MutationSyncDocumentBlocksArgs = {
  input: SyncDocumentBlocksInput;
};

export type MutationSyncDocumentLinksArgs = {
  newTargetIds: Array<Scalars['String']['input']>;
  projectId: Scalars['String']['input'];
  sourceId: Scalars['String']['input'];
};

export type MutationToggleBoardPublicArgs = {
  boardId: Scalars['ID']['input'];
  isPublic: Scalars['Boolean']['input'];
};

export type MutationToggleBookmarkArgs = {
  documentId: Scalars['String']['input'];
};

export type MutationToggleTicketWatcherArgs = {
  ticketId: Scalars['ID']['input'];
  userId: Scalars['ID']['input'];
};

export type MutationUnlinkDocumentFromTicketArgs = {
  documentId: Scalars['ID']['input'];
  ticketId: Scalars['ID']['input'];
};

export type MutationUnlinkFokeraFromTicketArgs = {
  fokeraId: Scalars['ID']['input'];
  ticketId: Scalars['ID']['input'];
};

export type MutationUpdateBoardStringsArgs = {
  boardId: Scalars['ID']['input'];
  strings: Array<RedStringInput>;
};

export type MutationUpdateDocumentArgs = {
  updateDocumentInput: UpdateDocumentInput;
};

export type MutationUpdateFokeraColorArgs = {
  color?: InputMaybe<Scalars['String']['input']>;
  id: Scalars['ID']['input'];
};

export type MutationUpdateFokeraContentArgs = {
  content: Scalars['JSON']['input'];
  id: Scalars['ID']['input'];
};

export type MutationUpdateFokeraNameArgs = {
  id: Scalars['ID']['input'];
  name: Scalars['String']['input'];
};

export type MutationUpdateFokeraPositionArgs = {
  id: Scalars['ID']['input'];
  positionX: Scalars['Float']['input'];
  positionY: Scalars['Float']['input'];
  thoughtBubbleId?: InputMaybe<Scalars['ID']['input']>;
};

export type MutationUpdateFokeraSizeArgs = {
  height: Scalars['Float']['input'];
  id: Scalars['ID']['input'];
  width: Scalars['Float']['input'];
};

export type MutationUpdateFolderArgs = {
  updateFolderInput: UpdateFolderInput;
};

export type MutationUpdateKanbanTicketArgs = {
  input: UpdateTicketInput;
};

export type MutationUpdatePresenceArgs = {
  input: UpdatePresenceInput;
};

export type MutationUpdateProjectArgs = {
  updateProjectInput: UpdateProjectInput;
};

export type MutationUpdateThoughtBubbleArgs = {
  color?: InputMaybe<Scalars['String']['input']>;
  id: Scalars['ID']['input'];
  label?: InputMaybe<Scalars['String']['input']>;
  thoughtBubbleId?: InputMaybe<Scalars['ID']['input']>;
};

export type MutationUpdateThoughtBubblePositionArgs = {
  id: Scalars['ID']['input'];
  positionX: Scalars['Float']['input'];
  positionY: Scalars['Float']['input'];
  thoughtBubbleId?: InputMaybe<Scalars['ID']['input']>;
};

export type MutationUpdateThoughtBubbleSizeArgs = {
  height: Scalars['Float']['input'];
  id: Scalars['ID']['input'];
  width: Scalars['Float']['input'];
};

export type MutationUpdateUploadArgs = {
  input: UpdateUploadInput;
};

export type MutationUpdateUserArgs = {
  updateUserInput: UpdateUserInput;
};

export type Notification = {
  __typename?: 'Notification';
  action: Maybe<Scalars['String']['output']>;
  actorId: Scalars['ID']['output'];
  actorName: Scalars['String']['output'];
  boardId: Maybe<Scalars['ID']['output']>;
  createdAt: Scalars['DateTime']['output'];
  docId: Maybe<Scalars['ID']['output']>;
  docName: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  message: Maybe<Scalars['String']['output']>;
  metadata: Maybe<Scalars['JSON']['output']>;
  priority: Maybe<Scalars['String']['output']>;
  projectId: Maybe<Scalars['ID']['output']>;
  read: Scalars['Boolean']['output'];
  ticketId: Maybe<Scalars['ID']['output']>;
  ticketTitle: Maybe<Scalars['String']['output']>;
  type: Scalars['String']['output'];
  userId: Scalars['ID']['output'];
};

export type OrganizationEntity = {
  __typename?: 'OrganizationEntity';
  createdAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  logo: Maybe<Scalars['String']['output']>;
  metadata: Maybe<Scalars['String']['output']>;
  name: Scalars['String']['output'];
  slug: Scalars['String']['output'];
};

export type PinnedItem = {
  __typename?: 'PinnedItem';
  id: Scalars['ID']['output'];
  title: Scalars['String']['output'];
  type: Scalars['String']['output'];
};

export type PresenceState = {
  __typename?: 'PresenceState';
  blockId: Scalars['String']['output'];
  lastSeen: Scalars['DateTime']['output'];
  name: Scalars['String']['output'];
  userId: Scalars['ID']['output'];
};

export type PresignedUploadResult = {
  __typename?: 'PresignedUploadResult';
  key: Scalars['String']['output'];
  token: Scalars['String']['output'];
  uploadUrl: Scalars['String']['output'];
};

export type Project = {
  __typename?: 'Project';
  author: User;
  authorId: Scalars['String']['output'];
  createdAt: Scalars['DateTime']['output'];
  deletedAt: Maybe<Scalars['DateTime']['output']>;
  documentCount: Scalars['Int']['output'];
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  organizationId: Scalars['String']['output'];
  position: Scalars['Int']['output'];
  updatedAt: Scalars['DateTime']['output'];
};

export type Query = {
  __typename?: 'Query';
  apiKeys: Array<ApiKey>;
  deletedDocuments: Array<Document>;
  deletedFolders: Array<Folder>;
  deletedProjects: Array<Project>;
  deletedUploads: Array<Upload>;
  document: Document;
  documentAttachments: Array<Upload>;
  documentBacklinks: Array<Document>;
  documentBySid: Document;
  documentGraph: DocumentGraph;
  documentOutgoingLinks: Array<Document>;
  folder: Folder;
  getNotifications: Array<Notification>;
  hello: Scalars['String']['output'];
  helloUser: Scalars['String']['output'];
  kanbanTicket: KanbanTicket;
  kanbanTickets: Array<KanbanTicket>;
  /** Get the current authenticated user */
  me: CurrentUser;
  myBookmarks: Array<Bookmark>;
  myDocuments: Array<Document>;
  myFokeras: Array<Fokera>;
  myFolders: Array<Folder>;
  myOrganizations: Array<OrganizationEntity>;
  myProjects: Array<Project>;
  organization: Maybe<OrganizationEntity>;
  personalThoughtsBoard: ThoughtsBoard;
  project: Project;
  projectAttachments: Array<Upload>;
  publicDocument: Maybe<Document>;
  resolveResource: Maybe<ResolvedResource>;
  searchWorkspace: Array<SearchResult>;
  thoughtsBoard: ThoughtsBoard;
  user: User;
  users: Array<User>;
  workspaceContext: WorkspaceContextType;
  workspaceMembers: Array<MemberEntity>;
};

export type QueryDeletedDocumentsArgs = {
  workspaceId: Scalars['String']['input'];
};

export type QueryDeletedFoldersArgs = {
  workspaceId: Scalars['String']['input'];
};

export type QueryDeletedProjectsArgs = {
  workspaceId: Scalars['String']['input'];
};

export type QueryDeletedUploadsArgs = {
  workspaceId: Scalars['String']['input'];
};

export type QueryDocumentArgs = {
  id: Scalars['String']['input'];
};

export type QueryDocumentAttachmentsArgs = {
  documentId: Scalars['ID']['input'];
};

export type QueryDocumentBacklinksArgs = {
  documentId: Scalars['String']['input'];
};

export type QueryDocumentBySidArgs = {
  sid: Scalars['Int']['input'];
};

export type QueryDocumentGraphArgs = {
  projectId: Scalars['String']['input'];
  workspaceId: Scalars['String']['input'];
};

export type QueryDocumentOutgoingLinksArgs = {
  documentId: Scalars['String']['input'];
};

export type QueryFolderArgs = {
  id: Scalars['String']['input'];
};

export type QueryGetNotificationsArgs = {
  userId: Scalars['ID']['input'];
};

export type QueryHelloUserArgs = {
  name: Scalars['String']['input'];
};

export type QueryKanbanTicketArgs = {
  id: Scalars['String']['input'];
};

export type QueryKanbanTicketsArgs = {
  projectId: Scalars['String']['input'];
};

export type QueryMyBookmarksArgs = {
  projectId?: InputMaybe<Scalars['String']['input']>;
};

export type QueryMyDocumentsArgs = {
  projectId?: InputMaybe<Scalars['String']['input']>;
  workspaceId: Scalars['String']['input'];
};

export type QueryMyFokerasArgs = {
  projectId?: InputMaybe<Scalars['String']['input']>;
  workspaceId: Scalars['String']['input'];
};

export type QueryMyFoldersArgs = {
  projectId: Scalars['String']['input'];
};

export type QueryMyProjectsArgs = {
  workspaceId: Scalars['String']['input'];
};

export type QueryOrganizationArgs = {
  id: Scalars['String']['input'];
};

export type QueryProjectArgs = {
  id: Scalars['String']['input'];
};

export type QueryProjectAttachmentsArgs = {
  projectId: Scalars['ID']['input'];
};

export type QueryPublicDocumentArgs = {
  shareToken: Scalars['String']['input'];
};

export type QueryResolveResourceArgs = {
  hint: Scalars['String']['input'];
  projectId?: InputMaybe<Scalars['String']['input']>;
  type: Scalars['String']['input'];
  workspaceId?: InputMaybe<Scalars['String']['input']>;
};

export type QuerySearchWorkspaceArgs = {
  limit?: InputMaybe<Scalars['Int']['input']>;
  query: Scalars['String']['input'];
  type?: InputMaybe<Scalars['String']['input']>;
  workspaceId?: InputMaybe<Scalars['String']['input']>;
};

export type QueryThoughtsBoardArgs = {
  projectId?: InputMaybe<Scalars['ID']['input']>;
  shareToken?: InputMaybe<Scalars['String']['input']>;
};

export type QueryUserArgs = {
  id: Scalars['ID']['input'];
};

export type QueryWorkspaceMembersArgs = {
  workspaceId: Scalars['String']['input'];
};

export type RecentItem = {
  __typename?: 'RecentItem';
  id: Scalars['ID']['output'];
  title: Scalars['String']['output'];
  type: Scalars['String']['output'];
  updatedAt: Scalars['String']['output'];
};

export type RedStringInput = {
  fromFokeraId: Scalars['String']['input'];
  id: Scalars['String']['input'];
  sourceHandle?: InputMaybe<Scalars['String']['input']>;
  targetHandle?: InputMaybe<Scalars['String']['input']>;
  toFokeraId: Scalars['String']['input'];
};

export type RenameDocumentInput = {
  id: Scalars['String']['input'];
  name: Scalars['String']['input'];
};

export type RenameFolderInput = {
  id: Scalars['String']['input'];
  name: Scalars['String']['input'];
};

export type RenameProjectInput = {
  id: Scalars['String']['input'];
  name: Scalars['String']['input'];
};

export type ReorderDocumentInput = {
  id: Scalars['String']['input'];
  order: Scalars['Int']['input'];
};

export type ResolvedResource = {
  __typename?: 'ResolvedResource';
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
};

export type SearchResult = {
  __typename?: 'SearchResult';
  excerpt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  priority: Maybe<Scalars['String']['output']>;
  projectId: Maybe<Scalars['String']['output']>;
  status: Maybe<Scalars['String']['output']>;
  title: Scalars['String']['output'];
  type: Scalars['String']['output'];
  updatedAt: Maybe<Scalars['String']['output']>;
};

export type Subscription = {
  __typename?: 'Subscription';
  documentUpdated: DocumentUpdatedEvent;
  onNotification: Notification;
  presenceChanged: DocumentPresenceResult;
  ticketUpdated: TicketUpdatedEvent;
};

export type SubscriptionDocumentUpdatedArgs = {
  documentId: Scalars['String']['input'];
};

export type SubscriptionOnNotificationArgs = {
  userId: Scalars['ID']['input'];
};

export type SubscriptionPresenceChangedArgs = {
  docId: Scalars['String']['input'];
};

export type SubscriptionTicketUpdatedArgs = {
  ticketId: Scalars['ID']['input'];
};

export type SyncDocumentBlocksInput = {
  changes: Array<Scalars['JSON']['input']>;
  clientVersion: Scalars['Int']['input'];
  docId: Scalars['String']['input'];
};

export type ThoughtBubble = {
  __typename?: 'ThoughtBubble';
  color: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['DateTime']['output'];
  fokeras: Array<Fokera>;
  height: Scalars['Float']['output'];
  id: Scalars['ID']['output'];
  label: Maybe<Scalars['String']['output']>;
  positionX: Scalars['Float']['output'];
  positionY: Scalars['Float']['output'];
  subBubbles: Array<ThoughtBubble>;
  thoughtBubbleId: Maybe<Scalars['ID']['output']>;
  thoughtsBoard: ThoughtsBoard;
  thoughtsBoardId: Scalars['String']['output'];
  updatedAt: Scalars['DateTime']['output'];
  width: Scalars['Float']['output'];
};

export type ThoughtsBoard = {
  __typename?: 'ThoughtsBoard';
  bubbles: Array<ThoughtBubble>;
  fokeras: Array<Fokera>;
  id: Scalars['ID']['output'];
  isPublic: Scalars['Boolean']['output'];
  projectId: Maybe<Scalars['String']['output']>;
  shareToken: Maybe<Scalars['String']['output']>;
  strings: Scalars['JSON']['output'];
  type: BoardType;
  updatedAt: Scalars['DateTime']['output'];
  userId: Maybe<Scalars['String']['output']>;
};

export type TicketAttachment = {
  __typename?: 'TicketAttachment';
  id: Scalars['ID']['output'];
  ticketId: Scalars['String']['output'];
  upload: Upload;
  uploadId: Scalars['String']['output'];
};

export type TicketComment = {
  __typename?: 'TicketComment';
  author: User;
  authorId: Scalars['String']['output'];
  content: Scalars['String']['output'];
  createdAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  ticketId: Scalars['String']['output'];
  updatedAt: Scalars['DateTime']['output'];
};

export type TicketDocumentLink = {
  __typename?: 'TicketDocumentLink';
  document: Document;
  documentId: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  ticketId: Scalars['String']['output'];
};

export type TicketFokeraLink = {
  __typename?: 'TicketFokeraLink';
  fokera: Fokera;
  fokeraId: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  ticketId: Scalars['String']['output'];
};

export enum TicketPriority {
  High = 'HIGH',
  Low = 'LOW',
  Medium = 'MEDIUM',
  Urgent = 'URGENT',
}

export enum TicketStatus {
  Completed = 'COMPLETED',
  InProgress = 'IN_PROGRESS',
  InReview = 'IN_REVIEW',
  Todo = 'TODO',
}

export type TicketUpdatedEvent = {
  __typename?: 'TicketUpdatedEvent';
  changeType: Scalars['String']['output'];
  ticketId: Scalars['ID']['output'];
  ticketTitle: Scalars['String']['output'];
  updatedBy: Scalars['String']['output'];
  updatedByName: Scalars['String']['output'];
};

export type TicketWatcher = {
  __typename?: 'TicketWatcher';
  id: Scalars['ID']['output'];
  ticketId: Scalars['String']['output'];
  user: User;
  userId: Scalars['String']['output'];
};

export type UpdateDocumentInput = {
  content?: InputMaybe<Scalars['JSON']['input']>;
  folderId?: InputMaybe<Scalars['String']['input']>;
  id: Scalars['ID']['input'];
  name?: InputMaybe<Scalars['String']['input']>;
  projectId?: InputMaybe<Scalars['String']['input']>;
  rawContent?: InputMaybe<Scalars['String']['input']>;
};

export type UpdateFolderInput = {
  id: Scalars['String']['input'];
  name?: InputMaybe<Scalars['String']['input']>;
  parentId?: InputMaybe<Scalars['String']['input']>;
  projectId?: InputMaybe<Scalars['String']['input']>;
};

export type UpdatePresenceInput = {
  blockId: Scalars['String']['input'];
  docId: Scalars['ID']['input'];
  name: Scalars['String']['input'];
};

export type UpdateProjectInput = {
  id: Scalars['String']['input'];
  name?: InputMaybe<Scalars['String']['input']>;
  workspaceId?: InputMaybe<Scalars['String']['input']>;
};

export type UpdateTicketInput = {
  assigneeIds?: InputMaybe<Array<Scalars['String']['input']>>;
  description?: InputMaybe<Scalars['String']['input']>;
  dueDate?: InputMaybe<Scalars['DateTime']['input']>;
  id: Scalars['ID']['input'];
  priority?: InputMaybe<TicketPriority>;
  status?: InputMaybe<TicketStatus>;
  title?: InputMaybe<Scalars['String']['input']>;
};

export type UpdateUploadInput = {
  filename?: InputMaybe<Scalars['String']['input']>;
  folderId?: InputMaybe<Scalars['String']['input']>;
  id: Scalars['ID']['input'];
};

export type UpdateUserInput = {
  email?: InputMaybe<Scalars['String']['input']>;
  id: Scalars['ID']['input'];
  name?: InputMaybe<Scalars['String']['input']>;
};

export type Upload = {
  __typename?: 'Upload';
  context: UploadContext;
  createdAt: Scalars['DateTime']['output'];
  deletedAt: Maybe<Scalars['DateTime']['output']>;
  documentId: Maybe<Scalars['String']['output']>;
  filename: Scalars['String']['output'];
  folderId: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  key: Scalars['String']['output'];
  mimeType: Scalars['String']['output'];
  projectId: Maybe<Scalars['String']['output']>;
  size: Scalars['Int']['output'];
  type: UploadType;
  uploadedBy: Scalars['String']['output'];
  url: Scalars['String']['output'];
  user: User;
};

export enum UploadContext {
  DocumentAttachment = 'DOCUMENT_ATTACHMENT',
  EditorInline = 'EDITOR_INLINE',
  TicketAttachment = 'TICKET_ATTACHMENT',
  UserAvatar = 'USER_AVATAR',
}

export enum UploadType {
  File = 'FILE',
  Image = 'IMAGE',
  Video = 'VIDEO',
}

export type User = {
  __typename?: 'User';
  /** When the user was created */
  createdAt: Scalars['DateTime']['output'];
  /** The email address of the user */
  email: Maybe<Scalars['String']['output']>;
  /** Whether the email is verified */
  emailVerified: Scalars['Boolean']['output'];
  /** The unique identifier of the user */
  id: Scalars['ID']['output'];
  /** The profile image URL */
  image: Maybe<Scalars['String']['output']>;
  /** The name of the user */
  name: Maybe<Scalars['String']['output']>;
  /** When the user was last updated */
  updatedAt: Scalars['DateTime']['output'];
};

export type WorkspaceContextType = {
  __typename?: 'WorkspaceContextType';
  active_workspace: Maybe<ActiveWorkspace>;
  pinned: Array<PinnedItem>;
  recent: Array<RecentItem>;
};

export type ForgotPasswordMutationVariables = Exact<{
  email: Scalars['String']['input'];
}>;

export type ForgotPasswordMutation = {
  __typename?: 'Mutation';
  forgotPassword: boolean;
};

export type ResetPasswordPageMutationVariables = Exact<{
  token: Scalars['String']['input'];
  newPassword: Scalars['String']['input'];
}>;

export type ResetPasswordPageMutation = {
  __typename?: 'Mutation';
  resetPassword: boolean;
};

export type ResendVerificationEmailPageMutationVariables = Exact<{
  [key: string]: never;
}>;

export type ResendVerificationEmailPageMutation = {
  __typename?: 'Mutation';
  resendVerificationEmail: boolean;
};

export type ListApiKeysQueryVariables = Exact<{ [key: string]: never }>;

export type ListApiKeysQuery = {
  __typename?: 'Query';
  apiKeys: Array<{
    __typename?: 'ApiKey';
    id: string;
    name: string;
    prefix: string;
    lastUsedAt: Date | null;
    createdAt: Date;
    expiresAt: Date | null;
  }>;
};

export type CreateApiKeyMutationVariables = Exact<{
  input: CreateApiKeyInput;
}>;

export type CreateApiKeyMutation = {
  __typename?: 'Mutation';
  createApiKey: {
    __typename?: 'ApiKeyWithPlaintext';
    id: string;
    name: string;
    key: string;
  };
};

export type RevokeApiKeyMutationVariables = Exact<{
  id: Scalars['String']['input'];
}>;

export type RevokeApiKeyMutation = {
  __typename?: 'Mutation';
  revokeApiKey: boolean;
};

export type ResendVerificationEmailInNoticeMutationVariables = Exact<{
  [key: string]: never;
}>;

export type ResendVerificationEmailInNoticeMutation = {
  __typename?: 'Mutation';
  resendVerificationEmail: boolean;
};

export type ToggleBookmarkMutationVariables = Exact<{
  documentId: Scalars['String']['input'];
}>;

export type ToggleBookmarkMutation = {
  __typename?: 'Mutation';
  toggleBookmark: boolean;
};

export type CreateDocumentMutationVariables = Exact<{
  createDocumentInput: CreateDocumentInput;
}>;

export type CreateDocumentMutation = {
  __typename?: 'Mutation';
  createDocument: {
    __typename?: 'Document';
    id: string;
    sid: number;
    name: string;
    content: any | null;
    rawContent: string | null;
    authorId: string;
    projectId: string;
    folderId: string | null;
    createdAt: Date;
    updatedAt: Date;
    version: number;
  };
};

export type RenameDocumentMutationVariables = Exact<{
  renameDocumentInput: RenameDocumentInput;
}>;

export type RenameDocumentMutation = {
  __typename?: 'Mutation';
  renameDocument: { __typename?: 'Document'; id: string; name: string };
};

export type UpdateDocumentMutationVariables = Exact<{
  updateDocumentInput: UpdateDocumentInput;
}>;

export type UpdateDocumentMutation = {
  __typename?: 'Mutation';
  updateDocument: {
    __typename?: 'Document';
    id: string;
    sid: number;
    name: string;
    content: any | null;
    rawContent: string | null;
    authorId: string;
    projectId: string;
    folderId: string | null;
    createdAt: Date;
    updatedAt: Date;
    version: number;
  };
};

export type DeleteDocumentMutationVariables = Exact<{
  id: Scalars['String']['input'];
}>;

export type DeleteDocumentMutation = {
  __typename?: 'Mutation';
  removeDocument: { __typename?: 'Document'; id: string };
};

export type SyncDocumentLinksMutationVariables = Exact<{
  sourceId: Scalars['String']['input'];
  projectId: Scalars['String']['input'];
  newTargetIds: Array<Scalars['String']['input']> | Scalars['String']['input'];
}>;

export type SyncDocumentLinksMutation = {
  __typename?: 'Mutation';
  syncDocumentLinks: boolean;
};

export type MoveDocumentMutationVariables = Exact<{
  id: Scalars['String']['input'];
  folderId?: InputMaybe<Scalars['String']['input']>;
}>;

export type MoveDocumentMutation = {
  __typename?: 'Mutation';
  moveDocument: {
    __typename?: 'Document';
    id: string;
    folderId: string | null;
  };
};

export type RestoreDocumentMutationVariables = Exact<{
  id: Scalars['String']['input'];
}>;

export type RestoreDocumentMutation = {
  __typename?: 'Mutation';
  restoreDocument: { __typename?: 'Document'; id: string; name: string };
};

export type GenerateShareLinkMutationVariables = Exact<{
  id: Scalars['String']['input'];
}>;

export type GenerateShareLinkMutation = {
  __typename?: 'Mutation';
  generateShareLink: string;
};

export type RevokeShareLinkMutationVariables = Exact<{
  id: Scalars['String']['input'];
}>;

export type RevokeShareLinkMutation = {
  __typename?: 'Mutation';
  revokeShareLink: boolean;
};

export type SyncDocumentBlocksMutationVariables = Exact<{
  input: SyncDocumentBlocksInput;
}>;

export type SyncDocumentBlocksMutation = {
  __typename?: 'Mutation';
  syncDocumentBlocks: {
    __typename?: 'Document';
    id: string;
    version: number;
    content: any | null;
  };
};

export type CreateFolderMutationVariables = Exact<{
  createFolderInput: CreateFolderInput;
}>;

export type CreateFolderMutation = {
  __typename?: 'Mutation';
  createFolder: {
    __typename?: 'Folder';
    id: string;
    name: string;
    authorId: string;
    projectId: string;
    parentId: string | null;
    createdAt: Date;
    updatedAt: Date;
  };
};

export type RenameFolderMutationVariables = Exact<{
  renameFolderInput: RenameFolderInput;
}>;

export type RenameFolderMutation = {
  __typename?: 'Mutation';
  renameFolder: { __typename?: 'Folder'; id: string; name: string };
};

export type UpdateFolderMutationVariables = Exact<{
  updateFolderInput: UpdateFolderInput;
}>;

export type UpdateFolderMutation = {
  __typename?: 'Mutation';
  updateFolder: {
    __typename?: 'Folder';
    id: string;
    name: string;
    authorId: string;
    projectId: string;
    parentId: string | null;
    createdAt: Date;
    updatedAt: Date;
  };
};

export type DeleteFolderMutationVariables = Exact<{
  id: Scalars['String']['input'];
}>;

export type DeleteFolderMutation = {
  __typename?: 'Mutation';
  removeFolder: { __typename?: 'Folder'; id: string };
};

export type MoveFolderMutationVariables = Exact<{
  id: Scalars['String']['input'];
  parentId?: InputMaybe<Scalars['String']['input']>;
}>;

export type MoveFolderMutation = {
  __typename?: 'Mutation';
  moveFolder: { __typename?: 'Folder'; id: string; parentId: string | null };
};

export type RestoreFolderMutationVariables = Exact<{
  id: Scalars['String']['input'];
}>;

export type RestoreFolderMutation = {
  __typename?: 'Mutation';
  restoreFolder: { __typename?: 'Folder'; id: string; name: string };
};

export type CreateKanbanTicketMutationVariables = Exact<{
  input: CreateTicketInput;
}>;

export type CreateKanbanTicketMutation = {
  __typename?: 'Mutation';
  createKanbanTicket: {
    __typename?: 'KanbanTicket';
    id: string;
    title: string;
    description: any | null;
    status: TicketStatus;
    priority: TicketPriority;
    position: number;
    projectId: string;
    authorId: string;
    assigneeIds: Array<string> | null;
    dueDate: Date | null;
    createdAt: Date;
    updatedAt: Date;
    commentCount: number;
    attachmentCount: number;
    author: {
      __typename?: 'User';
      id: string;
      name: string | null;
      email: string | null;
      image: string | null;
    };
    assignees: Array<{
      __typename?: 'User';
      id: string;
      name: string | null;
      email: string | null;
      image: string | null;
    }> | null;
  };
};

export type UpdateKanbanTicketMutationVariables = Exact<{
  input: UpdateTicketInput;
}>;

export type UpdateKanbanTicketMutation = {
  __typename?: 'Mutation';
  updateKanbanTicket: {
    __typename?: 'KanbanTicket';
    id: string;
    title: string;
    description: any | null;
    status: TicketStatus;
    priority: TicketPriority;
    position: number;
    projectId: string;
    authorId: string;
    assigneeIds: Array<string> | null;
    dueDate: Date | null;
    createdAt: Date;
    updatedAt: Date;
    commentCount: number;
    attachmentCount: number;
    author: {
      __typename?: 'User';
      id: string;
      name: string | null;
      email: string | null;
      image: string | null;
    };
    assignees: Array<{
      __typename?: 'User';
      id: string;
      name: string | null;
      email: string | null;
      image: string | null;
    }> | null;
  };
};

export type MoveKanbanTicketMutationVariables = Exact<{
  input: MoveTicketInput;
}>;

export type MoveKanbanTicketMutation = {
  __typename?: 'Mutation';
  moveKanbanTicket: {
    __typename?: 'KanbanTicket';
    id: string;
    title: string;
    status: TicketStatus;
    priority: TicketPriority;
    position: number;
    assigneeIds: Array<string> | null;
    commentCount: number;
    attachmentCount: number;
    author: {
      __typename?: 'User';
      id: string;
      name: string | null;
      image: string | null;
    };
    assignees: Array<{
      __typename?: 'User';
      id: string;
      name: string | null;
      image: string | null;
    }> | null;
  };
};

export type DeleteKanbanTicketMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;

export type DeleteKanbanTicketMutation = {
  __typename?: 'Mutation';
  deleteKanbanTicket: boolean;
};

export type AddTicketCommentMutationVariables = Exact<{
  input: CreateCommentInput;
}>;

export type AddTicketCommentMutation = {
  __typename?: 'Mutation';
  addTicketComment: {
    __typename?: 'TicketComment';
    id: string;
    content: string;
    ticketId: string;
    authorId: string;
    createdAt: Date;
    updatedAt: Date;
    author: {
      __typename?: 'User';
      id: string;
      name: string | null;
      email: string | null;
      image: string | null;
    };
  };
};

export type DeleteTicketCommentMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;

export type DeleteTicketCommentMutation = {
  __typename?: 'Mutation';
  deleteTicketComment: boolean;
};

export type LinkDocumentToTicketMutationVariables = Exact<{
  ticketId: Scalars['ID']['input'];
  documentId: Scalars['ID']['input'];
}>;

export type LinkDocumentToTicketMutation = {
  __typename?: 'Mutation';
  linkDocumentToTicket: boolean;
};

export type UnlinkDocumentFromTicketMutationVariables = Exact<{
  ticketId: Scalars['ID']['input'];
  documentId: Scalars['ID']['input'];
}>;

export type UnlinkDocumentFromTicketMutation = {
  __typename?: 'Mutation';
  unlinkDocumentFromTicket: boolean;
};

export type LinkFokeraToTicketMutationVariables = Exact<{
  ticketId: Scalars['ID']['input'];
  fokeraId: Scalars['ID']['input'];
}>;

export type LinkFokeraToTicketMutation = {
  __typename?: 'Mutation';
  linkFokeraToTicket: boolean;
};

export type UnlinkFokeraFromTicketMutationVariables = Exact<{
  ticketId: Scalars['ID']['input'];
  fokeraId: Scalars['ID']['input'];
}>;

export type UnlinkFokeraFromTicketMutation = {
  __typename?: 'Mutation';
  unlinkFokeraFromTicket: boolean;
};

export type AddTicketAttachmentMutationVariables = Exact<{
  ticketId: Scalars['ID']['input'];
  uploadId: Scalars['ID']['input'];
}>;

export type AddTicketAttachmentMutation = {
  __typename?: 'Mutation';
  addTicketAttachment: boolean;
};

export type RemoveTicketAttachmentMutationVariables = Exact<{
  ticketId: Scalars['ID']['input'];
  uploadId: Scalars['ID']['input'];
}>;

export type RemoveTicketAttachmentMutation = {
  __typename?: 'Mutation';
  removeTicketAttachment: boolean;
};

export type ToggleTicketWatcherMutationVariables = Exact<{
  ticketId: Scalars['ID']['input'];
  userId: Scalars['ID']['input'];
}>;

export type ToggleTicketWatcherMutation = {
  __typename?: 'Mutation';
  toggleTicketWatcher: boolean;
};

export type ClearCompletedTicketsMutationVariables = Exact<{
  projectId: Scalars['String']['input'];
}>;

export type ClearCompletedTicketsMutation = {
  __typename?: 'Mutation';
  clearCompletedTickets: boolean;
};

export type UpdatePresenceMutationVariables = Exact<{
  input: UpdatePresenceInput;
}>;

export type UpdatePresenceMutation = {
  __typename?: 'Mutation';
  updatePresence: {
    __typename?: 'DocumentPresenceResult';
    lockedBy: string | null;
    lockedByName: string | null;
    activeUsers: Array<{
      __typename?: 'PresenceState';
      userId: string;
      blockId: string;
      name: string;
      lastSeen: Date;
    }>;
    locks: Array<{
      __typename?: 'LockState';
      blockId: string;
      userId: string;
      name: string;
      lastSeen: Date;
    }>;
  };
};

export type RemovePresenceMutationVariables = Exact<{
  docId: Scalars['String']['input'];
}>;

export type RemovePresenceMutation = {
  __typename?: 'Mutation';
  removePresence: {
    __typename?: 'DocumentPresenceResult';
    lockedBy: string | null;
    lockedByName: string | null;
    activeUsers: Array<{
      __typename?: 'PresenceState';
      userId: string;
      blockId: string;
      name: string;
      lastSeen: Date;
    }>;
    locks: Array<{
      __typename?: 'LockState';
      blockId: string;
      userId: string;
      name: string;
      lastSeen: Date;
    }>;
  };
};

export type CreateProjectMutationVariables = Exact<{
  createProjectInput: CreateProjectInput;
}>;

export type CreateProjectMutation = {
  __typename?: 'Mutation';
  createProject: {
    __typename?: 'Project';
    id: string;
    name: string;
    authorId: string;
    createdAt: Date;
    updatedAt: Date;
  };
};

export type RenameProjectMutationVariables = Exact<{
  renameProjectInput: RenameProjectInput;
}>;

export type RenameProjectMutation = {
  __typename?: 'Mutation';
  renameProject: { __typename?: 'Project'; id: string; name: string };
};

export type UpdateProjectMutationVariables = Exact<{
  updateProjectInput: UpdateProjectInput;
}>;

export type UpdateProjectMutation = {
  __typename?: 'Mutation';
  updateProject: {
    __typename?: 'Project';
    id: string;
    name: string;
    authorId: string;
    createdAt: Date;
    updatedAt: Date;
  };
};

export type DeleteProjectMutationVariables = Exact<{
  id: Scalars['String']['input'];
}>;

export type DeleteProjectMutation = {
  __typename?: 'Mutation';
  removeProject: { __typename?: 'Project'; id: string };
};

export type RestoreProjectMutationVariables = Exact<{
  id: Scalars['String']['input'];
}>;

export type RestoreProjectMutation = {
  __typename?: 'Mutation';
  restoreProject: { __typename?: 'Project'; id: string; name: string };
};

export type UpdateFokeraPositionMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  positionX: Scalars['Float']['input'];
  positionY: Scalars['Float']['input'];
  thoughtBubbleId?: InputMaybe<Scalars['ID']['input']>;
}>;

export type UpdateFokeraPositionMutation = {
  __typename?: 'Mutation';
  updateFokeraPosition: {
    __typename?: 'Fokera';
    id: string;
    positionX: number;
    positionY: number;
    thoughtBubbleId: string | null;
  };
};

export type UpdateFokeraContentMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  content: Scalars['JSON']['input'];
}>;

export type UpdateFokeraContentMutation = {
  __typename?: 'Mutation';
  updateFokeraContent: {
    __typename?: 'Fokera';
    id: string;
    content: any | null;
  };
};

export type UpdateFokeraNameMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  name: Scalars['String']['input'];
}>;

export type UpdateFokeraNameMutation = {
  __typename?: 'Mutation';
  updateFokeraName: { __typename?: 'Fokera'; id: string; name: string | null };
};

export type UpdateThoughtBubblePositionMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  positionX: Scalars['Float']['input'];
  positionY: Scalars['Float']['input'];
  thoughtBubbleId?: InputMaybe<Scalars['ID']['input']>;
}>;

export type UpdateThoughtBubblePositionMutation = {
  __typename?: 'Mutation';
  updateThoughtBubblePosition: {
    __typename?: 'ThoughtBubble';
    id: string;
    positionX: number;
    positionY: number;
    thoughtBubbleId: string | null;
  };
};

export type UpdateThoughtBubbleSizeMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  width: Scalars['Float']['input'];
  height: Scalars['Float']['input'];
}>;

export type UpdateThoughtBubbleSizeMutation = {
  __typename?: 'Mutation';
  updateThoughtBubbleSize: {
    __typename?: 'ThoughtBubble';
    id: string;
    width: number;
    height: number;
  };
};

export type UpdateThoughtBubbleMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  label?: InputMaybe<Scalars['String']['input']>;
  color?: InputMaybe<Scalars['String']['input']>;
}>;

export type UpdateThoughtBubbleMutation = {
  __typename?: 'Mutation';
  updateThoughtBubble: {
    __typename?: 'ThoughtBubble';
    id: string;
    label: string | null;
    color: string | null;
  };
};

export type UpdateFokeraSizeMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  width: Scalars['Float']['input'];
  height: Scalars['Float']['input'];
}>;

export type UpdateFokeraSizeMutation = {
  __typename?: 'Mutation';
  updateFokeraSize: {
    __typename?: 'Fokera';
    id: string;
    width: number;
    height: number;
  };
};

export type AssignFokeraToBubbleMutationVariables = Exact<{
  fokeraId: Scalars['ID']['input'];
  bubbleId?: InputMaybe<Scalars['ID']['input']>;
}>;

export type AssignFokeraToBubbleMutation = {
  __typename?: 'Mutation';
  assignFokeraToBubble: {
    __typename?: 'Fokera';
    id: string;
    thoughtBubbleId: string | null;
  };
};

export type UpdateBoardStringsMutationVariables = Exact<{
  boardId: Scalars['ID']['input'];
  strings: Array<RedStringInput> | RedStringInput;
}>;

export type UpdateBoardStringsMutation = {
  __typename?: 'Mutation';
  updateBoardStrings: {
    __typename?: 'ThoughtsBoard';
    id: string;
    strings: any;
  };
};

export type CreateFokeraMutationVariables = Exact<{
  thoughtsBoardId: Scalars['ID']['input'];
  positionX: Scalars['Float']['input'];
  positionY: Scalars['Float']['input'];
  name?: InputMaybe<Scalars['String']['input']>;
}>;

export type CreateFokeraMutation = {
  __typename?: 'Mutation';
  createFokera: {
    __typename?: 'Fokera';
    id: string;
    content: any | null;
    positionX: number;
    positionY: number;
    width: number;
    height: number;
    color: string | null;
    name: string | null;
    thoughtBubbleId: string | null;
  };
};

export type CreateThoughtBubbleMutationVariables = Exact<{
  thoughtsBoardId: Scalars['ID']['input'];
  positionX: Scalars['Float']['input'];
  positionY: Scalars['Float']['input'];
  label?: InputMaybe<Scalars['String']['input']>;
  thoughtBubbleId?: InputMaybe<Scalars['ID']['input']>;
}>;

export type CreateThoughtBubbleMutation = {
  __typename?: 'Mutation';
  createThoughtBubble: {
    __typename?: 'ThoughtBubble';
    id: string;
    label: string | null;
    color: string | null;
    positionX: number;
    positionY: number;
    width: number;
    height: number;
    thoughtBubbleId: string | null;
  };
};

export type DeleteFokeraMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  boardId: Scalars['ID']['input'];
  strings: Array<RedStringInput> | RedStringInput;
}>;

export type DeleteFokeraMutation = {
  __typename?: 'Mutation';
  deleteFokera: boolean;
};

export type DeleteThoughtBubbleMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  deleteFokeras: Scalars['Boolean']['input'];
}>;

export type DeleteThoughtBubbleMutation = {
  __typename?: 'Mutation';
  deleteThoughtBubble: boolean;
};

export type ClearBoardMutationVariables = Exact<{
  boardId: Scalars['ID']['input'];
}>;

export type ClearBoardMutation = {
  __typename?: 'Mutation';
  clearBoard: boolean;
};

export type DeleteFokerasMutationVariables = Exact<{
  ids: Array<Scalars['ID']['input']> | Scalars['ID']['input'];
  boardId: Scalars['ID']['input'];
  strings: Array<RedStringInput> | RedStringInput;
}>;

export type DeleteFokerasMutation = {
  __typename?: 'Mutation';
  deleteFokeras: boolean;
};

export type DeleteThoughtBubblesMutationVariables = Exact<{
  ids: Array<Scalars['ID']['input']> | Scalars['ID']['input'];
  deleteFokeras: Scalars['Boolean']['input'];
}>;

export type DeleteThoughtBubblesMutation = {
  __typename?: 'Mutation';
  deleteThoughtBubbles: boolean;
};

export type ToggleBoardPublicMutationVariables = Exact<{
  boardId: Scalars['ID']['input'];
  isPublic: Scalars['Boolean']['input'];
}>;

export type ToggleBoardPublicMutation = {
  __typename?: 'Mutation';
  toggleBoardPublic: {
    __typename?: 'ThoughtsBoard';
    id: string;
    isPublic: boolean;
    shareToken: string | null;
  };
};

export type ImportFromPersonalBoardMutationVariables = Exact<{
  projectId: Scalars['String']['input'];
  fokeraIds?: InputMaybe<
    Array<Scalars['String']['input']> | Scalars['String']['input']
  >;
  bubbleIds?: InputMaybe<
    Array<Scalars['String']['input']> | Scalars['String']['input']
  >;
}>;

export type ImportFromPersonalBoardMutation = {
  __typename?: 'Mutation';
  importFromPersonalBoard: {
    __typename?: 'ThoughtsBoard';
    id: string;
    projectId: string | null;
    strings: any;
    fokeras: Array<{
      __typename?: 'Fokera';
      id: string;
      content: any | null;
      positionX: number;
      positionY: number;
      width: number;
      height: number;
      color: string | null;
      name: string | null;
      thoughtBubbleId: string | null;
    }>;
    bubbles: Array<{
      __typename?: 'ThoughtBubble';
      id: string;
      label: string | null;
      color: string | null;
      positionX: number;
      positionY: number;
      width: number;
      height: number;
      thoughtBubbleId: string | null;
    }>;
  };
};

export type GetUploadUrlMutationVariables = Exact<{
  filename: Scalars['String']['input'];
  mimeType: Scalars['String']['input'];
  size: Scalars['Int']['input'];
  context: UploadContext;
  workspaceId?: InputMaybe<Scalars['String']['input']>;
}>;

export type GetUploadUrlMutation = {
  __typename?: 'Mutation';
  getUploadUrl: {
    __typename?: 'PresignedUploadResult';
    uploadUrl: string;
    key: string;
    token: string;
  };
};

export type ConfirmUploadMutationVariables = Exact<{
  key: Scalars['String']['input'];
  context: UploadContext;
  filename: Scalars['String']['input'];
  mimeType: Scalars['String']['input'];
  size: Scalars['Int']['input'];
  documentId?: InputMaybe<Scalars['String']['input']>;
  projectId?: InputMaybe<Scalars['String']['input']>;
}>;

export type ConfirmUploadMutation = {
  __typename?: 'Mutation';
  confirmUpload: {
    __typename?: 'Upload';
    id: string;
    url: string;
    filename: string;
    mimeType: string;
    size: number;
    type: UploadType;
    context: UploadContext;
  };
};

export type DeleteUploadMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;

export type DeleteUploadMutation = {
  __typename?: 'Mutation';
  deleteUpload: boolean;
};

export type UpdateUploadMutationVariables = Exact<{
  input: UpdateUploadInput;
}>;

export type UpdateUploadMutation = {
  __typename?: 'Mutation';
  updateUpload: {
    __typename?: 'Upload';
    id: string;
    filename: string;
    folderId: string | null;
    url: string;
    mimeType: string;
    size: number;
    type: UploadType;
    context: UploadContext;
  };
};

export type RestoreUploadMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;

export type RestoreUploadMutation = {
  __typename?: 'Mutation';
  restoreUpload: boolean;
};

export type HardDeleteUploadMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;

export type HardDeleteUploadMutation = {
  __typename?: 'Mutation';
  hardDeleteUpload: boolean;
};

export type HardDeleteDocumentMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;

export type HardDeleteDocumentMutation = {
  __typename?: 'Mutation';
  hardDeleteDocument: boolean;
};

export type HardDeleteFolderMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;

export type HardDeleteFolderMutation = {
  __typename?: 'Mutation';
  hardDeleteFolder: boolean;
};

export type HardDeleteProjectMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;

export type HardDeleteProjectMutation = {
  __typename?: 'Mutation';
  hardDeleteProject: boolean;
};

export type EmptyAllTrashMutationVariables = Exact<{
  workspaceId?: InputMaybe<Scalars['ID']['input']>;
}>;

export type EmptyAllTrashMutation = {
  __typename?: 'Mutation';
  emptyAllTrash: number;
};

export type GetNotificationsQueryVariables = Exact<{
  userId: Scalars['ID']['input'];
}>;

export type GetNotificationsQuery = {
  __typename?: 'Query';
  getNotifications: Array<{
    __typename?: 'Notification';
    id: string;
    type: string;
    message: string | null;
    action: string | null;
    priority: string | null;
    projectId: string | null;
    ticketId: string | null;
    ticketTitle: string | null;
    docId: string | null;
    docName: string | null;
    boardId: string | null;
    actorId: string;
    actorName: string;
    userId: string;
    metadata: any | null;
    read: boolean;
    createdAt: Date;
  }>;
};

export type MarkNotificationAsReadMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;

export type MarkNotificationAsReadMutation = {
  __typename?: 'Mutation';
  markNotificationAsRead: {
    __typename?: 'Notification';
    id: string;
    read: boolean;
  } | null;
};

export type MarkAllNotificationsAsReadMutationVariables = Exact<{
  userId: Scalars['ID']['input'];
}>;

export type MarkAllNotificationsAsReadMutation = {
  __typename?: 'Mutation';
  markAllNotificationsAsRead: boolean;
};

export type OnNotificationSubscriptionVariables = Exact<{
  userId: Scalars['ID']['input'];
}>;

export type OnNotificationSubscription = {
  __typename?: 'Subscription';
  onNotification: {
    __typename?: 'Notification';
    id: string;
    type: string;
    message: string | null;
    action: string | null;
    priority: string | null;
    projectId: string | null;
    ticketId: string | null;
    ticketTitle: string | null;
    docId: string | null;
    docName: string | null;
    boardId: string | null;
    actorId: string;
    actorName: string;
    userId: string;
    metadata: any | null;
    read: boolean;
    createdAt: Date;
  };
};

export type MyBookmarksQueryVariables = Exact<{
  projectId?: InputMaybe<Scalars['String']['input']>;
}>;

export type MyBookmarksQuery = {
  __typename?: 'Query';
  myBookmarks: Array<{
    __typename?: 'Bookmark';
    id: string;
    documentId: string;
    projectId: string;
    createdAt: Date;
    document: {
      __typename?: 'Document';
      id: string;
      name: string;
      folderId: string | null;
    };
  }>;
};

export type GetMyDocumentsQueryVariables = Exact<{
  workspaceId: Scalars['String']['input'];
  projectId?: InputMaybe<Scalars['String']['input']>;
}>;

export type GetMyDocumentsQuery = {
  __typename?: 'Query';
  myDocuments: Array<{
    __typename?: 'Document';
    id: string;
    sid: number;
    name: string;
    authorId: string;
    projectId: string;
    folderId: string | null;
    isPublic: boolean;
    shareToken: string | null;
    createdAt: Date;
    updatedAt: Date;
    version: number;
  }>;
};

export type GetDocumentQueryVariables = Exact<{
  id: Scalars['String']['input'];
}>;

export type GetDocumentQuery = {
  __typename?: 'Query';
  document: {
    __typename?: 'Document';
    id: string;
    sid: number;
    name: string;
    content: any | null;
    rawContent: string | null;
    authorId: string;
    projectId: string;
    folderId: string | null;
    createdAt: Date;
    updatedAt: Date;
    version: number;
  };
};

export type DocumentGraphQueryVariables = Exact<{
  workspaceId: Scalars['String']['input'];
  projectId: Scalars['String']['input'];
}>;

export type DocumentGraphQuery = {
  __typename?: 'Query';
  documentGraph: {
    __typename?: 'DocumentGraph';
    nodes: Array<{
      __typename?: 'DocumentGraphNode';
      id: string;
      name: string;
      linkCount: number;
    }>;
    edges: Array<{
      __typename?: 'DocumentGraphEdge';
      sourceId: string;
      targetId: string;
    }>;
  };
};

export type DocumentBacklinksQueryVariables = Exact<{
  documentId: Scalars['String']['input'];
}>;

export type DocumentBacklinksQuery = {
  __typename?: 'Query';
  documentBacklinks: Array<{
    __typename?: 'Document';
    id: string;
    sid: number;
    name: string;
    authorId: string;
    createdAt: Date;
    updatedAt: Date;
  }>;
};

export type DocumentOutgoingLinksQueryVariables = Exact<{
  documentId: Scalars['String']['input'];
}>;

export type DocumentOutgoingLinksQuery = {
  __typename?: 'Query';
  documentOutgoingLinks: Array<{
    __typename?: 'Document';
    id: string;
    sid: number;
    name: string;
    authorId: string;
    createdAt: Date;
    updatedAt: Date;
  }>;
};

export type PublicDocumentQueryVariables = Exact<{
  shareToken: Scalars['String']['input'];
}>;

export type PublicDocumentQuery = {
  __typename?: 'Query';
  publicDocument: {
    __typename?: 'Document';
    id: string;
    name: string;
    content: any | null;
    rawContent: string | null;
    isPublic: boolean;
    version: number;
  } | null;
};

export type GetMyFoldersQueryVariables = Exact<{
  projectId: Scalars['String']['input'];
}>;

export type GetMyFoldersQuery = {
  __typename?: 'Query';
  myFolders: Array<{
    __typename?: 'Folder';
    id: string;
    name: string;
    authorId: string;
    projectId: string;
    parentId: string | null;
    createdAt: Date;
    updatedAt: Date;
  }>;
};

export type GetFolderQueryVariables = Exact<{
  id: Scalars['String']['input'];
}>;

export type GetFolderQuery = {
  __typename?: 'Query';
  folder: {
    __typename?: 'Folder';
    id: string;
    name: string;
    authorId: string;
    projectId: string;
    parentId: string | null;
    createdAt: Date;
    updatedAt: Date;
  };
};

export type GetKanbanTicketsQueryVariables = Exact<{
  projectId: Scalars['String']['input'];
}>;

export type GetKanbanTicketsQuery = {
  __typename?: 'Query';
  kanbanTickets: Array<{
    __typename?: 'KanbanTicket';
    id: string;
    title: string;
    status: TicketStatus;
    priority: TicketPriority;
    position: number;
    projectId: string;
    authorId: string;
    assigneeIds: Array<string> | null;
    dueDate: Date | null;
    createdAt: Date;
    updatedAt: Date;
    commentCount: number;
    attachmentCount: number;
    author: {
      __typename?: 'User';
      id: string;
      name: string | null;
      email: string | null;
      image: string | null;
    };
    assignees: Array<{
      __typename?: 'User';
      id: string;
      name: string | null;
      email: string | null;
      image: string | null;
    }> | null;
  }>;
};

export type GetKanbanTicketQueryVariables = Exact<{
  id: Scalars['String']['input'];
}>;

export type GetKanbanTicketQuery = {
  __typename?: 'Query';
  kanbanTicket: {
    __typename?: 'KanbanTicket';
    id: string;
    title: string;
    description: any | null;
    status: TicketStatus;
    priority: TicketPriority;
    position: number;
    projectId: string;
    authorId: string;
    assigneeIds: Array<string> | null;
    dueDate: Date | null;
    createdAt: Date;
    updatedAt: Date;
    commentCount: number;
    attachmentCount: number;
    author: {
      __typename?: 'User';
      id: string;
      name: string | null;
      email: string | null;
      image: string | null;
    };
    assignees: Array<{
      __typename?: 'User';
      id: string;
      name: string | null;
      email: string | null;
      image: string | null;
    }> | null;
    comments: Array<{
      __typename?: 'TicketComment';
      id: string;
      content: string;
      createdAt: Date;
      author: {
        __typename?: 'User';
        id: string;
        name: string | null;
        image: string | null;
      };
    }> | null;
    attachments: Array<{
      __typename?: 'TicketAttachment';
      id: string;
      upload: {
        __typename?: 'Upload';
        id: string;
        url: string;
        filename: string;
        mimeType: string;
        size: number;
      };
    }> | null;
    documentLinks: Array<{
      __typename?: 'TicketDocumentLink';
      id: string;
      document: {
        __typename?: 'Document';
        id: string;
        name: string;
        sid: number;
      };
    }> | null;
    fokeraLinks: Array<{
      __typename?: 'TicketFokeraLink';
      id: string;
      fokera: { __typename?: 'Fokera'; id: string; name: string | null };
    }> | null;
    watchers: Array<{
      __typename?: 'TicketWatcher';
      id: string;
      user: {
        __typename?: 'User';
        id: string;
        name: string | null;
        image: string | null;
      };
    }> | null;
  };
};

export type GetMyFokerasQueryVariables = Exact<{
  workspaceId: Scalars['String']['input'];
  projectId?: InputMaybe<Scalars['String']['input']>;
}>;

export type GetMyFokerasQuery = {
  __typename?: 'Query';
  myFokeras: Array<{
    __typename?: 'Fokera';
    id: string;
    name: string | null;
    createdAt: Date;
    updatedAt: Date;
  }>;
};

export type GetMyOrganizationsQueryVariables = Exact<{ [key: string]: never }>;

export type GetMyOrganizationsQuery = {
  __typename?: 'Query';
  myOrganizations: Array<{
    __typename?: 'OrganizationEntity';
    id: string;
    name: string;
    slug: string;
    logo: string | null;
    createdAt: Date;
  }>;
};

export type GetOrganizationQueryVariables = Exact<{
  id: Scalars['String']['input'];
}>;

export type GetOrganizationQuery = {
  __typename?: 'Query';
  organization: {
    __typename?: 'OrganizationEntity';
    id: string;
    name: string;
    slug: string;
    logo: string | null;
    createdAt: Date;
  } | null;
};

export type GetWorkspaceMembersQueryVariables = Exact<{
  workspaceId: Scalars['String']['input'];
}>;

export type GetWorkspaceMembersQuery = {
  __typename?: 'Query';
  workspaceMembers: Array<{
    __typename?: 'MemberEntity';
    id: string;
    organizationId: string;
    userId: string;
    email: string | null;
    role: string;
    createdAt: Date;
    user: {
      __typename?: 'User';
      id: string;
      name: string | null;
      image: string | null;
    } | null;
  }>;
};

export type GetMyProjectsQueryVariables = Exact<{
  workspaceId: Scalars['String']['input'];
}>;

export type GetMyProjectsQuery = {
  __typename?: 'Query';
  myProjects: Array<{
    __typename?: 'Project';
    id: string;
    name: string;
    authorId: string;
    organizationId: string;
    createdAt: Date;
    updatedAt: Date;
    documentCount: number;
    position: number;
  }>;
};

export type GetProjectQueryVariables = Exact<{
  id: Scalars['String']['input'];
}>;

export type GetProjectQuery = {
  __typename?: 'Query';
  project: {
    __typename?: 'Project';
    id: string;
    name: string;
    authorId: string;
    organizationId: string;
    createdAt: Date;
    updatedAt: Date;
    documentCount: number;
    position: number;
  };
};

export type ThoughtsBoardQueryVariables = Exact<{
  projectId?: InputMaybe<Scalars['ID']['input']>;
  shareToken?: InputMaybe<Scalars['String']['input']>;
}>;

export type ThoughtsBoardQuery = {
  __typename?: 'Query';
  thoughtsBoard: {
    __typename?: 'ThoughtsBoard';
    id: string;
    projectId: string | null;
    type: BoardType;
    isPublic: boolean;
    shareToken: string | null;
    strings: any;
    updatedAt: Date;
    fokeras: Array<{
      __typename?: 'Fokera';
      id: string;
      content: any | null;
      positionX: number;
      positionY: number;
      width: number;
      height: number;
      color: string | null;
      name: string | null;
      thoughtBubbleId: string | null;
    }>;
    bubbles: Array<{
      __typename?: 'ThoughtBubble';
      id: string;
      label: string | null;
      color: string | null;
      positionX: number;
      positionY: number;
      width: number;
      height: number;
      thoughtBubbleId: string | null;
    }>;
  };
};

export type PersonalThoughtsBoardQueryVariables = Exact<{
  [key: string]: never;
}>;

export type PersonalThoughtsBoardQuery = {
  __typename?: 'Query';
  personalThoughtsBoard: {
    __typename?: 'ThoughtsBoard';
    id: string;
    type: BoardType;
    isPublic: boolean;
    shareToken: string | null;
    strings: any;
    updatedAt: Date;
    fokeras: Array<{
      __typename?: 'Fokera';
      id: string;
      content: any | null;
      positionX: number;
      positionY: number;
      width: number;
      height: number;
      color: string | null;
      name: string | null;
      thoughtBubbleId: string | null;
    }>;
    bubbles: Array<{
      __typename?: 'ThoughtBubble';
      id: string;
      label: string | null;
      color: string | null;
      positionX: number;
      positionY: number;
      width: number;
      height: number;
      thoughtBubbleId: string | null;
    }>;
  };
};

export type GetDeletedDocumentsQueryVariables = Exact<{
  workspaceId: Scalars['String']['input'];
}>;

export type GetDeletedDocumentsQuery = {
  __typename?: 'Query';
  deletedDocuments: Array<{
    __typename?: 'Document';
    id: string;
    name: string;
    deletedAt: Date | null;
    author: {
      __typename?: 'User';
      id: string;
      name: string | null;
      email: string | null;
    } | null;
  }>;
};

export type GetDeletedFoldersQueryVariables = Exact<{
  workspaceId: Scalars['String']['input'];
}>;

export type GetDeletedFoldersQuery = {
  __typename?: 'Query';
  deletedFolders: Array<{
    __typename?: 'Folder';
    id: string;
    name: string;
    deletedAt: Date | null;
    author: {
      __typename?: 'User';
      id: string;
      name: string | null;
      email: string | null;
    };
  }>;
};

export type GetDeletedProjectsQueryVariables = Exact<{
  workspaceId: Scalars['String']['input'];
}>;

export type GetDeletedProjectsQuery = {
  __typename?: 'Query';
  deletedProjects: Array<{
    __typename?: 'Project';
    id: string;
    name: string;
    deletedAt: Date | null;
    author: {
      __typename?: 'User';
      id: string;
      name: string | null;
      email: string | null;
    };
  }>;
};

export type GetDeletedUploadsQueryVariables = Exact<{
  workspaceId: Scalars['String']['input'];
}>;

export type GetDeletedUploadsQuery = {
  __typename?: 'Query';
  deletedUploads: Array<{
    __typename?: 'Upload';
    id: string;
    filename: string;
    mimeType: string;
    size: number;
    type: UploadType;
    context: UploadContext;
    deletedAt: Date | null;
    user: {
      __typename?: 'User';
      id: string;
      name: string | null;
      email: string | null;
    };
  }>;
};

export type DocumentAttachmentsQueryVariables = Exact<{
  documentId: Scalars['ID']['input'];
}>;

export type DocumentAttachmentsQuery = {
  __typename?: 'Query';
  documentAttachments: Array<{
    __typename?: 'Upload';
    id: string;
    url: string;
    filename: string;
    mimeType: string;
    size: number;
    type: UploadType;
    createdAt: Date;
  }>;
};

export type ProjectAttachmentsQueryVariables = Exact<{
  projectId: Scalars['ID']['input'];
}>;

export type ProjectAttachmentsQuery = {
  __typename?: 'Query';
  projectAttachments: Array<{
    __typename?: 'Upload';
    id: string;
    url: string;
    filename: string;
    mimeType: string;
    size: number;
    type: UploadType;
    folderId: string | null;
    createdAt: Date;
  }>;
};

export type DocumentUpdatedSubscriptionVariables = Exact<{
  documentId: Scalars['String']['input'];
}>;

export type DocumentUpdatedSubscription = {
  __typename?: 'Subscription';
  documentUpdated: {
    __typename?: 'DocumentUpdatedEvent';
    documentId: string;
    updatedBy: string;
    documentName: string | null;
    updatedByName: string | null;
  };
};

export type OnTicketUpdatedSubscriptionVariables = Exact<{
  ticketId: Scalars['ID']['input'];
}>;

export type OnTicketUpdatedSubscription = {
  __typename?: 'Subscription';
  ticketUpdated: {
    __typename?: 'TicketUpdatedEvent';
    ticketId: string;
    updatedBy: string;
    updatedByName: string;
    ticketTitle: string;
    changeType: string;
  };
};

export type PresenceChangedSubscriptionVariables = Exact<{
  docId: Scalars['String']['input'];
}>;

export type PresenceChangedSubscription = {
  __typename?: 'Subscription';
  presenceChanged: {
    __typename?: 'DocumentPresenceResult';
    lockedBy: string | null;
    lockedByName: string | null;
    activeUsers: Array<{
      __typename?: 'PresenceState';
      userId: string;
      blockId: string;
      name: string;
      lastSeen: Date;
    }>;
    locks: Array<{
      __typename?: 'LockState';
      blockId: string;
      userId: string;
      name: string;
      lastSeen: Date;
    }>;
  };
};

export const ForgotPasswordDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'ForgotPassword' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'email' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'forgotPassword' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'email' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'email' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ForgotPasswordMutation,
  ForgotPasswordMutationVariables
>;
export const ResetPasswordPageDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'ResetPasswordPage' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'token' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'newPassword' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'resetPassword' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'token' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'token' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'newPassword' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'newPassword' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ResetPasswordPageMutation,
  ResetPasswordPageMutationVariables
>;
export const ResendVerificationEmailPageDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'ResendVerificationEmailPage' },
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'resendVerificationEmail' },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ResendVerificationEmailPageMutation,
  ResendVerificationEmailPageMutationVariables
>;
export const ListApiKeysDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'ListApiKeys' },
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'apiKeys' },
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'prefix' } },
                { kind: 'Field', name: { kind: 'Name', value: 'lastUsedAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'expiresAt' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<ListApiKeysQuery, ListApiKeysQueryVariables>;
export const CreateApiKeyDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'CreateApiKey' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'CreateApiKeyInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'createApiKey' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'key' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateApiKeyMutation,
  CreateApiKeyMutationVariables
>;
export const RevokeApiKeyDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'RevokeApiKey' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'revokeApiKey' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RevokeApiKeyMutation,
  RevokeApiKeyMutationVariables
>;
export const ResendVerificationEmailInNoticeDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'ResendVerificationEmailInNotice' },
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'resendVerificationEmail' },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ResendVerificationEmailInNoticeMutation,
  ResendVerificationEmailInNoticeMutationVariables
>;
export const ToggleBookmarkDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'ToggleBookmark' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'documentId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'toggleBookmark' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'documentId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'documentId' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ToggleBookmarkMutation,
  ToggleBookmarkMutationVariables
>;
export const CreateDocumentDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'CreateDocument' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'createDocumentInput' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'CreateDocumentInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'createDocument' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'createDocumentInput' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'createDocumentInput' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'sid' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'content' } },
                { kind: 'Field', name: { kind: 'Name', value: 'rawContent' } },
                { kind: 'Field', name: { kind: 'Name', value: 'authorId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'projectId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'folderId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'version' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateDocumentMutation,
  CreateDocumentMutationVariables
>;
export const RenameDocumentDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'RenameDocument' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'renameDocumentInput' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'RenameDocumentInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'renameDocument' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'renameDocumentInput' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'renameDocumentInput' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RenameDocumentMutation,
  RenameDocumentMutationVariables
>;
export const UpdateDocumentDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UpdateDocument' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'updateDocumentInput' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'UpdateDocumentInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'updateDocument' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'updateDocumentInput' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'updateDocumentInput' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'sid' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'content' } },
                { kind: 'Field', name: { kind: 'Name', value: 'rawContent' } },
                { kind: 'Field', name: { kind: 'Name', value: 'authorId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'projectId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'folderId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'version' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateDocumentMutation,
  UpdateDocumentMutationVariables
>;
export const DeleteDocumentDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'DeleteDocument' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'removeDocument' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteDocumentMutation,
  DeleteDocumentMutationVariables
>;
export const SyncDocumentLinksDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'SyncDocumentLinks' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'sourceId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'projectId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'newTargetIds' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'ListType',
              type: {
                kind: 'NonNullType',
                type: {
                  kind: 'NamedType',
                  name: { kind: 'Name', value: 'String' },
                },
              },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'syncDocumentLinks' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'sourceId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'sourceId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'projectId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'projectId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'newTargetIds' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'newTargetIds' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SyncDocumentLinksMutation,
  SyncDocumentLinksMutationVariables
>;
export const MoveDocumentDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'MoveDocument' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'folderId' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'String' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'moveDocument' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'folderId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'folderId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'folderId' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  MoveDocumentMutation,
  MoveDocumentMutationVariables
>;
export const RestoreDocumentDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'RestoreDocument' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'restoreDocument' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RestoreDocumentMutation,
  RestoreDocumentMutationVariables
>;
export const GenerateShareLinkDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'GenerateShareLink' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'generateShareLink' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GenerateShareLinkMutation,
  GenerateShareLinkMutationVariables
>;
export const RevokeShareLinkDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'RevokeShareLink' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'revokeShareLink' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RevokeShareLinkMutation,
  RevokeShareLinkMutationVariables
>;
export const SyncDocumentBlocksDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'SyncDocumentBlocks' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'SyncDocumentBlocksInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'syncDocumentBlocks' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'version' } },
                { kind: 'Field', name: { kind: 'Name', value: 'content' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SyncDocumentBlocksMutation,
  SyncDocumentBlocksMutationVariables
>;
export const CreateFolderDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'CreateFolder' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'createFolderInput' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'CreateFolderInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'createFolder' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'createFolderInput' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'createFolderInput' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'authorId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'projectId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'parentId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateFolderMutation,
  CreateFolderMutationVariables
>;
export const RenameFolderDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'RenameFolder' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'renameFolderInput' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'RenameFolderInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'renameFolder' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'renameFolderInput' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'renameFolderInput' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RenameFolderMutation,
  RenameFolderMutationVariables
>;
export const UpdateFolderDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UpdateFolder' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'updateFolderInput' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'UpdateFolderInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'updateFolder' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'updateFolderInput' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'updateFolderInput' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'authorId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'projectId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'parentId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateFolderMutation,
  UpdateFolderMutationVariables
>;
export const DeleteFolderDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'DeleteFolder' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'removeFolder' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteFolderMutation,
  DeleteFolderMutationVariables
>;
export const MoveFolderDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'MoveFolder' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'parentId' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'String' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'moveFolder' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'parentId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'parentId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'parentId' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<MoveFolderMutation, MoveFolderMutationVariables>;
export const RestoreFolderDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'RestoreFolder' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'restoreFolder' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RestoreFolderMutation,
  RestoreFolderMutationVariables
>;
export const CreateKanbanTicketDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'CreateKanbanTicket' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'CreateTicketInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'createKanbanTicket' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'title' } },
                { kind: 'Field', name: { kind: 'Name', value: 'description' } },
                { kind: 'Field', name: { kind: 'Name', value: 'status' } },
                { kind: 'Field', name: { kind: 'Name', value: 'priority' } },
                { kind: 'Field', name: { kind: 'Name', value: 'position' } },
                { kind: 'Field', name: { kind: 'Name', value: 'projectId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'authorId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'assigneeIds' } },
                { kind: 'Field', name: { kind: 'Name', value: 'dueDate' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'commentCount' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'attachmentCount' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'author' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'email' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'image' } },
                    ],
                  },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'assignees' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'email' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'image' } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateKanbanTicketMutation,
  CreateKanbanTicketMutationVariables
>;
export const UpdateKanbanTicketDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UpdateKanbanTicket' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'UpdateTicketInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'updateKanbanTicket' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'title' } },
                { kind: 'Field', name: { kind: 'Name', value: 'description' } },
                { kind: 'Field', name: { kind: 'Name', value: 'status' } },
                { kind: 'Field', name: { kind: 'Name', value: 'priority' } },
                { kind: 'Field', name: { kind: 'Name', value: 'position' } },
                { kind: 'Field', name: { kind: 'Name', value: 'projectId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'authorId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'assigneeIds' } },
                { kind: 'Field', name: { kind: 'Name', value: 'dueDate' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'commentCount' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'attachmentCount' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'author' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'email' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'image' } },
                    ],
                  },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'assignees' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'email' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'image' } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateKanbanTicketMutation,
  UpdateKanbanTicketMutationVariables
>;
export const MoveKanbanTicketDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'MoveKanbanTicket' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'MoveTicketInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'moveKanbanTicket' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'title' } },
                { kind: 'Field', name: { kind: 'Name', value: 'status' } },
                { kind: 'Field', name: { kind: 'Name', value: 'priority' } },
                { kind: 'Field', name: { kind: 'Name', value: 'position' } },
                { kind: 'Field', name: { kind: 'Name', value: 'assigneeIds' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'commentCount' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'attachmentCount' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'author' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'image' } },
                    ],
                  },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'assignees' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'image' } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  MoveKanbanTicketMutation,
  MoveKanbanTicketMutationVariables
>;
export const DeleteKanbanTicketDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'DeleteKanbanTicket' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'deleteKanbanTicket' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteKanbanTicketMutation,
  DeleteKanbanTicketMutationVariables
>;
export const AddTicketCommentDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'AddTicketComment' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'CreateCommentInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'addTicketComment' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'content' } },
                { kind: 'Field', name: { kind: 'Name', value: 'ticketId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'authorId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'author' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'email' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'image' } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  AddTicketCommentMutation,
  AddTicketCommentMutationVariables
>;
export const DeleteTicketCommentDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'DeleteTicketComment' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'deleteTicketComment' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteTicketCommentMutation,
  DeleteTicketCommentMutationVariables
>;
export const LinkDocumentToTicketDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'LinkDocumentToTicket' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'ticketId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'documentId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'linkDocumentToTicket' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'ticketId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'ticketId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'documentId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'documentId' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  LinkDocumentToTicketMutation,
  LinkDocumentToTicketMutationVariables
>;
export const UnlinkDocumentFromTicketDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UnlinkDocumentFromTicket' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'ticketId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'documentId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'unlinkDocumentFromTicket' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'ticketId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'ticketId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'documentId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'documentId' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UnlinkDocumentFromTicketMutation,
  UnlinkDocumentFromTicketMutationVariables
>;
export const LinkFokeraToTicketDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'LinkFokeraToTicket' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'ticketId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'fokeraId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'linkFokeraToTicket' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'ticketId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'ticketId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'fokeraId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'fokeraId' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  LinkFokeraToTicketMutation,
  LinkFokeraToTicketMutationVariables
>;
export const UnlinkFokeraFromTicketDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UnlinkFokeraFromTicket' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'ticketId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'fokeraId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'unlinkFokeraFromTicket' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'ticketId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'ticketId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'fokeraId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'fokeraId' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UnlinkFokeraFromTicketMutation,
  UnlinkFokeraFromTicketMutationVariables
>;
export const AddTicketAttachmentDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'AddTicketAttachment' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'ticketId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'uploadId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'addTicketAttachment' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'ticketId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'ticketId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'uploadId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'uploadId' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  AddTicketAttachmentMutation,
  AddTicketAttachmentMutationVariables
>;
export const RemoveTicketAttachmentDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'RemoveTicketAttachment' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'ticketId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'uploadId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'removeTicketAttachment' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'ticketId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'ticketId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'uploadId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'uploadId' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RemoveTicketAttachmentMutation,
  RemoveTicketAttachmentMutationVariables
>;
export const ToggleTicketWatcherDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'ToggleTicketWatcher' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'ticketId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'userId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'toggleTicketWatcher' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'ticketId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'ticketId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'userId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'userId' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ToggleTicketWatcherMutation,
  ToggleTicketWatcherMutationVariables
>;
export const ClearCompletedTicketsDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'ClearCompletedTickets' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'projectId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'clearCompletedTickets' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'projectId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'projectId' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ClearCompletedTicketsMutation,
  ClearCompletedTicketsMutationVariables
>;
export const UpdatePresenceDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UpdatePresence' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'UpdatePresenceInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'updatePresence' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'activeUsers' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'userId' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'blockId' },
                      },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'lastSeen' },
                      },
                    ],
                  },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'lockedBy' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'lockedByName' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'locks' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'blockId' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'userId' },
                      },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'lastSeen' },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdatePresenceMutation,
  UpdatePresenceMutationVariables
>;
export const RemovePresenceDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'RemovePresence' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'docId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'removePresence' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'docId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'docId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'activeUsers' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'userId' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'blockId' },
                      },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'lastSeen' },
                      },
                    ],
                  },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'lockedBy' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'lockedByName' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'locks' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'blockId' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'userId' },
                      },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'lastSeen' },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RemovePresenceMutation,
  RemovePresenceMutationVariables
>;
export const CreateProjectDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'CreateProject' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'createProjectInput' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'CreateProjectInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'createProject' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'createProjectInput' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'createProjectInput' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'authorId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateProjectMutation,
  CreateProjectMutationVariables
>;
export const RenameProjectDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'RenameProject' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'renameProjectInput' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'RenameProjectInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'renameProject' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'renameProjectInput' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'renameProjectInput' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RenameProjectMutation,
  RenameProjectMutationVariables
>;
export const UpdateProjectDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UpdateProject' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'updateProjectInput' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'UpdateProjectInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'updateProject' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'updateProjectInput' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'updateProjectInput' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'authorId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateProjectMutation,
  UpdateProjectMutationVariables
>;
export const DeleteProjectDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'DeleteProject' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'removeProject' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteProjectMutation,
  DeleteProjectMutationVariables
>;
export const RestoreProjectDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'RestoreProject' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'restoreProject' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RestoreProjectMutation,
  RestoreProjectMutationVariables
>;
export const UpdateFokeraPositionDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UpdateFokeraPosition' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'positionX' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Float' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'positionY' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Float' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'thoughtBubbleId' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'updateFokeraPosition' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'positionX' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'positionX' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'positionY' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'positionY' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'thoughtBubbleId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'thoughtBubbleId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'positionX' } },
                { kind: 'Field', name: { kind: 'Name', value: 'positionY' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'thoughtBubbleId' },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateFokeraPositionMutation,
  UpdateFokeraPositionMutationVariables
>;
export const UpdateFokeraContentDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UpdateFokeraContent' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'content' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'JSON' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'updateFokeraContent' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'content' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'content' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'content' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateFokeraContentMutation,
  UpdateFokeraContentMutationVariables
>;
export const UpdateFokeraNameDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UpdateFokeraName' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'name' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'updateFokeraName' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'name' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'name' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateFokeraNameMutation,
  UpdateFokeraNameMutationVariables
>;
export const UpdateThoughtBubblePositionDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UpdateThoughtBubblePosition' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'positionX' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Float' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'positionY' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Float' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'thoughtBubbleId' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'updateThoughtBubblePosition' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'positionX' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'positionX' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'positionY' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'positionY' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'thoughtBubbleId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'thoughtBubbleId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'positionX' } },
                { kind: 'Field', name: { kind: 'Name', value: 'positionY' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'thoughtBubbleId' },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateThoughtBubblePositionMutation,
  UpdateThoughtBubblePositionMutationVariables
>;
export const UpdateThoughtBubbleSizeDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UpdateThoughtBubbleSize' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'width' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Float' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'height' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Float' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'updateThoughtBubbleSize' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'width' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'width' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'height' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'height' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'width' } },
                { kind: 'Field', name: { kind: 'Name', value: 'height' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateThoughtBubbleSizeMutation,
  UpdateThoughtBubbleSizeMutationVariables
>;
export const UpdateThoughtBubbleDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UpdateThoughtBubble' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'label' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'String' } },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'color' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'String' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'updateThoughtBubble' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'label' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'label' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'color' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'color' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'label' } },
                { kind: 'Field', name: { kind: 'Name', value: 'color' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateThoughtBubbleMutation,
  UpdateThoughtBubbleMutationVariables
>;
export const UpdateFokeraSizeDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UpdateFokeraSize' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'width' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Float' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'height' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Float' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'updateFokeraSize' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'width' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'width' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'height' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'height' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'width' } },
                { kind: 'Field', name: { kind: 'Name', value: 'height' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateFokeraSizeMutation,
  UpdateFokeraSizeMutationVariables
>;
export const AssignFokeraToBubbleDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'AssignFokeraToBubble' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'fokeraId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'bubbleId' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'assignFokeraToBubble' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'fokeraId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'fokeraId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'bubbleId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'bubbleId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'thoughtBubbleId' },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  AssignFokeraToBubbleMutation,
  AssignFokeraToBubbleMutationVariables
>;
export const UpdateBoardStringsDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UpdateBoardStrings' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'boardId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'strings' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'ListType',
              type: {
                kind: 'NonNullType',
                type: {
                  kind: 'NamedType',
                  name: { kind: 'Name', value: 'RedStringInput' },
                },
              },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'updateBoardStrings' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'boardId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'boardId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'strings' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'strings' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'strings' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateBoardStringsMutation,
  UpdateBoardStringsMutationVariables
>;
export const CreateFokeraDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'CreateFokera' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'thoughtsBoardId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'positionX' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Float' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'positionY' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Float' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'name' } },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'String' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'createFokera' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'thoughtsBoardId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'thoughtsBoardId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'positionX' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'positionX' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'positionY' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'positionY' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'name' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'name' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'content' } },
                { kind: 'Field', name: { kind: 'Name', value: 'positionX' } },
                { kind: 'Field', name: { kind: 'Name', value: 'positionY' } },
                { kind: 'Field', name: { kind: 'Name', value: 'width' } },
                { kind: 'Field', name: { kind: 'Name', value: 'height' } },
                { kind: 'Field', name: { kind: 'Name', value: 'color' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'thoughtBubbleId' },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateFokeraMutation,
  CreateFokeraMutationVariables
>;
export const CreateThoughtBubbleDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'CreateThoughtBubble' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'thoughtsBoardId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'positionX' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Float' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'positionY' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Float' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'label' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'String' } },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'thoughtBubbleId' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'createThoughtBubble' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'thoughtsBoardId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'thoughtsBoardId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'positionX' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'positionX' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'positionY' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'positionY' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'label' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'label' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'thoughtBubbleId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'thoughtBubbleId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'label' } },
                { kind: 'Field', name: { kind: 'Name', value: 'color' } },
                { kind: 'Field', name: { kind: 'Name', value: 'positionX' } },
                { kind: 'Field', name: { kind: 'Name', value: 'positionY' } },
                { kind: 'Field', name: { kind: 'Name', value: 'width' } },
                { kind: 'Field', name: { kind: 'Name', value: 'height' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'thoughtBubbleId' },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateThoughtBubbleMutation,
  CreateThoughtBubbleMutationVariables
>;
export const DeleteFokeraDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'DeleteFokera' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'boardId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'strings' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'ListType',
              type: {
                kind: 'NonNullType',
                type: {
                  kind: 'NamedType',
                  name: { kind: 'Name', value: 'RedStringInput' },
                },
              },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'deleteFokera' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'boardId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'boardId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'strings' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'strings' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteFokeraMutation,
  DeleteFokeraMutationVariables
>;
export const DeleteThoughtBubbleDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'DeleteThoughtBubble' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'deleteFokeras' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'Boolean' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'deleteThoughtBubble' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'deleteFokeras' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'deleteFokeras' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteThoughtBubbleMutation,
  DeleteThoughtBubbleMutationVariables
>;
export const ClearBoardDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'ClearBoard' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'boardId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'clearBoard' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'boardId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'boardId' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<ClearBoardMutation, ClearBoardMutationVariables>;
export const DeleteFokerasDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'DeleteFokeras' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'ids' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'ListType',
              type: {
                kind: 'NonNullType',
                type: {
                  kind: 'NamedType',
                  name: { kind: 'Name', value: 'ID' },
                },
              },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'boardId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'strings' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'ListType',
              type: {
                kind: 'NonNullType',
                type: {
                  kind: 'NamedType',
                  name: { kind: 'Name', value: 'RedStringInput' },
                },
              },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'deleteFokeras' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'ids' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'ids' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'boardId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'boardId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'strings' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'strings' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteFokerasMutation,
  DeleteFokerasMutationVariables
>;
export const DeleteThoughtBubblesDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'DeleteThoughtBubbles' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'ids' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'ListType',
              type: {
                kind: 'NonNullType',
                type: {
                  kind: 'NamedType',
                  name: { kind: 'Name', value: 'ID' },
                },
              },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'deleteFokeras' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'Boolean' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'deleteThoughtBubbles' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'ids' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'ids' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'deleteFokeras' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'deleteFokeras' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteThoughtBubblesMutation,
  DeleteThoughtBubblesMutationVariables
>;
export const ToggleBoardPublicDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'ToggleBoardPublic' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'boardId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'isPublic' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'Boolean' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'toggleBoardPublic' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'boardId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'boardId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'isPublic' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'isPublic' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'isPublic' } },
                { kind: 'Field', name: { kind: 'Name', value: 'shareToken' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ToggleBoardPublicMutation,
  ToggleBoardPublicMutationVariables
>;
export const ImportFromPersonalBoardDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'ImportFromPersonalBoard' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'projectId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'fokeraIds' },
          },
          type: {
            kind: 'ListType',
            type: {
              kind: 'NonNullType',
              type: {
                kind: 'NamedType',
                name: { kind: 'Name', value: 'String' },
              },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'bubbleIds' },
          },
          type: {
            kind: 'ListType',
            type: {
              kind: 'NonNullType',
              type: {
                kind: 'NamedType',
                name: { kind: 'Name', value: 'String' },
              },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'importFromPersonalBoard' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'projectId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'projectId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'fokeraIds' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'fokeraIds' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'bubbleIds' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'bubbleIds' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'projectId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'strings' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'fokeras' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'content' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'positionX' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'positionY' },
                      },
                      { kind: 'Field', name: { kind: 'Name', value: 'width' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'height' },
                      },
                      { kind: 'Field', name: { kind: 'Name', value: 'color' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'thoughtBubbleId' },
                      },
                    ],
                  },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'bubbles' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'label' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'color' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'positionX' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'positionY' },
                      },
                      { kind: 'Field', name: { kind: 'Name', value: 'width' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'height' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'thoughtBubbleId' },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ImportFromPersonalBoardMutation,
  ImportFromPersonalBoardMutationVariables
>;
export const GetUploadUrlDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'GetUploadUrl' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'filename' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'mimeType' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'size' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Int' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'context' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'UploadContext' },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'workspaceId' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'String' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'getUploadUrl' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'filename' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'filename' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'mimeType' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'mimeType' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'size' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'size' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'context' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'context' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'workspaceId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'workspaceId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'uploadUrl' } },
                { kind: 'Field', name: { kind: 'Name', value: 'key' } },
                { kind: 'Field', name: { kind: 'Name', value: 'token' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetUploadUrlMutation,
  GetUploadUrlMutationVariables
>;
export const ConfirmUploadDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'ConfirmUpload' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'key' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'context' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'UploadContext' },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'filename' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'mimeType' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'size' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Int' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'documentId' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'String' } },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'projectId' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'String' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'confirmUpload' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'key' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'key' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'context' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'context' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'filename' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'filename' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'mimeType' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'mimeType' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'size' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'size' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'documentId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'documentId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'projectId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'projectId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'url' } },
                { kind: 'Field', name: { kind: 'Name', value: 'filename' } },
                { kind: 'Field', name: { kind: 'Name', value: 'mimeType' } },
                { kind: 'Field', name: { kind: 'Name', value: 'size' } },
                { kind: 'Field', name: { kind: 'Name', value: 'type' } },
                { kind: 'Field', name: { kind: 'Name', value: 'context' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ConfirmUploadMutation,
  ConfirmUploadMutationVariables
>;
export const DeleteUploadDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'DeleteUpload' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'deleteUpload' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteUploadMutation,
  DeleteUploadMutationVariables
>;
export const UpdateUploadDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UpdateUpload' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'UpdateUploadInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'updateUpload' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'filename' } },
                { kind: 'Field', name: { kind: 'Name', value: 'folderId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'url' } },
                { kind: 'Field', name: { kind: 'Name', value: 'mimeType' } },
                { kind: 'Field', name: { kind: 'Name', value: 'size' } },
                { kind: 'Field', name: { kind: 'Name', value: 'type' } },
                { kind: 'Field', name: { kind: 'Name', value: 'context' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateUploadMutation,
  UpdateUploadMutationVariables
>;
export const RestoreUploadDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'RestoreUpload' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'restoreUpload' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RestoreUploadMutation,
  RestoreUploadMutationVariables
>;
export const HardDeleteUploadDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'HardDeleteUpload' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'hardDeleteUpload' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  HardDeleteUploadMutation,
  HardDeleteUploadMutationVariables
>;
export const HardDeleteDocumentDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'HardDeleteDocument' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'hardDeleteDocument' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  HardDeleteDocumentMutation,
  HardDeleteDocumentMutationVariables
>;
export const HardDeleteFolderDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'HardDeleteFolder' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'hardDeleteFolder' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  HardDeleteFolderMutation,
  HardDeleteFolderMutationVariables
>;
export const HardDeleteProjectDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'HardDeleteProject' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'hardDeleteProject' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  HardDeleteProjectMutation,
  HardDeleteProjectMutationVariables
>;
export const EmptyAllTrashDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'EmptyAllTrash' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'workspaceId' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'emptyAllTrash' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'workspaceId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'workspaceId' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  EmptyAllTrashMutation,
  EmptyAllTrashMutationVariables
>;
export const GetNotificationsDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'GetNotifications' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'userId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'getNotifications' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'userId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'userId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'type' } },
                { kind: 'Field', name: { kind: 'Name', value: 'message' } },
                { kind: 'Field', name: { kind: 'Name', value: 'action' } },
                { kind: 'Field', name: { kind: 'Name', value: 'priority' } },
                { kind: 'Field', name: { kind: 'Name', value: 'projectId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'ticketId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'ticketTitle' } },
                { kind: 'Field', name: { kind: 'Name', value: 'docId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'docName' } },
                { kind: 'Field', name: { kind: 'Name', value: 'boardId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'actorId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'actorName' } },
                { kind: 'Field', name: { kind: 'Name', value: 'userId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'metadata' } },
                { kind: 'Field', name: { kind: 'Name', value: 'read' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetNotificationsQuery,
  GetNotificationsQueryVariables
>;
export const MarkNotificationAsReadDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'MarkNotificationAsRead' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'markNotificationAsRead' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'read' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  MarkNotificationAsReadMutation,
  MarkNotificationAsReadMutationVariables
>;
export const MarkAllNotificationsAsReadDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'MarkAllNotificationsAsRead' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'userId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'markAllNotificationsAsRead' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'userId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'userId' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  MarkAllNotificationsAsReadMutation,
  MarkAllNotificationsAsReadMutationVariables
>;
export const OnNotificationDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'subscription',
      name: { kind: 'Name', value: 'OnNotification' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'userId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'onNotification' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'userId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'userId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'type' } },
                { kind: 'Field', name: { kind: 'Name', value: 'message' } },
                { kind: 'Field', name: { kind: 'Name', value: 'action' } },
                { kind: 'Field', name: { kind: 'Name', value: 'priority' } },
                { kind: 'Field', name: { kind: 'Name', value: 'projectId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'ticketId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'ticketTitle' } },
                { kind: 'Field', name: { kind: 'Name', value: 'docId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'docName' } },
                { kind: 'Field', name: { kind: 'Name', value: 'boardId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'actorId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'actorName' } },
                { kind: 'Field', name: { kind: 'Name', value: 'userId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'metadata' } },
                { kind: 'Field', name: { kind: 'Name', value: 'read' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  OnNotificationSubscription,
  OnNotificationSubscriptionVariables
>;
export const MyBookmarksDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'MyBookmarks' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'projectId' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'String' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'myBookmarks' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'projectId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'projectId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'documentId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'projectId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'document' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'folderId' },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<MyBookmarksQuery, MyBookmarksQueryVariables>;
export const GetMyDocumentsDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'GetMyDocuments' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'workspaceId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'projectId' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'String' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'myDocuments' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'workspaceId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'workspaceId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'projectId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'projectId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'sid' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'authorId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'projectId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'folderId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'isPublic' } },
                { kind: 'Field', name: { kind: 'Name', value: 'shareToken' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'version' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<GetMyDocumentsQuery, GetMyDocumentsQueryVariables>;
export const GetDocumentDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'GetDocument' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'document' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'sid' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'content' } },
                { kind: 'Field', name: { kind: 'Name', value: 'rawContent' } },
                { kind: 'Field', name: { kind: 'Name', value: 'authorId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'projectId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'folderId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'version' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<GetDocumentQuery, GetDocumentQueryVariables>;
export const DocumentGraphDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'DocumentGraph' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'workspaceId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'projectId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'documentGraph' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'workspaceId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'workspaceId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'projectId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'projectId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'nodes' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'linkCount' },
                      },
                    ],
                  },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'edges' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'sourceId' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'targetId' },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<DocumentGraphQuery, DocumentGraphQueryVariables>;
export const DocumentBacklinksDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'DocumentBacklinks' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'documentId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'documentBacklinks' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'documentId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'documentId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'sid' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'authorId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DocumentBacklinksQuery,
  DocumentBacklinksQueryVariables
>;
export const DocumentOutgoingLinksDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'DocumentOutgoingLinks' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'documentId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'documentOutgoingLinks' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'documentId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'documentId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'sid' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'authorId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DocumentOutgoingLinksQuery,
  DocumentOutgoingLinksQueryVariables
>;
export const PublicDocumentDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'PublicDocument' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'shareToken' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'publicDocument' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'shareToken' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'shareToken' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'content' } },
                { kind: 'Field', name: { kind: 'Name', value: 'content' } },
                { kind: 'Field', name: { kind: 'Name', value: 'rawContent' } },
                { kind: 'Field', name: { kind: 'Name', value: 'isPublic' } },
                { kind: 'Field', name: { kind: 'Name', value: 'version' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<PublicDocumentQuery, PublicDocumentQueryVariables>;
export const GetMyFoldersDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'GetMyFolders' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'projectId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'myFolders' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'projectId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'projectId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'authorId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'projectId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'parentId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<GetMyFoldersQuery, GetMyFoldersQueryVariables>;
export const GetFolderDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'GetFolder' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'folder' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'authorId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'projectId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'parentId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<GetFolderQuery, GetFolderQueryVariables>;
export const GetKanbanTicketsDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'GetKanbanTickets' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'projectId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'kanbanTickets' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'projectId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'projectId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'title' } },
                { kind: 'Field', name: { kind: 'Name', value: 'status' } },
                { kind: 'Field', name: { kind: 'Name', value: 'priority' } },
                { kind: 'Field', name: { kind: 'Name', value: 'position' } },
                { kind: 'Field', name: { kind: 'Name', value: 'projectId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'authorId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'assigneeIds' } },
                { kind: 'Field', name: { kind: 'Name', value: 'dueDate' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'commentCount' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'attachmentCount' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'author' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'email' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'image' } },
                    ],
                  },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'assignees' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'email' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'image' } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetKanbanTicketsQuery,
  GetKanbanTicketsQueryVariables
>;
export const GetKanbanTicketDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'GetKanbanTicket' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'kanbanTicket' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'title' } },
                { kind: 'Field', name: { kind: 'Name', value: 'description' } },
                { kind: 'Field', name: { kind: 'Name', value: 'status' } },
                { kind: 'Field', name: { kind: 'Name', value: 'priority' } },
                { kind: 'Field', name: { kind: 'Name', value: 'position' } },
                { kind: 'Field', name: { kind: 'Name', value: 'projectId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'authorId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'assigneeIds' } },
                { kind: 'Field', name: { kind: 'Name', value: 'dueDate' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'commentCount' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'attachmentCount' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'author' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'email' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'image' } },
                    ],
                  },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'assignees' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'email' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'image' } },
                    ],
                  },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'comments' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'content' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'createdAt' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'author' },
                        selectionSet: {
                          kind: 'SelectionSet',
                          selections: [
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'id' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'name' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'image' },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'attachments' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'upload' },
                        selectionSet: {
                          kind: 'SelectionSet',
                          selections: [
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'id' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'url' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'filename' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'mimeType' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'size' },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'documentLinks' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'document' },
                        selectionSet: {
                          kind: 'SelectionSet',
                          selections: [
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'id' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'name' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'sid' },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'fokeraLinks' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'fokera' },
                        selectionSet: {
                          kind: 'SelectionSet',
                          selections: [
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'id' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'name' },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'watchers' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'user' },
                        selectionSet: {
                          kind: 'SelectionSet',
                          selections: [
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'id' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'name' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'image' },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetKanbanTicketQuery,
  GetKanbanTicketQueryVariables
>;
export const GetMyFokerasDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'GetMyFokeras' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'workspaceId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'projectId' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'String' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'myFokeras' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'workspaceId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'workspaceId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'projectId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'projectId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<GetMyFokerasQuery, GetMyFokerasQueryVariables>;
export const GetMyOrganizationsDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'GetMyOrganizations' },
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'myOrganizations' },
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'slug' } },
                { kind: 'Field', name: { kind: 'Name', value: 'logo' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetMyOrganizationsQuery,
  GetMyOrganizationsQueryVariables
>;
export const GetOrganizationDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'GetOrganization' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'organization' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'slug' } },
                { kind: 'Field', name: { kind: 'Name', value: 'logo' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetOrganizationQuery,
  GetOrganizationQueryVariables
>;
export const GetWorkspaceMembersDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'GetWorkspaceMembers' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'workspaceId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'workspaceMembers' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'workspaceId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'workspaceId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'organizationId' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'userId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'email' } },
                { kind: 'Field', name: { kind: 'Name', value: 'role' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'user' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'image' } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetWorkspaceMembersQuery,
  GetWorkspaceMembersQueryVariables
>;
export const GetMyProjectsDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'GetMyProjects' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'workspaceId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'myProjects' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'workspaceId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'workspaceId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'authorId' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'organizationId' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'documentCount' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'position' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<GetMyProjectsQuery, GetMyProjectsQueryVariables>;
export const GetProjectDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'GetProject' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'project' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'authorId' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'organizationId' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'documentCount' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'position' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<GetProjectQuery, GetProjectQueryVariables>;
export const ThoughtsBoardDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'ThoughtsBoard' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'projectId' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'shareToken' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'String' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'thoughtsBoard' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'projectId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'projectId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'shareToken' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'shareToken' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'projectId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'type' } },
                { kind: 'Field', name: { kind: 'Name', value: 'isPublic' } },
                { kind: 'Field', name: { kind: 'Name', value: 'shareToken' } },
                { kind: 'Field', name: { kind: 'Name', value: 'strings' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'fokeras' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'content' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'positionX' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'positionY' },
                      },
                      { kind: 'Field', name: { kind: 'Name', value: 'width' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'height' },
                      },
                      { kind: 'Field', name: { kind: 'Name', value: 'color' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'thoughtBubbleId' },
                      },
                    ],
                  },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'bubbles' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'label' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'color' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'positionX' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'positionY' },
                      },
                      { kind: 'Field', name: { kind: 'Name', value: 'width' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'height' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'thoughtBubbleId' },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<ThoughtsBoardQuery, ThoughtsBoardQueryVariables>;
export const PersonalThoughtsBoardDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'PersonalThoughtsBoard' },
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'personalThoughtsBoard' },
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'type' } },
                { kind: 'Field', name: { kind: 'Name', value: 'isPublic' } },
                { kind: 'Field', name: { kind: 'Name', value: 'shareToken' } },
                { kind: 'Field', name: { kind: 'Name', value: 'strings' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'fokeras' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'content' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'positionX' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'positionY' },
                      },
                      { kind: 'Field', name: { kind: 'Name', value: 'width' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'height' },
                      },
                      { kind: 'Field', name: { kind: 'Name', value: 'color' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'thoughtBubbleId' },
                      },
                    ],
                  },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'bubbles' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'label' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'color' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'positionX' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'positionY' },
                      },
                      { kind: 'Field', name: { kind: 'Name', value: 'width' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'height' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'thoughtBubbleId' },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  PersonalThoughtsBoardQuery,
  PersonalThoughtsBoardQueryVariables
>;
export const GetDeletedDocumentsDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'GetDeletedDocuments' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'workspaceId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'deletedDocuments' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'workspaceId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'workspaceId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'deletedAt' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'author' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'email' } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetDeletedDocumentsQuery,
  GetDeletedDocumentsQueryVariables
>;
export const GetDeletedFoldersDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'GetDeletedFolders' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'workspaceId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'deletedFolders' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'workspaceId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'workspaceId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'deletedAt' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'author' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'email' } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetDeletedFoldersQuery,
  GetDeletedFoldersQueryVariables
>;
export const GetDeletedProjectsDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'GetDeletedProjects' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'workspaceId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'deletedProjects' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'workspaceId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'workspaceId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'deletedAt' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'author' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'email' } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetDeletedProjectsQuery,
  GetDeletedProjectsQueryVariables
>;
export const GetDeletedUploadsDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'GetDeletedUploads' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'workspaceId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'deletedUploads' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'workspaceId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'workspaceId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'filename' } },
                { kind: 'Field', name: { kind: 'Name', value: 'mimeType' } },
                { kind: 'Field', name: { kind: 'Name', value: 'size' } },
                { kind: 'Field', name: { kind: 'Name', value: 'type' } },
                { kind: 'Field', name: { kind: 'Name', value: 'context' } },
                { kind: 'Field', name: { kind: 'Name', value: 'deletedAt' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'user' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'email' } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetDeletedUploadsQuery,
  GetDeletedUploadsQueryVariables
>;
export const DocumentAttachmentsDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'DocumentAttachments' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'documentId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'documentAttachments' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'documentId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'documentId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'url' } },
                { kind: 'Field', name: { kind: 'Name', value: 'filename' } },
                { kind: 'Field', name: { kind: 'Name', value: 'mimeType' } },
                { kind: 'Field', name: { kind: 'Name', value: 'size' } },
                { kind: 'Field', name: { kind: 'Name', value: 'type' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DocumentAttachmentsQuery,
  DocumentAttachmentsQueryVariables
>;
export const ProjectAttachmentsDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'ProjectAttachments' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'projectId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'projectAttachments' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'projectId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'projectId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'url' } },
                { kind: 'Field', name: { kind: 'Name', value: 'filename' } },
                { kind: 'Field', name: { kind: 'Name', value: 'mimeType' } },
                { kind: 'Field', name: { kind: 'Name', value: 'size' } },
                { kind: 'Field', name: { kind: 'Name', value: 'type' } },
                { kind: 'Field', name: { kind: 'Name', value: 'folderId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ProjectAttachmentsQuery,
  ProjectAttachmentsQueryVariables
>;
export const DocumentUpdatedDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'subscription',
      name: { kind: 'Name', value: 'DocumentUpdated' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'documentId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'documentUpdated' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'documentId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'documentId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'documentId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedBy' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'documentName' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'updatedByName' },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DocumentUpdatedSubscription,
  DocumentUpdatedSubscriptionVariables
>;
export const OnTicketUpdatedDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'subscription',
      name: { kind: 'Name', value: 'OnTicketUpdated' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'ticketId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'ticketUpdated' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'ticketId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'ticketId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'ticketId' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedBy' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'updatedByName' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'ticketTitle' } },
                { kind: 'Field', name: { kind: 'Name', value: 'changeType' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  OnTicketUpdatedSubscription,
  OnTicketUpdatedSubscriptionVariables
>;
export const PresenceChangedDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'subscription',
      name: { kind: 'Name', value: 'PresenceChanged' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'docId' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'String' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'presenceChanged' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'docId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'docId' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'activeUsers' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'userId' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'blockId' },
                      },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'lastSeen' },
                      },
                    ],
                  },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'lockedBy' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'lockedByName' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'locks' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'blockId' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'userId' },
                      },
                      { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'lastSeen' },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  PresenceChangedSubscription,
  PresenceChangedSubscriptionVariables
>;
