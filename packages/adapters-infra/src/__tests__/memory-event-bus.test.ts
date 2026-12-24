import { describe, expect, it, jest } from '@jest/globals';
import { InMemoryEventBusAdapter } from '../events/memory.js';

describe('InMemoryEventBusAdapter', () => {
  it('delivers published payloads to all subscribers and supports idempotent unsubscribe', async () => {
    const bus = new InMemoryEventBusAdapter();
    const h1 = jest.fn();
    const h2 = jest.fn();

    const unsub1 = bus.subscribe<{ count: number }>('doc.updated', h1);
    bus.subscribe<{ count: number }>('doc.updated', h2);

    await bus.publish('doc.updated', { count: 1 });
    expect(h1).toHaveBeenCalledWith({ count: 1 });
    expect(h2).toHaveBeenCalledWith({ count: 1 });

    unsub1();
    unsub1();
    await bus.publish('doc.updated', { count: 2 });
    expect(h1).toHaveBeenCalledTimes(1);
    expect(h2).toHaveBeenCalledTimes(2);
  });

  it('supports unsubscribing safely during publish', async () => {
    const bus = new InMemoryEventBusAdapter();
    const calls: string[] = [];
    let unsub: () => void = () => undefined;

    unsub = bus.subscribe('evt', () => {
      calls.push('first');
      unsub();
    });
    bus.subscribe('evt', () => {
      calls.push('second');
    });

    await bus.publish('evt', null);
    expect(calls).toEqual(['first', 'second']);
  });

  it('streams buffered and future events via asyncIterator and cleans up on return()', async () => {
    const bus = new InMemoryEventBusAdapter();
    const iter = bus.asyncIterator<string>('stream');

    // Published before next() is called -> must be buffered
    await bus.publish('stream', 'first');
    expect(await iter.next()).toEqual({ value: 'first', done: false });

    // Awaited future event
    const pendingNext = iter.next();
    await bus.publish('stream', 'second');
    expect(await pendingNext).toEqual({ value: 'second', done: false });

    // Closing resolves pending waiters and stops delivery
    const closingWaiter = iter.next();
    expect(await iter.return?.()).toEqual({ value: undefined, done: true });
    expect(await closingWaiter).toEqual({ value: undefined, done: true });

    await bus.publish('stream', 'after-close');
    expect(await iter.next()).toEqual({ value: undefined, done: true });
  });

  it('cleans up subscription when throw() is called on asyncIterator', async () => {
    const bus = new InMemoryEventBusAdapter();
    const iter = bus.asyncIterator<string>('err-stream');
    const boom = new Error('stream aborted');

    await expect(iter.throw?.(boom)).rejects.toThrow('stream aborted');
    expect(await iter.next()).toEqual({ value: undefined, done: true });
  });
});
