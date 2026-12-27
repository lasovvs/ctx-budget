import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePlan, PlanError } from '../src/plan.ts';

test('parsePlan rejects an empty plan', () => {
  assert.throws(() => parsePlan('\n# nothing\n'), PlanError);
});
