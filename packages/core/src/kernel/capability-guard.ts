import { CapabilityDeniedError } from '../errors/domain-errors.js';
import type {
  CoreRepositories,
  PluginStoragePort,
  PluginStorageScope,
} from '../ports/index.js';
import type {
  LogyxKernelAdapters,
  PluginCapability,
} from './types.js';

function assertCapability(
  pluginId: string,
  granted: ReadonlySet<PluginCapability>,
  required: PluginCapability,
): void {
  if (!granted.has(required)) {
    throw new CapabilityDeniedError(pluginId, required);
  }
}

function assertAnyCapability(
  pluginId: string,
  granted: ReadonlySet<PluginCapability>,
  primary: PluginCapability,
  legacy: PluginCapability,
): void {
  if (!granted.has(primary) && !granted.has(legacy)) {
    throw new CapabilityDeniedError(pluginId, primary);
  }
}

function createScopedStorage(
  pluginId: string,
  storage: PluginStoragePort,
): PluginStoragePort {
  const enforceScope = (scope: PluginStorageScope): PluginStorageScope => {
    if (scope.pluginId !== pluginId) {
      throw new CapabilityDeniedError(
        pluginId,
        'storage',
        `Plugin '${pluginId}' cannot access storage for plugin '${scope.pluginId}'`,
      );
    }
    return scope;
  };

  return {
    get: (scope, key) => storage.get(enforceScope(scope), key),
    set: (scope, key, value) => storage.set(enforceScope(scope), key, value),
    delete: (scope, key) => storage.delete(enforceScope(scope), key),
    list: (scope, prefix) => storage.list(enforceScope(scope), prefix),
  };
}

function createGuardedRepositories(
  pluginId: string,
  granted: ReadonlySet<PluginCapability>,
  repos: CoreRepositories,
): CoreRepositories {
  return {
    get uploads() {
      assertCapability(pluginId, granted, 'persistence:uploads');
      return repos.uploads;
    },
    get bookmarks() {
      assertCapability(pluginId, granted, 'persistence:bookmarks');
      return repos.bookmarks;
    },
    get documents() {
      assertCapability(pluginId, granted, 'persistence:documents');
      return repos.documents;
    },
    get projects() {
      assertAnyCapability(pluginId, granted, 'persistence:projects', 'persistence:workspace');
      return repos.projects;
    },
    get folders() {
      assertAnyCapability(pluginId, granted, 'persistence:folders', 'persistence:workspace');
      return repos.folders;
    },
    get memberships() {
      assertAnyCapability(pluginId, granted, 'persistence:organizations', 'persistence:workspace');
      return repos.memberships;
    },
    get organizations() {
      assertAnyCapability(pluginId, granted, 'persistence:organizations', 'persistence:workspace');
      return repos.organizations;
    },
    get users() {
      assertAnyCapability(pluginId, granted, 'persistence:users', 'persistence:workspace');
      return repos.users;
    },
    get apiKeys() {
      assertCapability(pluginId, granted, 'persistence:api-keys');
      return repos.apiKeys;
    },
    get projectGraph() {
      assertCapability(pluginId, granted, 'persistence:documents');
      return repos.projectGraph;
    },
    get thoughtsBoards() {
      assertCapability(pluginId, granted, 'persistence:thoughts-boards');
      return repos.thoughtsBoards;
    },
    get boardElements() {
      assertCapability(pluginId, granted, 'persistence:board-elements');
      return repos.boardElements;
    },
    get fokeras() {
      assertCapability(pluginId, granted, 'persistence:fokeras');
      return repos.fokeras;
    },
    get thoughtBubbles() {
      assertCapability(pluginId, granted, 'persistence:thought-bubbles');
      return repos.thoughtBubbles;
    },
    get kanbanColumns() {
      assertCapability(pluginId, granted, 'persistence:kanban');
      return repos.kanbanColumns;
    },
    get kanbanTickets() {
      assertCapability(pluginId, granted, 'persistence:kanban');
      return repos.kanbanTickets;
    },
    get ticketCollaboration() {
      assertCapability(pluginId, granted, 'persistence:kanban');
      return repos.ticketCollaboration;
    },
    get ticketLinks() {
      assertCapability(pluginId, granted, 'persistence:kanban');
      return repos.ticketLinks;
    },
    get notifications() {
      assertCapability(pluginId, granted, 'persistence:notifications');
      return repos.notifications;
    },
    get workspaceSearch() {
      assertCapability(pluginId, granted, 'persistence:search');
      return repos.workspaceSearch;
    },
    get entityBatch() {
      assertCapability(pluginId, granted, 'persistence:search');
      return repos.entityBatch;
    },
    get sync() {
      assertCapability(pluginId, granted, 'persistence:sync');
      return repos.sync;
    },
    get pluginRecords() {
      assertCapability(pluginId, granted, 'persistence:sync');
      return repos.pluginRecords;
    },
  };
}

export function createGuardedAdapters(
  pluginId: string,
  permissions: readonly PluginCapability[],
  adapters: LogyxKernelAdapters,
): LogyxKernelAdapters {
  const granted = new Set<PluginCapability>(permissions);
  const guardedRepos = createGuardedRepositories(pluginId, granted, adapters.repos);
  const scopedStorage = createScopedStorage(pluginId, adapters.storage);

  return {
    repos: guardedRepos,
    ids: adapters.ids,
    clock: adapters.clock,
    logger: adapters.logger,
    config: adapters.config,
    get unitOfWork() {
      assertCapability(pluginId, granted, 'persistence:uow');
      return {
        run: <T>(work: (repos: CoreRepositories) => Promise<T>): Promise<T> =>
          adapters.unitOfWork.run((txRepos) =>
            work(createGuardedRepositories(pluginId, granted, txRepos)),
          ),
      };
    },
    get blobs() {
      assertCapability(pluginId, granted, 'blobs');
      return adapters.blobs;
    },
    get mail() {
      assertCapability(pluginId, granted, 'mail');
      return adapters.mail;
    },
    get events() {
      assertCapability(pluginId, granted, 'events');
      return adapters.events;
    },
    get docFormat() {
      assertCapability(pluginId, granted, 'docFormat');
      return adapters.docFormat;
    },
    get crypto() {
      assertCapability(pluginId, granted, 'crypto');
      return adapters.crypto;
    },
    get storage() {
      assertCapability(pluginId, granted, 'storage');
      return scopedStorage;
    },
    get notifications() {
      assertCapability(pluginId, granted, 'notifications');
      return adapters.notifications;
    },
    get outbox() {
      assertCapability(pluginId, granted, 'outbox');
      return adapters.outbox;
    },
    get search() {
      assertCapability(pluginId, granted, 'search');
      return adapters.search;
    },
  };
}

export function ensureCapability(
  pluginId: string,
  permissions: readonly PluginCapability[],
  required: PluginCapability,
): void {
  if (!permissions.includes(required)) {
    throw new CapabilityDeniedError(pluginId, required);
  }
}
