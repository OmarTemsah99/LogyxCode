export interface PluginStorageScope {
  workspaceId: string;
  pluginId: string;
  namespace: string;
}

export interface PluginStoragePort {
  get<T = unknown>(scope: PluginStorageScope, key: string): Promise<T | null>;
  set<T = unknown>(scope: PluginStorageScope, key: string, value: T): Promise<void>;
  delete(scope: PluginStorageScope, key: string): Promise<void>;
  list(scope: PluginStorageScope, prefix?: string): Promise<string[]>;
}
