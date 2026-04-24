import { performance } from 'perf_hooks';

function benchmark() {
  const numMembers = 10000;
  const actorId = 'actor-42';
  const members = Array.from({ length: numMembers }, (_, i) => ({
    userId: i === 42 ? 'actor-42' : `user-${i}`,
  }));

  const iterations = 10000;

  // Baseline: map + filter
  const startMapFilter = performance.now();
  for (let i = 0; i < iterations; i++) {
    const recipientIds = members
      .map((m) => m.userId)
      .filter((userId) => userId !== actorId);
  }
  const endMapFilter = performance.now();
  const mapFilterTime = endMapFilter - startMapFilter;

  // Optimized: single loop with push
  const startSingleLoop = performance.now();
  for (let i = 0; i < iterations; i++) {
    const recipientIds: string[] = [];
    for (let j = 0; j < members.length; j++) {
      const userId = members[j].userId;
      if (userId !== actorId) {
        recipientIds.push(userId);
      }
    }
  }
  const endSingleLoop = performance.now();
  const singleLoopTime = endSingleLoop - startSingleLoop;

    // Optimized 2: reduce
    const startReduce = performance.now();
    for (let i = 0; i < iterations; i++) {
      const recipientIds = members.reduce((acc, m) => {
        if (m.userId !== actorId) {
          acc.push(m.userId);
        }
        return acc;
      }, [] as string[]);
    }
    const endReduce = performance.now();
    const reduceTime = endReduce - startReduce;

  console.log(`Map + Filter: ${mapFilterTime.toFixed(4)}ms`);
  console.log(`Single Loop (push): ${singleLoopTime.toFixed(4)}ms`);
  console.log(`Reduce: ${reduceTime.toFixed(4)}ms`);
  console.log(`Improvement (Loop vs Map+Filter): ${((mapFilterTime - singleLoopTime) / mapFilterTime * 100).toFixed(2)}%`);
}

benchmark();
