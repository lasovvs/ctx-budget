# ctx-budget

Plan a context window by allocating token budgets to named sections. The CLI reads an INI-style plan, applies per-section minimums and maximums, and reports the resulting split as a table or JSONL stream.

## Quick start

```sh
node --experimental-strip-types src/cli.ts plan.ini --window 8192
```

```text
section      tokens  weight  min   max
system       900     1       400   1200
schema       3200    3       800   5000
wal-notes    1800    2       400   2400
docs         900     1       200   1600
unallocated  1392
```

## Flags

| Flag | Default | Description |
| --- | --- | --- |
| `--window <n>` | plan value | Total context window in tokens. Overrides `window` in the plan. |
| `--jsonl` | off | Emit one JSON object per section instead of a table. |
| `--help` | | Print usage and exit. |

If `--window` is omitted, the planner uses the `window` value from `plan.ini`.

## plan.ini

```ini
window = 8192

[system]
weight = 1
min = 400
max = 1200

[schema]
weight = 3
min = 800
max = 5000

[wal-notes]
weight = 2
min = 400
max = 2400
```

Section names are free-form. `weight` controls proportional distribution of the space above minimums. `min` and `max` bound each section. The allocator fills minimums first, distributes remaining tokens by weight, and stops at each maximum.

## JSONL output

```sh
node --experimental-strip-types src/cli.ts plan.ini --window 8192 --jsonl
```

Each line is an independent object with `section`, `tokens`, `weight`, `min`, `max`, `window`, and `unallocated`.

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Allocation succeeded. |
| `2` | Invalid arguments, unreadable plan, or impossible budget. |

## Tests

```sh
npm test
```
