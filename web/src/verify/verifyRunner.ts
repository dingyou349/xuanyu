import { createCelebrityReader } from "../ai/celebrityReadTools";
import { archiveRepository } from "../archive/repository";
import { calculateChartNative } from "../platform/tauriBridge";
import type { VerifyRunRecord } from "./certMatch";
import { checkClaimFile } from "./verifyClaimFile";
import { isRecord, type VerifyClaimSpec } from "./verifyClaimTypes";
import {
  countDefinitions,
  definitionExamples,
  evaluateClaimDetailed,
  fingerprint,
  prepareCase,
  type VerifyCaseRecord,
  type VerifyTechniqueOutput,
} from "./verifyKernel";

const APP_RUN_LIMIT_MAX = 2000;
const TRIAL_LIMIT = 60;

export interface RunnerProgress {
  phase: "loading" | "calculating" | "evaluating";
  done: number;
  total: number;
  detail?: string;
}

export interface RunClaimOptions {
  trial?: boolean;
  uploadedCases?: VerifyCaseRecord[];
  signal?: AbortSignal;
  onProgress?: (p: RunnerProgress) => void;
}

/** Parses user-uploaded CSV/TSV/JSON/JSONL sample files into VerifyCaseRecord[]. */
export function parseUploadedCaseFile(text: string, format: "csv" | "tsv" | "jsonl" | "json"): VerifyCaseRecord[] {
  const clean = `${text || ""}`.replace(/^\uFEFF/, "").trim();
  if (!clean) return [];
  let rows: Array<Record<string, unknown>> = [];

  if (format === "json") {
    const parsed = JSON.parse(clean);
    rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.cases) ? parsed.cases : [];
  } else if (format === "jsonl") {
    for (const line of clean.split(/\r?\n/)) {
      const t = line.trim();
      if (!t) continue;
      rows.push(JSON.parse(t));
    }
  } else {
    const sep = format === "tsv" ? "\t" : ",";
    const lines = clean.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return [];
    const splitLine = (line: string) => {
      const cells: string[] = [];
      let cur = "";
      let inQuotes = false;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') { cur += '"'; i += 1; }
          else inQuotes = !inQuotes;
        } else if (ch === sep && !inQuotes) {
          cells.push(cur.trim());
          cur = "";
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      return cells;
    };
    const headers = splitLine(lines[0]);
    for (let i = 1; i < lines.length; i += 1) {
      const vals = splitLine(lines[i]);
      const obj: Record<string, unknown> = {};
      headers.forEach((h, idx) => { if (h) obj[h] = vals[idx] ?? ""; });
      rows.push(obj);
    }
  }

  return rows.map((row, i) => ({
    key: String(row.id ?? row.key ?? `row-${i + 1}`),
    fields: row,
    categories: uploadedCategories(row.categories),
    events: Array.isArray(row.events) ? (row.events as Array<{ type?: string }>) : [],
  }));
}

function uploadedCategories(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") return value.split(/[;|,]/).map((s) => s.trim()).filter(Boolean);
  return [];
}

function mapUploadedCase(record: VerifyCaseRecord, columns: Record<string, string>): VerifyCaseRecord {
  const original = record.fields ?? {};
  const row = new Map(Object.entries(original).map(([key, value]) => [key.trim().toLowerCase(), value]));
  const aliases = Object.fromEntries(
    Object.entries(columns).map(([field, column]) => [field, row.get(column.trim().toLowerCase())]),
  );
  const fields = { ...original, ...aliases };
  // The file schema allows a combined birth column or separate date and time columns.
  const birth = Object.hasOwn(columns, "birth") ? String(aliases.birth ?? "").trim() : "";
  if (birth) {
    const [date, time] = birth.split(/[T\s]+/, 2);
    fields.birthDate = date;
    fields.birthTime = time ?? "";
  } else {
    if (Object.hasOwn(columns, "date")) fields.birthDate = aliases.date;
    if (Object.hasOwn(columns, "time")) fields.birthTime = aliases.time;
  }
  const mappedKey = String(aliases.id ?? aliases.key ?? "").trim();
  return {
    ...record,
    key: mappedKey || record.key,
    fields,
    categories: Object.hasOwn(columns, "categories") ? uploadedCategories(aliases.categories) : record.categories,
    events: Object.hasOwn(columns, "events")
      ? Array.isArray(aliases.events) ? aliases.events : []
      : record.events,
  };
}

