import assert from 'node:assert/strict';
import test from 'node:test';
import { allocate, parsePlan, PlanError } from '../src/plan.ts';

const SAMPLE = `# context plan
window = 1000

[system]
weight = 1
min = 100
max = 300

[schema]
weight = 3
min = 100
max = 600

[wal]
weight = 1
min = 50
max = 200
`;

test('parsePlan reads global window and section limits', () => {
  const plan = parsePlan(SAMPLE);
  assert.equal(plan.window, 1000);
  assert.equal(plan.sections.length, 3);
  assert.deepEqual(plan.sections[1], { name: 'schema', weight: 3, min: 100, max: 600 });
});

test('allocate respects minimums and maximums', () => {
  const plan = parsePlan(SAMPLE);
  const result = allocate(plan, 1000);
  assert.equal(result.allocations.reduce((sum, allocation) => sum + allocation.tokens, 0), 1000);
  assert.equal(result.unallocated, 0);
  for (const allocation of result.allocations) {
    assert.ok(allocation.tokens >= allocation.min);
    assert.ok(allocation.tokens <= allocation.max);
  }
});

test('allocate leaves slack when total capacity is below window', () => {
  const plan = parsePlan(`[only]
min = 10
max = 20
`);
  const result = allocate(plan, 100);
  assert.equal(result.allocations[0].tokens, 20);
  assert.equal(result.unallocated, 80);
});

test('parsePlan rejects duplicate sections', () => {
  assert.throws(() => parsePlan(`[a]
min = 1
[a]
min = 2
`), PlanError);
});

test('allocate rejects a window below minimums', () => {
  const plan = parsePlan(`[a]
min = 10
[b]
min = 10
`);
  assert.throws(() => allocate(plan, 15), PlanError);
});
