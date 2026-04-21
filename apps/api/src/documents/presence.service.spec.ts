import { Test, TestingModule } from '@nestjs/testing';
import { PresenceService, presencePubSub } from './presence.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('PresenceService', () => {
  let service: PresenceService;

  beforeEach(async () => {
    jest
      .spyOn(presencePubSub, 'publish')
      .mockImplementation(() => Promise.resolve());

    const module: TestingModule = await Test.createTestingModule({
      providers: [PresenceService],
    }).compile();

    service = module.get<PresenceService>(PresenceService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('updatePresence', () => {
    it('should add user presence and publish event', async () => {
      const result = await service.updatePresence('doc1', 'user1', '', 'John');
      expect(result.activeUsers.length).toBe(1);
      expect(result.activeUsers[0].userId).toBe('user1');
      expect(result.activeUsers[0].name).toBe('John');
      expect(presencePubSub.publish).toHaveBeenCalledWith(
        'presenceChanged',
        expect.any(Object),
      );
    });

    it('should acquire block lock', async () => {
      await service.updatePresence('doc1', 'user1', 'block1', 'John');
      const result = await service.updatePresence(
        'doc1',
        'user1',
        'block1',
        'John',
      );

      const lock = result.locks.find((l) => l.blockId === 'block1');
      expect(lock).toBeDefined();
      expect(lock?.userId).toBe('user1');
    });

    it('should overwrite user block lock if changing blocks', async () => {
      await service.updatePresence('doc1', 'user1', 'block1', 'John');
      const result = await service.updatePresence(
        'doc1',
        'user1',
        'block2',
        'John',
      );

      const lock1 = result.locks.find((l) => l.blockId === 'block1');
      const lock2 = result.locks.find((l) => l.blockId === 'block2');
      expect(lock1).toBeUndefined();
      expect(lock2).toBeDefined();
      expect(lock2?.userId).toBe('user1');
    });
  });

  describe('removePresence', () => {
    it('should remove user and free their locks', async () => {
      await service.updatePresence('doc1', 'user1', '', 'John');
      const result = await service.removePresence('doc1', 'user1');

      expect(result.activeUsers.length).toBe(0);
      expect(result.locks.length).toBe(0);
      expect(presencePubSub.publish).toHaveBeenCalled();
    });

    it('should transfer main lock if other users are active', async () => {
      await service.updatePresence('doc1', 'user1', '', 'John');
      await service.updatePresence('doc1', 'user2', 'block1', 'Jane');

      const result = await service.removePresence('doc1', 'user1');
      expect(result.activeUsers.length).toBe(1);
      expect(result.activeUsers[0].userId).toBe('user2');

      // User 2 inherits the main lock
      const mainLock = result.locks.find((l) => l.blockId === '');
      expect(mainLock?.userId).toBe('user2');
    });
  });

  describe('getLock', () => {
    it('should return the user id holding the main lock', async () => {
      await service.updatePresence('doc1', 'user1', '', 'John');
      const lockOwner = service.getLock('doc1');
      expect(lockOwner).toBe('user1');
    });

    it('should return null if no main lock exists', () => {
      expect(service.getLock('doc1')).toBeNull();
    });
  });

  describe('getPresence', () => {
    it('should return active users for a document', async () => {
      await service.updatePresence('doc1', 'user1', '', 'John');
      const presence = service.getPresence('doc1');
      expect(presence.length).toBe(1);
      expect(presence[0].userId).toBe('user1');
    });
  });

  describe('pruneStalePresence', () => {
    it('should remove stale users and transfer locks', async () => {
      // By manually setting dates inside the service data maps
      await service.updatePresence('doc1', 'user1', '', 'John');
      await service.updatePresence('doc1', 'user2', 'block1', 'Jane');

      // Reach into the class internals using any to force timestamps backwards by 45 seconds
      const presenceMap = (service as any).documentPresence.get('doc1');
      const lockMap = (service as any).documentLocks.get('doc1');
      const pastDate = new Date(Date.now() - 45000);

      presenceMap.get('user1').lastSeen = pastDate;
      presenceMap.get('user2').lastSeen = pastDate;

      lockMap.get('').lastSeen = pastDate;
      lockMap.get('block1').lastSeen = pastDate;

      await service.pruneStalePresence();

      const presence = service.getPresence('doc1');
      expect(presence.length).toBe(0);
      expect(service.getLock('doc1')).toBeNull();
    });
  });
});