async function loadCelebrityCases(
  spec: { rodden?: string[]; withTime?: boolean },
  limit: number,
  offset: number,
  signal?: AbortSignal,
  onProgress?: (p: RunnerProgress) => void,
): Promise<VerifyCaseRecord[]> {
  const reader = createCelebrityReader();
  const out: VerifyCaseRecord[] = [];
  const pageSize = 50;
  try {
    let cursor = offset;
    while (out.length < limit) {
      if (signal?.aborted) break;
      const take = Math.min(pageSize, limit - out.length);
      onProgress?.({ phase: "loading", done: out.length, total: limit, detail: "读取内置名人库…" });
      const res = await reader.read(
        [
          {
            id: `vc_${cursor}`,
            name: "search_celebrities",
            args: {
              ...(spec.rodden?.length ? { rodden: spec.rodden } : {}),
              ...(spec.withTime !== undefined ? { hasTime: spec.withTime } : {}),
              sort: "birth_asc",
              offset: cursor,
              limit: take,
            },
          },
        ],
        signal,
      );
      if (!res.length) break;
      const parsed = JSON.parse(res[0].content) as { items?: Array<Record<string, unknown>>; nextOffset?: number | null };
      const items = parsed.items || [];
      if (!items.length) break;
      for (const item of items) {
        const birthStr = String(item.birthDate || item.birth || "");
        const yearMatch = /^(-?\d{1,4})/.exec(birthStr);
        const birthYear = item.birthYear ?? (yearMatch ? Number(yearMatch[1]) : undefined);
        const cats = Array.isArray(item.categories)
          ? item.categories.map(String)
          : typeof item.category === "string"
            ? item.category.split(/[,;]/).map((x: string) => x.trim()).filter(Boolean)
            : [];
        out.push({
          key: String(item.id || `adb-${cursor + out.length}`),
          fields: {
            name: item.name || "",
            gender: item.gender || "unknown",
            rodden: item.rodden || "",
            birthYear: birthYear ?? "",
            birthDate: birthStr,
            birthTime: item.birthTime || "",
            hasTime: String(Boolean(item.hasTime)),
            sun: item.sun || "",
            moon: item.moon || "",
            asc: item.asc || "",
            summary: item.summary || item.bio || "",
            lat: item.lat ?? item.latitude ?? "",
            lon: item.lon ?? item.longitude ?? "",
            zone: item.zone ?? item.tz ?? "+00:00",
          },
          categories: cats,
          events: Array.isArray(item.events) ? (item.events as Array<{ type?: string }>) : [],
        });
      }
      if (parsed.nextOffset === null || parsed.nextOffset === undefined || items.length < take) break;
      cursor = parsed.nextOffset;
    }
  } finally {
    reader.close();
  }
  return out.slice(0, limit);
}

async function loadMyChartCases(tags: string[] | undefined, limit: number, offset: number): Promise<VerifyCaseRecord[]> {
  const summaries = await archiveRepository.listLocal({ recordType: "chart" });
  const wantTags = Array.isArray(tags) && tags.length ? tags : null;
  const filtered = summaries.filter((rec) => {
    if (!wantTags) return true;
    return wantTags.every((t) => (rec.tags || []).includes(t));
  });
  return filtered.slice(offset, offset + limit).map((rec) => {
    const p: Record<string, unknown> = isRecord(rec.chart?.params) ? rec.chart.params : {};
    const dateStr = String(p.date || "");
    const yearMatch = /^(-?\d{1,4})/.exec(dateStr);
    return {
      key: `local:${rec.id}`,
      fields: {
        name: rec.name || "未命名",
        gender: p.gender === 0 || p.gender === "female" || p.gender === "女" ? "female" : "male",
        birthDate: dateStr,
        birthTime: String(p.time || "12:00"),
        birthYear: yearMatch ? Number(yearMatch[1]) : "",
        zone: String(p.zone || "+08:00"),
        lat: p.latitude ?? p.lat ?? 39.9,
        lon: p.longitude ?? p.lon ?? 116.4,
        hasTime: String(Boolean(p.time)),
        kind: rec.kind || "",
        tags: (rec.tags || []).join(","),
      },
      categories: rec.tags || [],
      events: [],
    };
  });
}

