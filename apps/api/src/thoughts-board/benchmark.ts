import { ThoughtsBoardService } from './thoughts-board.service.js';
import { createId } from '@paralleldrive/cuid2';

async function run() {
  const bubbles = [];
  const bubbleMap = new Map();
  for (let i = 0; i < 5000; i++) {
    bubbles.push({
      id: `bubble-${i}`,
      label: `Bubble ${i}`,
      thoughtBubbleId: i > 0 ? `bubble-${Math.floor(i/10)}` : null
    });
  }
  const personalBoard = {
    id: 'personal',
    bubbles,
    fokeras: [],
    strings: []
  };

  const createManyMock = async (data) => {};

  let createCalled = 0;
  const mockPrisma = {
    thoughtsBoard: {
      findFirst: async () => personalBoard,
      findUnique: async () => ({ id: 'target', strings: [] }),
      update: async () => ({})
    },
    thoughtBubble: {
      create: async (data) => {
        createCalled++;
        return { id: `new-${data.data.label}` };
      },
      createMany: async (args) => {
        createCalled++;
        return { count: args.data.length };
      },
      deleteMany: async () => {}
    },
    fokera: {
      createMany: async () => {},
      deleteMany: async () => {}
    },
    $transaction: async (cb) => cb(mockPrisma)
  };

  const service = new ThoughtsBoardService(mockPrisma as any, {} as any);
  service.getOrCreateBoard = async () => ({ id: 'target' }) as any;

  console.log('Starting benchmark...');
  const start = performance.now();
  await service.importFromPersonalBoard('user', 'project');
  const end = performance.now();

  console.log(`Execution time: ${end - start} ms`);
  console.log(`ThoughtBubble DB operations: ${createCalled}`);
}

run().catch(console.error);
