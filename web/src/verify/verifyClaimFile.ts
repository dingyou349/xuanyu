import { compileClaim, VerifyError, type CompiledClaim } from "./verifyKernel";

const WALL_CLOCK_RE =
  /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i;

function validTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export type WallClockParsed =
  | { error: "format" | "nonexistent" }
  | { error?: undefined; y: number; mo: number; d: number; h: number; mi: number; sec: number; zone: string | null };

export function parseWallClock(now: string): WallClockParsed {
  const m = WALL_CLOCK_RE.exec(`${now}`);
  if (!m) return { error: "format" };
  const [y, mo, d, h, mi, sec] = [m[1], m[2], m[3], m[4], m[5], m[6] || "0"].map(Number);
  const back = new Date(Date.UTC(y, mo - 1, d, h, mi, sec));
  if (back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d || h > 23 || mi > 59 || sec > 59) {
    return { error: "nonexistent" };
  }
  return { y, mo, d, h, mi, sec, zone: m[7] ? m[7].toUpperCase() : null };
}

const TOP_KEYS = [
  "title",
  "description",
  "cases",
  "clock",
  "techniques",
  "options",
  "sections",
  "define",
  "statements",
  "correction",
] as const;

const CASE_KEYS = ["file", "celebrities", "offset", "limit", "format", "map", "kind"] as const;

class ClaimFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ClaimFileError";
  }
}

function no(msg: string): never {
  throw new ClaimFileError(msg);
}

export interface CheckedClaimFile {
  compiled: CompiledClaim;
  techniques: string[];
  options: Record<string, Record<string, unknown>>;
  sections: Record<string, string[]> | undefined;
}