function summarizeCalculationText(tech: string, res: unknown): string {
  if (!res) return "";
  try {
    const data = isRecord(res) && "result" in res ? res.result : res;
    if (typeof data === "string") return data;
    return JSON.stringify(data);
  } catch {
    return String(tech);
  }
}

async function evaluateTechniquesForCase(
  c: VerifyCaseRecord,
  techniques: string[],
  cellStats: Record<string, { ok: number; failed: number; truncated: number; codes: Record<string, number> }>,
): Promise<void> {
  if (!techniques.length) return;
  const f = c.fields || {};
  const date = String(f.birthDate || f.date || "").slice(0, 10);
  const time = String(f.birthTime || f.time || "12:00").slice(0, 8);
  const zone = String(f.zone || "+08:00");
  const lat = Number(f.lat ?? f.latitude ?? 39.9);
  const lon = Number(f.lon ?? f.longitude ?? 116.4);
  const gender = f.gender === "female" || f.gender === "女" || f.gender === 0 ? 0 : 1;

  c.results = c.results || {};
  for (const tech of techniques) {
    if (!cellStats[tech]) cellStats[tech] = { ok: 0, failed: 0, truncated: 0, codes: {} };
    if (!date) {
      cellStats[tech].failed += 1;
      cellStats[tech].codes.NO_DATE = (cellStats[tech].codes.NO_DATE || 0) + 1;
      c.results[tech] = { ok: false, code: "NO_DATE" };
      continue;
    }
    try {
      const calc = await calculateChartNative({
        kind: tech,
        name: String(f.name || c.key),
        params: {
          date,
          time,
          zone,
          latitude: Number.isFinite(lat) ? lat : 39.9,
          longitude: Number.isFinite(lon) ? lon : 116.4,
          gender,
        },
      });
      const content = summarizeCalculationText(tech, calc);
      const output: VerifyTechniqueOutput = { ok: true, content };
      c.results[tech] = output;
      cellStats[tech].ok += 1;
    } catch {
      cellStats[tech].failed += 1;
      cellStats[tech].codes.E_CAST_BACKEND_FAILED = (cellStats[tech].codes.E_CAST_BACKEND_FAILED || 0) + 1;
      c.results[tech] = { ok: false, code: "E_CAST_BACKEND_FAILED" };
    }
  }
}

function buildDecadeStrata(
  claim: VerifyClaimSpec,
  compiled: ReturnType<typeof checkClaimFile>["compiled"],
  cases: readonly VerifyCaseRecord[],
): VerifyRunRecord["strata"] {
  const firstAssocIdx = compiled.statements.findIndex((s) => s.kind === "association");
  if (firstAssocIdx < 0) return [];
  const rawSt = claim.statements?.[firstAssocIdx];
  if (!rawSt) return [];
  const subCompiled = checkClaimFile({
    ...claim,
    statements: [rawSt],
  }, { app: true }).compiled;

  const byDecade = new Map<number, VerifyCaseRecord[]>();
  for (const c of cases) {
    const yr = Number(c.fields?.birthYear);
    if (!Number.isFinite(yr) || yr < 1500 || yr > 2100) continue;
    const dec = Math.floor(yr / 10) * 10;
    const arr = byDecade.get(dec) ?? [];
    arr.push(c);
    byDecade.set(dec, arr);
  }
  const out: NonNullable<VerifyRunRecord["strata"]> = [];
  for (const [dec, group] of Array.from(byDecade.entries()).sort((a, b) => a[0] - b[0])) {
    if (group.length < 4) continue;
    const st = evaluateClaimDetailed(subCompiled, group).statements[0];
    if (st?.table) {
      out.push({
        decade: `${dec}s`,
        a: st.table.featureAndLabel,
        b: st.table.featureOnly,
        c: st.table.labelOnly,
        d: st.table.neither,
      });
    }
  }
  return out;
}

