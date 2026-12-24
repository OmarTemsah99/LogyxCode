import type { EventBusPort, EventHandler } from '@logyx/core';

type AnyHandler = EventHandler<unknown>;
type Waiter<T> = (result: IteratorResult<T>) => void;

export class InMemoryEventBusAdapter implements EventBusPort {
  private readonly listeners = new Map<string, Set<AnyHandler>>();

  public async publish<T = unknown>(topic: string, payload: T): Promise<void> {
    const handlers = this.listeners.get(topic);
    if (!handlers || handlers.size === 0) {
      return;
    }

    const snapshot = Array.from(handlers);
    await Promise.all(snapshot.map((handler) => handler(payload)));
  }

  public subscribe<T = unknown>(
    topic: string,
    handler: EventHandler<T>,
  ): () => void {
    const typedHandler = handler as AnyHandler;
    let topicListeners = this.listeners.get(topic);
    if (!topicListeners) {
      topicListeners = new Set<AnyHandler>();
      this.listeners.set(topic, topicListeners);
    }
    topicListeners.add(typedHandler);

    let unsubscribed = false;
    return () => {
      if (unsubscribed) {
        return;
      }
      unsubscribed = true;
      const current = this.listeners.get(topic);
      if (!current) {
        return;
      }
      current.delete(typedHandler);
      if (current.size === 0) {
        this.listeners.delete(topic);
      }
    };
  }

  public asyncIterator<T = unknown>(topic: string): AsyncIterableIterator<T> {
    const queue: T[] = [];
    const waiters: Array<Waiter<T>> = [];
    let closed = false;

    const unsubscribe = this.subscribe<T>(topic, (payload) => {
      if (closed) {
        return;
      }
      const waiter = waiters.shift();
      if (waiter) {
        waiter({ value: payload, done: false });
        return;
      }
      queue.push(payload);
    });

    const close = (): void => {
      if (closed) {
        return;
      }
      closed = true;
      unsubscribe();
      queue.length = 0;
      while (waiters.length > 0) {
        const waiter = waiters.shift();
        waiter?.({ value: undefined, done: true });
      }
    };

    const iterator: AsyncIterableIterator<T> = {
      next(): Promise<IteratorResult<T>> {
        if (queue.length > 0) {
          const nextValue = queue.shift() as T;
          return Promise.resolve({ value: nextValue, done: false });
        }
        if (closed) {
          return Promise.resolve({ value: undefined, done: true });
        }
        return new Promise<IteratorResult<T>>((resolve) => {
          waiters.push(resolve);
        });
      },
      return(): Promise<IteratorResult<T>> {
        close();
        return Promise.resolve({ value: undefined, done: true });
      },
      throw(error?: unknown): Promise<IteratorResult<T>> {
        close();
        return Promise.reject(error);
      },
      [Symbol.asyncIterator](): AsyncIterableIterator<T> {
        return iterator;
      },
    };

    return iterator;
  }
}
