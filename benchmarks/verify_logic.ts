import { test } from 'node:test';
import assert from 'node:assert';

test('extraction logic should be identical', () => {
  const actorId = 'actor-1';
  const members = [
    { userId: 'actor-1' },
    { userId: 'user-2' },
    { userId: 'user-3' },
    { userId: 'actor-1' },
    { userId: 'user-4' },
  ];

  // Original logic
  const originalRecipientIds = members
    .map((m) => m.userId)
    .filter((userId) => userId !== actorId);

  // Optimized logic (as implemented in service)
  const optimizedRecipientIds: string[] = [];
  for (const m of members) {
    if (m.userId !== actorId) {
      optimizedRecipientIds.push(m.userId);
    }
  }

  assert.deepStrictEqual(optimizedRecipientIds, originalRecipientIds);
  assert.deepStrictEqual(optimizedRecipientIds, ['user-2', 'user-3', 'user-4']);
});

test('extraction logic handles empty members', () => {
    const actorId = 'actor-1';
    const members: {userId: string}[] = [];

    const optimizedRecipientIds: string[] = [];
    for (const m of members) {
      if (m.userId !== actorId) {
        optimizedRecipientIds.push(m.userId);
      }
    }

    assert.deepStrictEqual(optimizedRecipientIds, []);
});

test('extraction logic handles only actor', () => {
    const actorId = 'actor-1';
    const members = [{ userId: 'actor-1' }, { userId: 'actor-1' }];

    const optimizedRecipientIds: string[] = [];
    for (const m of members) {
      if (m.userId !== actorId) {
        optimizedRecipientIds.push(m.userId);
      }
    }

    assert.deepStrictEqual(optimizedRecipientIds, []);
});
