export type EventHandler<T = unknown> = (payload: T) => void | Promise<void>;

export interface EventBusPort {
  publish<T = unknown>(topic: string, payload: T): Promise<void>;
  subscribe<T = unknown>(topic: string, handler: EventHandler<T>): () => void;
  asyncIterator<T = unknown>(topic: string): AsyncIterableIterator<T>;
}