export function checkClaimFile(raw: unknown, opts?: { app?: boolean }): CheckedClaimFile {
  const app = Boolean(opts?.app);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) no("命题文件要是一个 JSON 对象");
  const obj = raw as Record<string, unknown>;
  for (const k of Object.keys(obj)) {
    if (!(TOP_KEYS as readonly string[]).includes(k)) {
      no(`命题文件里不认识的键「${k}」(只认 ${TOP_KEYS.join(" / ")})`);
    }
  }
  const c = obj.cases as Record<string, unknown> | undefined;
  if (!c || typeof c !== "object" || Array.isArray(c)) {
    no('cases 要写成 { "file": 路径 } 或 { "celebrities": {…} }');
  }
  const caseKeys: string[] = app ? [...CASE_KEYS, "mine"] : [...CASE_KEYS];
  for (const k of Object.keys(c)) {
    if (!caseKeys.includes(k)) no(`cases 里不认识的键「${k}」`);
  }
  const sources = (app ? ["file", "celebrities", "mine"] : ["file", "celebrities"]).filter((k) => c[k] !== undefined);
  if (sources.length !== 1) {
    no(app && (c.mine !== undefined || !sources.length) ? "cases 要 file / celebrities / mine 三选一" : "cases 要 file 与 celebrities 二选一");
  }
  if (c.file !== undefined) {
    if (typeof c.file !== "string" || !c.file) no("cases.file 要文件路径");
    if (c.format !== undefined && !["csv", "tsv", "jsonl", "json"].includes(String(c.format))) {
      no("cases.format 只认 csv / tsv / jsonl / json");
    }
    if (c.map !== undefined && (!c.map || typeof c.map !== "object" || Array.isArray(c.map)
      || Object.values(c.map).some((column) => typeof column !== "string" || !column.trim()))) {
      no("cases.map 要写成 { 字段: 列名 }");
    }
  } else if (c.celebrities !== undefined) {
    const cel = c.celebrities === true ? {} : (c.celebrities as Record<string, unknown>);
    if (!cel || typeof cel !== "object" || Array.isArray(cel)) {
      no('cases.celebrities 要写成 true 或 { "rodden": […], "withTime": true }');
    }
    for (const k of Object.keys(cel)) {
      if (!["rodden", "withTime"].includes(k)) no(`cases.celebrities 里不认识的键「${k}」`);
    }
    if (cel.rodden !== undefined && (!Array.isArray(cel.rodden) || !cel.rodden.length || cel.rodden.some((x) => typeof x !== "string"))) {
      no('cases.celebrities.rodden 要评级数组(如 ["AA","A"])');
    }
    if (cel.withTime !== undefined && typeof cel.withTime !== "boolean") {
      no("cases.celebrities.withTime 要 true / false");
    }
  } else {
    const m = c.mine as Record<string, unknown>;
    if (!m || typeof m !== "object" || Array.isArray(m) || (m.tags !== undefined && (!Array.isArray(m.tags) || m.tags.some((x) => typeof x !== "string")))) {
      no('cases.mine 要写成 { "tags": [标签…] }');
    }
  }
  if (c.kind !== undefined && c.kind !== "natal") {
    if (c.kind !== "timepoint") no("cases.kind 只认 natal / timepoint");
    if (c.celebrities !== undefined || c.mine !== undefined) no("cases.kind = timepoint 不能配内置名人库(那是出生资料)");
  }
  for (const k of ["offset", "limit"] as const) {
    if (c[k] !== undefined && (typeof c[k] !== "number" || !Number.isInteger(c[k]) || (c[k] as number) < (k === "limit" ? 1 : 0))) {
      no(`cases.${k} 要${k === "limit" ? "正" : "非负"}整数`);
    }
  }

  const ck = obj.clock as Record<string, unknown> | undefined;
  if (!ck || typeof ck !== "object" || typeof ck.now !== "string" || !ck.now.trim()) {
    no('clock.now 必填(如 { "now": "2030-06-01 12:00", "tz": "Asia/Shanghai" }):不钉住「此刻」,结果随跑的那一刻变,没法复核');
  }
  for (const k of Object.keys(ck)) {
    if (!["now", "tz"].includes(k)) no(`clock 里不认识的键「${k}」`);
  }
  const zone = (ck.tz === undefined ? "" : `${ck.tz}`.trim()) || "Asia/Shanghai";
  if (!validTimeZone(zone)) no(`clock:${zone} 不是认得的时区名(写 IANA 名,如 Asia/Shanghai、America/New_York、UTC)`);
  const pw = parseWallClock(ck.now.trim());
  if (pw.error === "format") no(`clock:${ck.now.trim()} 看不懂(写 2030-06-01 12:00 或 2030-06-01T12:00:00+08:00)`);
  if (pw.error) no(`clock:${ck.now.trim()} 不是一个存在的时刻`);

  const options = (obj.options === undefined ? {} : obj.options) as Record<string, Record<string, unknown>>;
  if (
    !options ||
    typeof options !== "object" ||
    Array.isArray(options) ||
    Object.values(options).some((x) => !x || typeof x !== "object" || Array.isArray(x))
  ) {
    no('options 要写成 {"技法": {键: 值}}');
  }

  const compiled = compileClaim({ define: obj.define, statements: obj.statements, correction: obj.correction });
  const extra = obj.techniques === undefined ? [] : obj.techniques;
  if (!Array.isArray(extra) || extra.some((x) => typeof x !== "string" || !x)) no("techniques 要技法键数组");
  const techniques = Array.from(new Set([...compiled.techniques, ...(extra as string[])])).sort();
  const unknownOpt = Object.keys(options).filter((t) => !techniques.includes(t));
  if (unknownOpt.length) no(`options 里的技法没有被任何判据用到:${unknownOpt.join(", ")}`);

  const sections = obj.sections as Record<string, string[]> | undefined;
  if (sections !== undefined) {
    const okShape =
      sections &&
      typeof sections === "object" &&
      !Array.isArray(sections) &&
      Object.keys(sections).length > 0 &&
      Object.values(sections).every(
        (x) => Array.isArray(x) && x.length >= 1 && x.length <= 12 && x.every((s) => typeof s === "string" && s.trim()),
      );
    if (!okShape) no('sections 要写成 {"技法": ["段名", …]}(每技法 1–12 个段名)');
    const unknownSec = Object.keys(sections).filter((t) => !techniques.includes(t));
    if (unknownSec.length) no(`sections 里的技法没有被任何判据用到:${unknownSec.join(", ")}`);
  }
  return { compiled, techniques, options, sections };
}

export function claimFileError(raw: unknown, opts?: { app?: boolean }): string {
  try {
    checkClaimFile(raw, opts);
    return "";
  } catch (e) {
    if (e instanceof ClaimFileError || e instanceof VerifyError) return e.message;
    return e instanceof Error ? e.message : `${e}`;
  }
}
