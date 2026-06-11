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
