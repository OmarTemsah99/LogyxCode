import { Injectable, Logger } from '@nestjs/common';
import { PresenceState, LockState } from './entities/presence.entity.js';
import { PubSub } from 'graphql-subscriptions';

export const presencePubSub = new PubSub();

/**
 * PresenceService manages real-time user activity tracking and document locking.
 * It tracks which users are currently viewing/editing a document and which user
 * currently holds the exclusive edit lock.
 */
@Injectable()
export class PresenceService {
  private readonly logger = new Logger(PresenceService.name);

  /**
   * Internal state mapping document IDs to a map of user IDs and their presence status.
   * Format: docId -> Map<userId, PresenceState>
   */
  private documentPresence = new Map<string, Map<string, PresenceState>>();

  /**
   * Internal state mapping document IDs to the user who currently holds the edit lock for each block.
   * Format: docId -> Map<blockId, { userId, lastSeen }>
   */
  private documentLocks = new Map<
    string,
    Map<string, { userId: string; name: string; lastSeen: Date }>
  >();

  /**
   * Updates a user's presence in a document.
   */
  async updatePresence(
    docId: string,
    userId: string,
    blockId: string,
    name: string,
  ): Promise<{
    activeUsers: PresenceState[];
    lockedBy: string | null;
    locks: LockState[];
  }> {
    if (!this.documentPresence.has(docId)) {
      this.documentPresence.set(docId, new Map());
    }

    if (!this.documentLocks.has(docId)) {
      this.documentLocks.set(docId, new Map());
    }

    const docPresence = this.documentPresence.get(docId)!;
    const docLocks = this.documentLocks.get(docId)!;

    const newState: PresenceState = {
      userId,
      blockId,
      name,
      lastSeen: new Date(),
    };

    docPresence.set(userId, newState);

    const activeUsers = Array.from(docPresence.values());

    // Lock logic: acquire if block is unlocked, or refresh if we already hold it
    let currentBlockLock = docLocks.get(blockId);
    if (!currentBlockLock || currentBlockLock.userId === userId) {
      docLocks.set(blockId, { userId, name, lastSeen: new Date() });
      currentBlockLock = docLocks.get(blockId);
    }

    const currentLocks = Array.from(docLocks.entries()).map(
      ([bid, lock]) => ({
        blockId: bid,
        userId: lock.userId,
        name: lock.name,
        lastSeen: lock.lastSeen,
      }),
    );

    // Broadcast the updated state
    await presencePubSub.publish('presenceChanged', {
      presenceChanged: {
        docId,
        activeUsers,
        lockedBy: currentBlockLock?.userId || null,
        locks: currentLocks,
      },
    });

    return {
      activeUsers,
      lockedBy: currentBlockLock?.userId || null,
      locks: currentLocks,
    };
  }

  /**
   * Gets the lock for a specific block in a document.
   */
  getLock(docId: string, blockId?: string): string | null {
    const docLocks = this.documentLocks.get(docId);
    if (!docLocks) return null;
    if (blockId) {
      return docLocks.get(blockId)?.userId || null;
    }
    // Return the first lock if no blockId provided (legacy support)
    const firstLock = docLocks.values().next().value;
    return firstLock ? firstLock.userId : null;
  }

  /**
   * Explicitly removes a user's presence and frees their lock immediately
   */
  async removePresence(
    docId: string,
    userId: string,
  ): Promise<{
    activeUsers: PresenceState[];
    lockedBy: string | null;
    locks: LockState[];
  }> {
    let activeUsers: PresenceState[] = [];
    let changed = false;

    if (this.documentPresence.has(docId)) {
      const docPresence = this.documentPresence.get(docId)!;
      if (docPresence.has(userId)) {
        docPresence.delete(userId);
        changed = true;
      }
      activeUsers = Array.from(docPresence.values());
    }

    const docLocks = this.documentLocks.get(docId);
    if (docLocks) {
      for (const [blockId, lock] of docLocks.entries()) {
        if (lock.userId === userId) {
          docLocks.delete(blockId);
          changed = true;
        }
      }
    }

    const currentLocks = docLocks
      ? Array.from(docLocks.entries()).map(([bid, lock]) => ({
          blockId: bid,
          userId: lock.userId,
          name: lock.name,
          lastSeen: lock.lastSeen,
        }))
      : [];

    if (changed) {
      await presencePubSub.publish('presenceChanged', {
        presenceChanged: {
          docId,
          activeUsers,
          lockedBy: null, // Legacy support field
          locks: currentLocks,
        },
      });
    }

    // Cleanup empty maps
    if (this.documentPresence.get(docId)?.size === 0) {
      this.documentPresence.delete(docId);
    }
    if (this.documentLocks.get(docId)?.size === 0) {
      this.documentLocks.delete(docId);
    }

    return { activeUsers, lockedBy: null, locks: currentLocks };
  }

  /**
   * Gets the current presence state for a document.
   */
  getPresence(docId: string): PresenceState[] {
    const docPresence = this.documentPresence.get(docId);
    if (!docPresence) return [];
    return Array.from(docPresence.values());
  }

  /**
   * Prunes stale presence states (older than 30 seconds).
   * Intended to be called by a cron job periodically.
   */
  async pruneStalePresence() {
    const now = new Date().getTime();
    const staleThresholdMs = 30000; // 30 seconds

    for (const [docId, docPresence] of this.documentPresence.entries()) {
      let changed = false;

      for (const [userId, state] of docPresence.entries()) {
        if (now - state.lastSeen.getTime() > staleThresholdMs) {
          docPresence.delete(userId);
          changed = true;
          this.logger.debug(
            `Pruned stale presence for user ${userId} in doc ${docId}`,
          );
        }
      }

      // Check lock expiration
      const docLocks = this.documentLocks.get(docId);
      if (docLocks) {
        for (const [blockId, lock] of docLocks.entries()) {
          if (now - lock.lastSeen.getTime() > staleThresholdMs) {
            docLocks.delete(blockId);
            changed = true;
            this.logger.debug(
              `Pruned stale lock for block ${blockId} in doc ${docId}`,
            );
          }
        }
      }

      if (changed) {
        const currentLocks = docLocks
          ? Array.from(docLocks.entries()).map(([bid, lock]) => ({
              blockId: bid,
              userId: lock.userId,
              name: lock.name,
              lastSeen: lock.lastSeen,
            }))
          : [];

        // Broadcast the updated state after pruning
        await presencePubSub.publish('presenceChanged', {
          presenceChanged: {
            docId,
            activeUsers: Array.from(docPresence.values()),
            lockedBy: null,
            locks: currentLocks,
          },
        });
      }

      // Cleanup empty maps
      if (docPresence.size === 0) {
        this.documentPresence.delete(docId);
      }
      if (docLocks && docLocks.size === 0) {
        this.documentLocks.delete(docId);
      }
    }
  }
}