/** Runs a verified claim file across Celebrity DB, My Charts, or uploaded CSV/JSONL cases. */
export async function runClaimInApp(
  claim: VerifyClaimSpec,
  opts: RunClaimOptions = {},
): Promise<VerifyRunRecord> {
  const checked = checkClaimFile(claim, { app: true });
  const claimFp = fingerprint(claim);
  const cSpec = claim.cases || {};
  const wantLimit: number | "all" = typeof cSpec.limit === "number" ? cSpec.limit : "all";
  const effectiveLimit = opts.trial
    ? Math.min(TRIAL_LIMIT, typeof wantLimit === "number" ? wantLimit : TRIAL_LIMIT)
    : Math.min(APP_RUN_LIMIT_MAX, typeof wantLimit === "number" ? wantLimit : APP_RUN_LIMIT_MAX);
  const offset = typeof cSpec.offset === "number" ? cSpec.offset : 0;

  let cases: VerifyCaseRecord[] = [];
  if (opts.uploadedCases) {
    cases = opts.uploadedCases.slice(offset, offset + effectiveLimit)
      .map((c) => cSpec.map ? mapUploadedCase(c, cSpec.map) : { ...c });
  } else if (cSpec.celebrities) {
    const cel = cSpec.celebrities === true ? {} : cSpec.celebrities;
    cases = await loadCelebrityCases(cel, effectiveLimit, offset, opts.signal, opts.onProgress);
  } else if (cSpec.mine) {
    opts.onProgress?.({ phase: "loading", done: 0, total: effectiveLimit, detail: "读取本地命盘档案…" });
    cases = await loadMyChartCases(cSpec.mine.tags, effectiveLimit, offset);
  } else {
    throw new Error("请先选择或上传命例样本文件（支持表格或文本数据格式）。");
  }

  const cellStats: NonNullable<VerifyRunRecord["cellStats"]> = {};
  let aborted = false;
  const processed: VerifyCaseRecord[] = [];

  for (let i = 0; i < cases.length; i += 1) {
    if (opts.signal?.aborted) {
      aborted = true;
      break;
    }
    const item = cases[i];
    if (checked.techniques.length > 0) {
      opts.onProgress?.({
        phase: "calculating",
        done: i,
        total: cases.length,
        detail: `起盘并判定 (${i + 1}/${cases.length})…`,
      });
      await evaluateTechniquesForCase(item, checked.techniques, cellStats);
    }
    prepareCase(checked.compiled, item, { snippets: true });
    // Release raw technique payloads after precomputing leaves to keep RAM flat.
    delete item.results;
    processed.push(item);
  }

  opts.onProgress?.({ phase: "evaluating", done: processed.length, total: cases.length, detail: "正在执行高精度统计检验…" });
  const { statements, hints } = evaluateClaimDetailed(checked.compiled, processed);
  const definitions = countDefinitions(checked.compiled, processed);
  const examples = definitionExamples(checked.compiled, processed, 5);
  const strata = buildDecadeStrata(claim, checked.compiled, processed);

  const names: Record<string, string> = {};
  for (const c of processed) {
    if (c.fields?.name) names[c.key] = String(c.fields.name);
  }

  const capped =
    !opts.trial && (wantLimit === "all" ? processed.length >= APP_RUN_LIMIT_MAX : wantLimit > APP_RUN_LIMIT_MAX)
      ? { want: wantLimit, ran: processed.length }
      : null;

  return {
    at: Date.now(),
    mode: opts.trial ? "trial" : "app",
    ...(opts.trial ? { trial: true } : {}),
    ...(aborted ? { aborted: true } : {}),
    ...(capped ? { capped } : {}),
    claimFp,
    cases: processed.length,
    statements,
    definitions,
    examples,
    strata,
    names,
    cellStats,
    hints: Object.keys(hints).length ? hints : null,
    correction: checked.compiled.correction,
  };
}
