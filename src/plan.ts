export interface SectionSpec {
  name: string;
  weight: number;
  min: number;
  max: number;
}

export interface Plan {
  window?: number;
  sections: SectionSpec[];
}

export interface Allocation extends SectionSpec {
  tokens: number;
}

export interface AllocationResult {
  window: number;
  allocations: Allocation[];
  unallocated: number;
}

export class PlanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PlanError';
  }
}

const SECTION_KEYS = new Set(['weight', 'min', 'max']);

function parseNumber(raw: string, where: string): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) {
    throw new PlanError(`${where} must be a non-negative integer`);
  }
  return value;
}

export function parsePlan(text: string): Plan {
  let window: number | undefined;
  let current: SectionSpec | undefined;
  const sections: SectionSpec[] = [];
  const lines = text.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    const lineNo = i + 1;
    if (line === '' || line.startsWith('#') || line.startsWith(';')) continue;

    if (line.startsWith('[') && line.endsWith(']')) {
      const name = line.slice(1, -1).trim();
      if (!name) throw new PlanError(`line ${lineNo}: empty section name`);
      if (sections.some((section) => section.name === name)) {
        throw new PlanError(`line ${lineNo}: duplicate section '${name}'`);
      }
      current = { name, weight: 1, min: 0, max: Number.MAX_SAFE_INTEGER };
      sections.push(current);
      continue;
    }

    const eq = line.indexOf('=');
    if (eq === -1) throw new PlanError(`line ${lineNo}: expected key = value`);
    const key = line.slice(0, eq).trim();
    const raw = line.slice(eq + 1).trim();
    if (raw === '') throw new PlanError(`line ${lineNo}: empty value for '${key}'`);

    if (!current) {
      if (key !== 'window') throw new PlanError(`line ${lineNo}: unknown global key '${key}'`);
      window = parseNumber(raw, `line ${lineNo}: window`);
      continue;
    }

    if (!SECTION_KEYS.has(key)) throw new PlanError(`line ${lineNo}: unknown section key '${key}'`);
    const value = parseNumber(raw, `line ${lineNo}: ${key}`);
    if (key === 'weight') {
      if (value === 0) throw new PlanError(`line ${lineNo}: weight must be positive`);
      current.weight = value;
    } else if (key === 'min') {
      current.min = value;
    } else {
      current.max = value;
    }
  }

  if (sections.length === 0) throw new PlanError('plan must contain at least one section');
  for (const section of sections) {
    if (section.max < section.min) {
      throw new PlanError(`section '${section.name}': max must be >= min`);
    }
  }
  return { window, sections };
}

function total(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0);
}

export function allocate(plan: Plan, window: number): AllocationResult {
  if (!Number.isInteger(window) || window <= 0) {
    throw new PlanError('window must be a positive integer');
  }

  const tokens = plan.sections.map((section) => section.min);
  const minimumTotal = total(tokens);
  if (minimumTotal > window) {
    throw new PlanError(`minimum budgets total ${minimumTotal}, above window ${window}`);
  }

  const maximumTotal = total(plan.sections.map((section) => section.max));
  let remaining = Math.min(window, maximumTotal) - minimumTotal;

  while (remaining > 0) {
    const active = plan.sections
      .map((section, index) => ({ section, index }))
      .filter(({ section, index }) => tokens[index] < Math.min(section.max, window));
    if (active.length === 0) break;

    const weightTotal = total(active.map(({ section }) => section.weight));
    const shares = active.map(({ section, index }) => {
      const room = Math.min(section.max, window) - tokens[index];
      const ideal = (remaining * section.weight) / weightTotal;
      const base = Math.min(Math.floor(ideal), room);
      return { index, section, room, base, fraction: ideal - Math.floor(ideal) };
    });

    let distributed = 0;
    for (const share of shares) {
      tokens[share.index] += share.base;
      distributed += share.base;
    }
    remaining -= distributed;

    if (remaining === 0) break;
    if (distributed === 0) {
      shares.sort((left, right) =>
        right.fraction - left.fraction ||
        right.section.weight - left.section.weight ||
        left.index - right.index
      );
      for (const share of shares) {
        if (remaining === 0) break;
        if (tokens[share.index] < Math.min(share.section.max, window)) {
          tokens[share.index] += 1;
          remaining -= 1;
        }
      }
    }
  }

  const allocations = plan.sections.map((section, index) => ({
    ...section,
    tokens: tokens[index],
  }));
  const allocated = total(allocations.map((allocation) => allocation.tokens));
  return { window, allocations, unallocated: window - allocated };
}
