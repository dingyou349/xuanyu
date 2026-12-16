/** Validate the native Shaozi result before a page or AI snapshot consumes it. */
type Data = Record<string, unknown>;

export interface ShaoziNatalInputEcho {
  pillars?: unknown[];
  gender?: unknown;
  lunarMonth?: unknown;
  lunarDay?: unknown;
  isLeapMonth?: unknown;
  fatherAge?: unknown;
  motherAge?: unknown;
  yuan?: unknown;
  [key: string]: unknown;
}

export interface ShaoziNatalReading {
  school: string;
  input?: ShaoziNatalInputEcho;
  xianTian: Record<string, unknown>;
  tianMing: { num: number; q: number; r: number; special?: boolean };
  diMing: { num: number; q: number; r: number; special?: boolean };
  renMing: Record<string, unknown>;
  dress?: {
    gua?: { name?: string };
    yaos?: Array<Record<string, unknown>>;
    palace?: string;
    palaceType?: { type?: string; shi?: number; ying?: number; palace?: string };
  };
  benming?: Record<string, Record<string, unknown> | null> | null;
  notes?: string[];
  [key: string]: unknown;
}

const object = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? value as Data : {};
const isObject = (value: unknown) => !!value && typeof value === 'object' && !Array.isArray(value);
const integer = (value: unknown) => typeof value === 'number' && Number.isInteger(value);
const string = (value: unknown) => typeof value === 'string' && value.length > 0;
const lines6 = (value: unknown) => Array.isArray(value) && value.length === 6 && value.every(v => v === 0 || v === 1);
const mingCount = (value: unknown) => { const m = object(value); return integer(m.num) && integer(m.q) && integer(m.r); };

export function checkedShaoziNatal(raw: unknown): { reading: ShaoziNatalReading; verses: Record<string, { num: number | null; text: string | null }> } {
  const envelope = object(raw), result = object(envelope.Result), reading = object(result.reading), verses = object(result.verses);
  const xt = object(reading.xianTian);
  const benming = reading.benming == null ? null : reading.benming;
  const categoryOk = (category: string) => {
    const verse = object(verses[category]);
    const entry = benming === null ? undefined : object(benming)[category];
    if (entry == null) return verse.num === null && (verse.text === null || string(verse.text));
    if (!isObject(entry)) return false;
    const number = object(entry).num;
    return (number === null || integer(number)) && verse.num === number && (verse.text === null || string(verse.text));
  };
  const dress = object(reading.dress);
  const bad = envelope.ResultCode !== 0 || result.completeShusuanReportAvailable !== false || reading.school !== 'shaozi'
    || !string(object(xt.gua).name) || !lines6(xt.lines) || !mingCount(reading.tianMing) || !mingCount(reading.diMing)
    || !isObject(reading.renMing) || !['性情', '祖业', '财运', '职业'].every(categoryOk)
    || (reading.notes !== undefined && (!Array.isArray(reading.notes) || !reading.notes.every((v: unknown) => typeof v === 'string')))
    || (benming !== null && (!isObject(benming) || !Array.isArray(dress.yaos) || dress.yaos.length !== 6 || !string(object(dress.gua).name)));
  if (bad) throw Error('邵子神数原生本命返回结构不完整，拒绝用伪结果冒充');
  return {
    reading: result.reading as ShaoziNatalReading,
    verses: result.verses as Record<string, { num: number | null; text: string | null }>,
  };
}
