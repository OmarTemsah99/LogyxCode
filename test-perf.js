// simple mock test script to demonstrate performance difference
const arr = Array.from({length: 1000}, (_, i) => ({ id: i, completedAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000) }));

async function mockDelete(id) {
  // Simulate 1ms DB delay
  return new Promise(resolve => setTimeout(resolve, 1));
}

async function runNplus1() {
  const start = performance.now();
  let deleted = 0;
  for (const t of arr) {
    await mockDelete(t.id);
    deleted++;
  }
  const end = performance.now();
  console.log(`N+1 took: ${(end - start).toFixed(2)}ms for ${deleted} deletions`);
}

async function mockDeleteMany(ids) {
   // simulate 2ms delay for batch delete
   return new Promise(resolve => setTimeout(resolve, 2));
}

async function runBatch() {
  const start = performance.now();
  const ids = arr.map(t => t.id);
  await mockDeleteMany(ids);
  const end = performance.now();
  console.log(`Batch took: ${(end - start).toFixed(2)}ms for ${ids.length} deletions`);
}

async function main() {
  await runNplus1();
  await runBatch();
}
main();
