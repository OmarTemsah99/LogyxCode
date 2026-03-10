import { Injectable, Logger } from '@nestjs/common';
import { PresenceState } from './entities/presence.entity.js';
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
   * Internal state mapping document IDs to the user who currently holds the edit lock.
   * Format: docId -> { userId, lastSeen }
   */
  private documentLocks = new Map<string, { userId: string; lastSeen: Date }>();

  /**
   * Updates a user's presence in a document.
   */
  async updatePresence(
    docId: string,
    userId: string,
    blockId: string,
    name: string,
  ): Promise<{ activeUsers: PresenceState[]; lockedBy: string | null }> {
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

    // Lock logic: acquire if unlocked, or refresh if we already hold it
    let currentLock = this.documentLocks.get(docId);
    if (!currentLock || currentLock.userId === userId) {
      this.documentLocks.set(docId, { userId, lastSeen: new Date() });
      currentLock = this.documentLocks.get(docId);
    }

    // Broadcast the updated state
    await presencePubSub.publish('presenceChanged', {
      presenceChanged: {
        docId,
        activeUsers,
        lockedBy: currentLock?.userId || null,
      },
    });

    return { activeUsers, lockedBy: currentLock?.userId || null };
  }

  /**
   * Gets the lock for a document.
   */
  getLock(docId: string): string | null {
    const lock = this.documentLocks.get(docId);
    return lock ? lock.userId : null;
  }

  /**
   * Explicitly removes a user's presence and frees their lock immediately
   */
  async removePresence(
    docId: string,
    userId: string,
  ): Promise<{ activeUsers: PresenceState[]; lockedBy: string | null }> {
    let activeUsers: PresenceState[] = [];
    let currentLockedBy: string | null = null;
    let changed = false;

    if (this.documentPresence.has(docId)) {
      const docPresence = this.documentPresence.get(docId)!;
      if (docPresence.has(userId)) {
        docPresence.delete(userId);
        changed = true;
      }
      activeUsers = Array.from(docPresence.values());
    }

    const currentLock = this.documentLocks.get(docId);
    if (currentLock?.userId === userId) {
      this.documentLocks.delete(docId);
      changed = true;
    } else if (currentLock) {
      currentLockedBy = currentLock.userId;
    }

    if (changed) {
      await presencePubSub.publish('presenceChanged', {
        presenceChanged: {
          docId,
          activeUsers,
          lockedBy: currentLockedBy,
        },
      });
    }

    // Cleanup empty maps
    if (this.documentPresence.get(docId)?.size === 0) {
      this.documentPresence.delete(docId);
    }

    return { activeUsers, lockedBy: currentLockedBy };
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
      const lock = this.documentLocks.get(docId);
      if (lock && now - lock.lastSeen.getTime() > staleThresholdMs) {
        this.documentLocks.delete(docId);
        changed = true;
        this.logger.debug(`Pruned stale lock for doc ${docId}`);
      }

      if (changed) {
        // Broadcast the updated state after pruning
        await presencePubSub.publish('presenceChanged', {
          presenceChanged: {
            docId,
            activeUsers: Array.from(docPresence.values()),
            lockedBy: this.documentLocks.get(docId)?.userId || null,
          },
        });
      }

      // Cleanup empty maps to prevent memory leaks over time
      if (docPresence.size === 0) {
        this.documentPresence.delete(docId);
        // Also cleanup lock just in case
        this.documentLocks.delete(docId);
      }
    }
  }
}
