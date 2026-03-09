import { Injectable, Logger } from '@nestjs/common';
import { PresenceState } from './entities/presence.entity.js';
import { PubSub } from 'graphql-subscriptions';

export const presencePubSub = new PubSub();

@Injectable()
export class PresenceService {
  private readonly logger = new Logger(PresenceService.name);

  // docId -> Map<userId, PresenceState>
  private documentPresence = new Map<string, Map<string, PresenceState>>();

  /**
   * Updates a user's presence in a document.
   */
  async updatePresence(
    docId: string,
    userId: string,
    blockId: string,
    color: string,
    name: string,
  ): Promise<PresenceState[]> {
    if (!this.documentPresence.has(docId)) {
      this.documentPresence.set(docId, new Map());
    }

    const docPresence = this.documentPresence.get(docId)!;

    const newState: PresenceState = {
      userId,
      blockId,
      color,
      name,
      lastSeen: new Date(),
    };

    docPresence.set(userId, newState);

    const activeUsers = Array.from(docPresence.values());

    // Broadcast the updated state
    await presencePubSub.publish('presenceChanged', {
      presenceChanged: {
        docId,
        activeUsers,
      },
    });

    return activeUsers;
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

      if (changed) {
        // Broadcast the updated state after pruning
        await presencePubSub.publish('presenceChanged', {
          presenceChanged: {
            docId,
            activeUsers: Array.from(docPresence.values()),
          },
        });
      }

      // Cleanup empty maps to prevent memory leaks over time
      if (docPresence.size === 0) {
        this.documentPresence.delete(docId);
      }
    }
  }
}
