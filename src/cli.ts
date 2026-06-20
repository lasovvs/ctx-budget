import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { allocate, parsePlan, PlanError, type AllocationResult } from './plan.ts';

interface CliOptions {
  planPath: string;
  window?: number;
  jsonl: boolean;
}

function usage(): string {
  return [
    'Usage: budget <plan.ini> --window <tokens> [--jsonl]',
    '',
    'Options:',
    '  --window <n>  Context window size in tokens',
    '  --jsonl       Emit one JSON object per section',
    '  --help        Show this message',
  ].join('\n');
}

export function parseArgs(argv: string[]): CliOptions {
  let planPath: string | undefined;
  let window: number | undefined;
  let jsonl = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      process.stdout.write(usage() + '\n');
      process.exit(0);
    }
    if (arg === '--jsonl') {
      jsonl = true;
      continue;
    }
    if (arg === '--window') {
      const raw = argv[++i];
      if (!raw) throw new PlanError('--window requires a value');
      const value = Number(raw);
      if (!Number.isInteger(value) || value <= 0) {
        throw new PlanError('--window must be a positive integer');
      }
      window = value;
      continue;
    }
    if (arg.startsWith('-')) throw new PlanError(`unknown option: ${arg}`);
    if (planPath) throw new PlanError(`unexpected argument: ${arg}`);
    planPath = arg;
  }

  if (!planPath) throw new PlanError('plan file is required');
  return { planPath, window, jsonl };
}

export function renderText(result: AllocationResult): string {
  const rows = result.allocations.map((allocation) =>
    `${allocation.name}\t${allocation.tokens}\t${allocation.weight}\t${allocation.min}\t${allocation.max}`
  );
  return [
    'section\ttokens\tweight\tmin\tmax',
    ...rows,
    `unallocated\t${result.unallocated}`,
  ].join('\n');
}

export function renderJsonl(result: AllocationResult): string {
  return result.allocations.map((allocation) => JSON.stringify({
    section: allocation.name,
    tokens: allocation.tokens,
    weight: allocation.weight,
    min: allocation.min,
    max: allocation.max,
    window: result.window,
    unallocated: result.unallocated,
  })).join('\n');
}

export function run(argv: string[]): number {
  try {
    const options = parseArgs(argv);
    const plan = parsePlan(readFileSync(options.planPath, 'utf8'));
    const window = options.window ?? plan.window;
    if (window === undefined) {
      throw new PlanError('window is required: pass --window or set it in the plan');
    }
    const result = allocate(plan, window);
    process.stdout.write((options.jsonl ? renderJsonl(result) : renderText(result)) + '\n');
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`budget: ${message}\n`);
    return 2;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = run(process.argv.slice(2));
}
