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
   * Internal state mapping document IDs to a map of block IDs and their lock status.
   * Format: docId -> Map<blockId, LockState>
   */
  private documentLocks = new Map<string, Map<string, LockState>>();

  /**
   * Updates a user's presence in a document and attempts to acquire/refresh a lock.
   */
  async updatePresence(
    docId: string,
    userId: string,
    blockId: string,
    name: string,
  ): Promise<{
    activeUsers: PresenceState[];
    lockedBy: string | null;
    lockedByName: string | null;
    locks: LockState[];
  }> {
    if (!this.documentPresence.has(docId)) {
      this.documentPresence.set(docId, new Map());
    }

    const docPresence = this.documentPresence.get(docId)!;

    const newState: PresenceState = {
      userId,
      blockId,
      name,
      lastSeen: new Date(),
    };

    docPresence.set(userId, newState);

    const activeUsers = Array.from(docPresence.values());

    // Document Lock logic: acquire/refresh lock for the specific block
    if (!this.documentLocks.has(docId)) {
      this.documentLocks.set(docId, new Map());
    }
    const docLocks = this.documentLocks.get(docId)!;

    // If blockId is provided, first remove any existing block-specific locks this user might have in this document
    // (excluding the board-level lock which is represented by '')
    if (blockId && blockId !== '') {
      const locksMap = this.documentLocks.get(docId);
      if (locksMap) {
        for (const [existingBlockId, lock] of locksMap.entries()) {
          if (
            lock.userId === userId &&
            existingBlockId !== '' &&
            existingBlockId !== blockId
          ) {
            locksMap.delete(existingBlockId);
          }
        }
      }
    }

    // Acquire or refresh the lock for the current blockId ONLY if it's free or already held by this user.
    const existingLock = docLocks.get(blockId);
    if (!existingLock || existingLock.userId === userId) {
      docLocks.set(blockId, {
        blockId,
        userId,
        name,
        lastSeen: new Date(),
      });
    }

    const allLocks = Array.from(docLocks.values());
    const mainLock = docLocks.get('');

    const payload = {
      presenceChanged: {
        docId,
        activeUsers,
        lockedBy: mainLock?.userId ?? null,
        lockedByName: mainLock?.name ?? null,
        locks: allLocks,
      },
    };

    // Broadcast the updated state
    await presencePubSub.publish('presenceChanged', payload);

    return {
      activeUsers: activeUsers,
      lockedBy: mainLock?.userId ?? null,
      lockedByName: mainLock?.name ?? null,
      locks: allLocks,
    };
  }

  /**
   * Gets the lock for a document (board-level).
   */
  getLock(docId: string): string | null {
    return this.documentLocks.get(docId)?.get('')?.userId || null;
  }

  /**
   * Explicitly removes a user's presence and frees their locks immediately
   */
  async removePresence(
    docId: string,
    userId: string,
  ): Promise<{
    activeUsers: PresenceState[];
    lockedBy: string | null;
    lockedByName: string | null;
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

          // Transfer board-level lock ('') to the next active user if available
          if (blockId === '' && activeUsers.length > 0) {
            const nextUser = activeUsers[0];
            docLocks.set('', {
              blockId: '',
              userId: nextUser.userId,
              name: nextUser.name,
              lastSeen: new Date(),
            });
          }
        }
      }
    }

    const allLocks = docLocks ? Array.from(docLocks.values()) : [];
    const mainLock = docLocks?.get('');

    if (changed) {
      await presencePubSub.publish('presenceChanged', {
        presenceChanged: {
          docId,
          activeUsers,
          lockedBy: mainLock?.userId ?? null,
          lockedByName: mainLock?.name ?? null,
          locks: allLocks,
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

    return {
      activeUsers,
      lockedBy: mainLock?.userId ?? null,
      lockedByName: mainLock?.name ?? null,
      locks: allLocks,
    };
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

      const activeUsers = Array.from(docPresence.values());

      // Check lock expiration per block
      const docLocks = this.documentLocks.get(docId);
      if (docLocks) {
        for (const [blockId, lock] of docLocks.entries()) {
          if (now - lock.lastSeen.getTime() > staleThresholdMs) {
            docLocks.delete(blockId);
            changed = true;
            this.logger.debug(
              `Pruned stale lock for doc ${docId} block ${blockId}`,
            );

            // Transfer board-level lock ('') to the next active user if available
            if (blockId === '' && activeUsers.length > 0) {
              const nextUser = activeUsers[0];
              docLocks.set('', {
                blockId: '',
                userId: nextUser.userId,
                name: nextUser.name,
                lastSeen: new Date(),
              });
            }
          }
        }
      }

      const allLocks = docLocks ? Array.from(docLocks.values()) : [];
      const mainLock = docLocks?.get('');

      if (changed) {
        // Broadcast the updated state after pruning
        await presencePubSub.publish('presenceChanged', {
          presenceChanged: {
            docId,
            activeUsers,
            lockedBy: mainLock?.userId ?? null,
            lockedByName: mainLock?.name ?? null,
            locks: allLocks,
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
