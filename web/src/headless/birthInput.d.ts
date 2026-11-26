export const BIRTH_OUTPUT_PATTERN: RegExp;

type BirthInput =
  | { ok: true; birth: string; ad: -1 | 1; calendar: 'solar' | 'lunar'; timeGiven: boolean;
    assumptions: string[]; echo: string; zoneHint?: string }
  | { ok: false; code: string; assumptions: string[] };

export function parseBirthInput(value: unknown, options?: { calendar?: 'solar' | 'lunar'; timeUnknown?: boolean }): BirthInput;
