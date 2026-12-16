export interface CanpingVerses {
  numShun?: number | string;
  numNi?: number | string;
  textShun?: string;
  textNi?: string;
}

export interface CanpingDayunRow {
  index?: number | string;
  branch?: string;
  ganzi?: string;
  ageStart?: number | string;
  ageEnd?: number | string;
  startYear?: number | string;
  endYear?: number | string;
  numShun?: number | string;
  numNi?: number | string;
  verses?: CanpingVerses;
  [key: string]: unknown;
}

export interface CanpingAnnualRow {
  age?: number;
  year?: number | string;
  ganzhi?: string;
  dayunBranch?: string;
  verses?: CanpingVerses;
  [key: string]: unknown;
}

export interface CanpingResult {
  element?: string;
  partName?: string;
  method?: string;
  dayunRule?: string;
  dayunForward?: boolean;
  baziSourced?: boolean;
  qiyunAge?: number | string;
  qiyunDetail?: { usable?: boolean; years?: number | string; months?: number | string };
  kindMain?: string;
  dayPalaceBranch?: string;
  mingGong?: string;
  fourPillars?: { yearGz?: string; monthBranch?: string; dayBranch?: string; hourBranch?: string };
  benming?: { shun?: number | string; ni?: number | string; ziRound?: number | string; verses?: CanpingVerses };
  dayun?: CanpingDayunRow[];
  [key: string]: unknown;
}

export type CanpingAnnualState = {
  key: string;
  loading: boolean;
  error: string;
  rows: CanpingAnnualRow[];
};

export interface CanpingAnnualRpcResponse {
  ResultCode?: number;
  Result?: unknown;
}

export const showCanpingValue = (value: unknown): string =>
  value === null || value === undefined || value === "" ? "—" : String(value);

export const canpingMethodLabel = (method: unknown): string =>
  method === "gu" ? "古法（八字日支）" : "明法（月支反向）";

export const canpingDayunSignature = (rows: CanpingDayunRow[]): string =>
  JSON.stringify(rows.map((row) => [row.branch, row.ganzi, row.ageStart, row.ageEnd, row.numShun, row.numNi]));

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function validateCanpingAnnual(value: unknown, result: CanpingResult): CanpingAnnualRow[] {
  if (!isRecord(value) || !Array.isArray(value.rows) || value.rows.length !== 120 || !Array.isArray(value.dayun)) {
    throw new Error("流年结果不完整，请重试。");
  }
  const rows = value.rows as unknown[];
  const invalidRow = rows.some((item, i) => {
    if (!isRecord(item) || item.age !== i + 1 || !isRecord(item.verses)) return true;
    const verses = item.verses;
    return (
      !Number.isInteger(verses.numShun)
      || !Number.isInteger(verses.numNi)
      || typeof verses.textShun !== "string"
      || typeof verses.textNi !== "string"
    );
  });
  if (invalidRow) {
    throw new Error("流年结果不完整，请重试。");
  }
  if (
    value.element !== result.element
    || value.partName !== result.partName
    || value.qiyunAge !== result.qiyunAge
    || value.dayunRule !== result.dayunRule
    || canpingDayunSignature(value.dayun as CanpingDayunRow[]) !== canpingDayunSignature(result.dayun || [])
  ) {
    throw new Error("流年结果与当前盘不一致，请重新起盘。");
  }
  return rows as CanpingAnnualRow[];
}
