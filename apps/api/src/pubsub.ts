import { InMemoryEventBusAdapter } from '@logyx/adapters-infra/events/memory';
import type { EventBusPort, EventHandler } from '@logyx/core';

export const sharedEventBus: EventBusPort = new InMemoryEventBusAdapter();

export interface PubSubCompat extends EventBusPort {
  asyncIterableIterator<T = unknown>(topic: string): AsyncIterableIterator<T>;
}

export const pubSub: PubSubCompat = {
  publish: <T = unknown>(topic: string, payload: T): Promise<void> =>
    sharedEventBus.publish(topic, payload),
  subscribe: <T = unknown>(
    topic: string,
    handler: EventHandler<T>,
  ): (() => void) => sharedEventBus.subscribe(topic, handler),
  asyncIterator: <T = unknown>(topic: string): AsyncIterableIterator<T> =>
    sharedEventBus.asyncIterator<T>(topic),
  asyncIterableIterator: <T = unknown>(
    topic: string,
  ): AsyncIterableIterator<T> => sharedEventBus.asyncIterator<T>(topic),
};
