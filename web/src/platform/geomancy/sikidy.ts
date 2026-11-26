import { object } from "../../utils/resultValue";

type SikidyColumn = { name: string; rows: number[]; figure: string; role: string; meaning: string };
type SikidyComparison = { equal: boolean; xor: number[]; figure_a: number; figure_b: number; points_a: number; points_b: number };
export type SikidyResult = { columns: Record<string, SikidyColumn>; compare: Record<string, SikidyComparison>;
  valid: boolean; valid_check2b: boolean; red_sikidy: boolean; princes: number[]; slaves: number[] };

const COLUMN_NAMES = ["Tale", "Maly", "Fahatelo", "Bilady", "Fianahana", "Abidy", "Betsimisay", "Fahavalo",
  "Fahasivy", "Omasina", "Haja", "Haky", "Sorotany", "Saily", "Safary", "Akiba"];
const FIGURE_NAMES = ["Populus", "Tristitia", "Albus", "Fortuna Maior", "Rubeus", "Acquisitio", "Coniunctio", "Caput Draconis",
  "Laetitia", "Carcer", "Amissio", "Puella", "Fortuna Minor", "Puer", "Cauda Draconis", "Via"];
const bitsOf = (figure: number) => [3, 2, 1, 0].map((bit) => (figure >> bit) & 1);
const points = (figure: number) => bitsOf(figure).reduce((sum, bit) => sum + (bit ? 1 : 2), 0);
const sameNumbers = (actual: unknown, expected: number[]) => Array.isArray(actual)
  && actual.length === expected.length && actual.every((value, i) => value === expected[i]);

/** Validate the response consumed by the display and AI before saving either. */
export function readSikidy(reading: unknown): SikidyResult | null {
  const value = object(object(reading).sikidy), columns = object(value.columns), comparisons = object(value.compare);
  if (Object.keys(columns).length !== 16 || Object.keys(comparisons).length !== 15) return null;
  const figures: number[] = [];
  for (let i = 0; i < 16; i++) {
    const column = object(columns[String(i + 1)]), rows = column.rows;
    if (!Array.isArray(rows) || rows.length !== 4 || !rows.every((bit: unknown) => bit === 0 || bit === 1)
        || column.name !== COLUMN_NAMES[i] || typeof column.role !== "string" || !column.role.trim()
        || typeof column.meaning !== "string" || !column.meaning.trim()) return null;
    const figure = rows.reduce((number: number, bit: number) => (number << 1) | bit, 0);
    if (column.figure !== FIGURE_NAMES[figure]) return null;
    figures.push(figure);
  }
  // Columns 5–8 transpose the four mothers; columns 9–16 form the XOR cascade.
  for (let row = 0; row < 4; row++) {
    const transposed = figures.slice(0, 4).reduce((number, mother) => (number << 1) | ((mother >> (3 - row)) & 1), 0);
    if (figures[4 + row] !== transposed) return null;
  }
  const pairs = [[6, 7], [4, 5], [2, 3], [0, 1], [8, 9], [10, 11], [12, 13], [14, 0]];
  if (pairs.some(([a, b], i) => figures[8 + i] !== (figures[a] ^ figures[b]))) return null;
  const princes = figures.flatMap((figure, i) => points(figure) % 2 === 0 ? [i + 1] : []);
  const slaves = figures.flatMap((figure, i) => points(figure) % 2 !== 0 ? [i + 1] : []);
  if (!sameNumbers(value.princes, princes) || !sameNumbers(value.slaves, slaves)) return null;
  for (let i = 1; i < 16; i++) {
    const comparison = object(comparisons[String(i + 1)]);
    if (comparison.equal !== (figures[0] === figures[i]) || comparison.figure_a !== figures[0]
        || comparison.figure_b !== figures[i] || comparison.points_a !== points(figures[0])
        || comparison.points_b !== points(figures[i]) || !sameNumbers(comparison.xor, bitsOf(figures[0] ^ figures[i]))) return null;
  }
  const duplicate = new Set(figures).size < figures.length;
  const check2 = (figures[12] ^ figures[15]) === (figures[13] ^ figures[0])
    && (figures[13] ^ figures[0]) === (figures[10] ^ figures[1]);
  const check3 = bitsOf(figures[14]).reduce((sum, bit) => sum + bit, 0) % 2 === 0;
  const check2b = (figures[1] ^ figures[15]) === (figures[10] ^ figures[12])
    && (figures[10] ^ figures[12]) === (figures[11] ^ figures[14]);
  if (value.valid !== (duplicate && check2 && check3) || value.valid_check2b !== check2b
      || value.red_sikidy !== figures.slice(0, 4).every((figure) => figure === 0)) return null;
  return value as SikidyResult;
}

/** Do not record a previous or incomplete response as the requested tradition. */
export function sikidyResultMatches(reading: unknown, options: unknown): boolean {
  const r = object(reading), request = object(options), requested = request.tradition, mode = object(r.settings).chart_mode;
  if (requested !== "sikidy" && r.profileId !== "sikidy" && mode !== "sikidy" && r.sikidy == null) return true;
  const requestedSeed = typeof request.seed === "string" && /^\d+$/.test(request.seed) ? Number(request.seed) : request.seed;
  return (requested == null || requested === "sikidy") && r.profileId === "sikidy"
    && (requestedSeed == null || requestedSeed === r.seed) && mode === "sikidy" && readSikidy(r) !== null;
}
