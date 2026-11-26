export interface AiBenefitRule { readonly dailyUnits: number; readonly modelUnits: Readonly<Record<string, number>> }
export interface AiBenefitPool { readonly id: string; readonly startsAt: string; readonly expiresAt: string; readonly remainingUnits: number; readonly rule: AiBenefitRule }
export type AiPoolChoice = { readonly kind: 'free'; readonly units: 1 } | { readonly kind: 'benefit'; readonly poolId: string; readonly units: number } | null;

const UTC_INSTANT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?(?:Z|\+00:00)$/;

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function dictionary(value: unknown): value is Record<string, unknown> {
  if (!record(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === null || prototype === Object.prototype;
}

function nonempty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function units(value: unknown, minimum: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum;
}

function utcMicroseconds(value: unknown): bigint | null {
  if (typeof value !== 'string') return null;
  const match = UTC_INSTANT.exec(value);
  if (!match || match[0] !== value) return null;

  // Date validates the whole-second calendar fields; fractional digits never
  // pass through its millisecond representation or floating-point arithmetic.
  const date = new Date(`${value.slice(0, 19)}Z`);
  const milliseconds = date.getTime();
  if (!Number.isFinite(milliseconds) ||
      date.getUTCFullYear() !== Number(match[1]) || date.getUTCMonth() + 1 !== Number(match[2]) ||
      date.getUTCDate() !== Number(match[3]) || date.getUTCHours() !== Number(match[4]) ||
      date.getUTCMinutes() !== Number(match[5]) || date.getUTCSeconds() !== Number(match[6])) return null;

  return BigInt(milliseconds) * 1000n + BigInt((match[7] ?? '').padEnd(6, '0'));
}

function compareIds(left: string, right: string): number {
  let leftIndex = 0, rightIndex = 0;
  while (leftIndex < left.length && rightIndex < right.length) {
    const leftPoint = left.codePointAt(leftIndex)!;
    const rightPoint = right.codePointAt(rightIndex)!;
    if (leftPoint !== rightPoint) return leftPoint - rightPoint;
    leftIndex += leftPoint > 0xffff ? 2 : 1;
    rightIndex += rightPoint > 0xffff ? 2 : 1;
  }
  return leftIndex < left.length ? 1 : rightIndex < right.length ? -1 : 0;
}

interface Candidate {
  readonly id: string;
  readonly startsAt: bigint;
  readonly expiresAt: bigint;
  readonly units: number;
}

function precedes(candidate: Candidate, current: Candidate): boolean {
  return candidate.expiresAt < current.expiresAt ||
    (candidate.expiresAt === current.expiresAt && (candidate.startsAt < current.startsAt ||
      (candidate.startsAt === current.startsAt && compareIds(candidate.id, current.id) < 0)));
}

/** Pure selection only: malformed input denies access, and no quota is debited. */
export function selectAiPool(input: { readonly now: string; readonly model: string; readonly freeAllowed: boolean; readonly freeRemaining: number; readonly pools: readonly AiBenefitPool[] }): AiPoolChoice {
  if (!record(input) || !nonempty(input.model) || typeof input.freeAllowed !== 'boolean' ||
      !units(input.freeRemaining, 0) || !Array.isArray(input.pools)) return null;
  const now = utcMicroseconds(input.now);
  if (now === null) return null;

  const ids = new Set<string>();
  let best: Candidate | null = null;
  for (const pool of input.pools) {
    if (!record(pool) || !nonempty(pool.id) || ids.has(pool.id) || !units(pool.remainingUnits, 0) ||
        !record(pool.rule) || !units(pool.rule.dailyUnits, 1) || !dictionary(pool.rule.modelUnits)) return null;
    ids.add(pool.id);

    const startsAt = utcMicroseconds(pool.startsAt), expiresAt = utcMicroseconds(pool.expiresAt);
    if (startsAt === null || expiresAt === null || startsAt >= expiresAt) return null;
    for (const model of Object.getOwnPropertyNames(pool.rule.modelUnits)) {
      const cost = pool.rule.modelUnits[model];
      if (!nonempty(model) || !units(cost, 1) || cost > pool.rule.dailyUnits) return null;
    }

    if (startsAt > now || now >= expiresAt || !Object.hasOwn(pool.rule.modelUnits, input.model)) continue;
    const cost = pool.rule.modelUnits[input.model];
    if (!units(cost, 1) || cost > pool.rule.dailyUnits) return null;
    if (pool.remainingUnits < cost) continue;
    const candidate: Candidate = { id: pool.id, startsAt, expiresAt, units: cost };
    if (best === null || precedes(candidate, best)) best = candidate;
  }

  // Every pool must be validated before either the free or benefit path wins.
  if (input.freeAllowed && input.freeRemaining > 0) return { kind: 'free', units: 1 };
  return best === null ? null : { kind: 'benefit', poolId: best.id, units: best.units };
}
