import type {
  AnyFieldResolver,
  AnySubscriptionResolver,
  ResolverModule,
} from '../context.js';
import { documentsBookmarksResolvers } from './documents-bookmarks.resolvers.js';
import { kanbanResolvers } from './kanban.resolvers.js';
import { notificationsApiKeysSyncResolvers } from './notifications-apikeys-sync.resolvers.js';
import { organizationsUsersResolvers } from './organizations-users.resolvers.js';
import { projectsFoldersResolvers } from './projects-folders.resolvers.js';
import { thoughtsBoardResolvers } from './thoughts-board.resolvers.js';
import { uploadsTrashSearchResolvers } from './uploads-trash-search.resolvers.js';

export interface MergedResolvers {
  readonly Query: Record<string, AnyFieldResolver>;
  readonly Mutation: Record<string, AnyFieldResolver>;
  readonly Subscription: Record<string, AnySubscriptionResolver>;
  readonly Types: Record<string, Record<string, AnyFieldResolver>>;
}

const MODULES: readonly ResolverModule[] = [
  organizationsUsersResolvers,
  projectsFoldersResolvers,
  documentsBookmarksResolvers,
  thoughtsBoardResolvers,
  kanbanResolvers,
  uploadsTrashSearchResolvers,
  notificationsApiKeysSyncResolvers,
];

function mergeTypeFields(
  target: Record<string, Record<string, AnyFieldResolver>>,
  source: ResolverModule['Types'],
): void {
  if (!source) {
    return;
  }
  for (const [typeName, fields] of Object.entries(source)) {
    target[typeName] = { ...(target[typeName] ?? {}), ...fields };
  }
}

export function buildMergedResolvers(): MergedResolvers {
  const Query: Record<string, AnyFieldResolver> = {};
  const Mutation: Record<string, AnyFieldResolver> = {};
  const Subscription: Record<string, AnySubscriptionResolver> = {};
  const Types: Record<string, Record<string, AnyFieldResolver>> = {};

  for (const mod of MODULES) {
    Object.assign(Query, mod.Query);
    Object.assign(Mutation, mod.Mutation);
    Object.assign(Subscription, mod.Subscription);
    mergeTypeFields(Types, mod.Types);
  }

  return { Query, Mutation, Subscription, Types };
}

export const LOCAL_GRAPHQL_RESOLVERS: MergedResolvers = buildMergedResolvers();
