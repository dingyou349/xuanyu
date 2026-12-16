import { readGlobalZeriSnapshotExplainRows } from "./zeriSnapshotPrefs.js";

export type ZeriSavedSearchRange = { startDate: string; startTime: string; endDate: string; endTime: string };
export type ZeriSavedSearchRow = { start: string; end: string; [key: string]: unknown };
type ZeriSavedSearchExplanation = { tree?: Record<string, unknown>; err?: string };
export type ZeriSavedSearch = {
  version: 1;
  cfg: ZeriSavedSearchRange;
  geo: { lat?: string | number; lon?: string | number; gpsLat?: string | number; gpsLon?: string | number; pos?: string; zone?: string; [key: string]: unknown } | null;
  options: Record<string, unknown> | null;
  tree: unknown;
  results: ZeriSavedSearchRow[] | null;
  truncated: boolean;
  explanations?: (ZeriSavedSearchExplanation | null)[];
};

export type ZeriSavedSearchCapture = {
  search: ZeriSavedSearch;
  finish?: () => Promise<ZeriSavedSearch>;
};

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function searchTree(value: unknown, depth = 0): boolean {
  if (!record(value) || depth > 32) return false;
  if (Array.isArray(value.children)) return value.children.every(child => searchTree(child, depth + 1));
  return typeof value.type === "string" && record(value.params);
}

export function readZeriSavedSearch(value: unknown): ZeriSavedSearch | null {
  if (value === undefined || value === null) return null;
  if (!record(value) || value.version !== 1 || !record(value.cfg) ||
    !["startDate", "startTime", "endDate", "endTime"].every(key => typeof (value.cfg as Record<string, unknown>)[key] === "string") ||
    (value.geo !== null && !record(value.geo)) || (value.options !== null && !record(value.options)) ||
    !searchTree(value.tree) || typeof value.truncated !== "boolean" ||
    (value.explanations !== undefined && (!Array.isArray(value.results) || !Array.isArray(value.explanations) ||
      value.explanations.length > value.results.length || value.explanations.some(entry =>
        entry !== null && (!record(entry) || (entry.tree !== undefined && !record(entry.tree)) ||
          (entry.err !== undefined && typeof entry.err !== "string"))))) ||
    (value.results !== null && (!Array.isArray(value.results) ||
      value.results.some(row => !record(row) || typeof row.start !== "string" || typeof row.end !== "string")))) {
    throw Error("择日事盘搜索配置无效");
  }
  return value as ZeriSavedSearch;
}

export function freezeZeriSavedSearch(input: Omit<ZeriSavedSearch, "version">): ZeriSavedSearch {
  const results = input.results?.slice(0, 200) ?? null;
  return JSON.parse(JSON.stringify({ ...input, version: 1, results,
    truncated: input.truncated || (input.results?.length ?? 0) > 200 })) as ZeriSavedSearch;
}

/** Freeze the explanation data for the first visible hit rows before saving the case. */
export async function finishZeriSavedSearch(search: ZeriSavedSearch, explain: (row: ZeriSavedSearchRow) => unknown): Promise<ZeriSavedSearch> {
  const rows = search.results?.slice(0, readGlobalZeriSnapshotExplainRows());
  if (!rows?.length) return search;
  const explanations = await Promise.all(rows.map(async row => {
    try {
      const result = await explain(row);
      if (!record(result)) return null;
      if (record(result.tree)) return { tree: result.tree };
      return typeof result.err === "string" && result.err ? { err: result.err } : null;
    } catch { return null; }
  }));
  return freezeZeriSavedSearch({ ...search, explanations });
}

/** Restore the editable workbench when its archive has a supported search sidecar. */
export function loadZeriCaseSearch(chart: unknown, module: "tianxing" | "qimenzeri"): ZeriSavedSearch | null {
  if (zeriCaseSubtab(chart) !== module) return null;
  try {
    const settings = record(chart) && record(chart.settings) ? chart.settings : null;
    return readZeriSavedSearch(settings?.search);
  }
  catch { return null; }
}

/** Only explicitly tagged event records may change the destination subtab. */
export function zeriCaseSubtab(value: unknown): "tianxing" | "qimenzeri" | "huanglizeri" | "bazizeri" | "taiyizeri" | "ziweizeri" | "liurengzeri" | "sanshizeri" | "qizhengzeri" | "indiazeri" | undefined {
  if (!value || typeof value !== "object") return undefined;
  const rec = value as { recordType?: unknown; kind?: unknown; settings?: unknown };
  if (rec.recordType !== "case" || rec.kind !== "zeri") return undefined;
  const settings = rec.settings && typeof rec.settings === "object" ? (rec.settings as { schema?: unknown; module?: unknown }) : undefined;
  if (settings?.schema === "zeri-tianxing-v1" && settings?.module === "tianxing") return "tianxing";
  if (settings?.schema === "zeri-qimen-v1" && settings?.module === "qimenzeri") return "qimenzeri";
  if (settings?.schema === "zeri-huangli-v1" && settings?.module === "huanglizeri") return "huanglizeri";
  if (settings?.schema === "zeri-bazi-v1" && settings?.module === "bazizeri") return "bazizeri";
  if (settings?.schema === "zeri-taiyi-v1" && settings?.module === "taiyizeri") return "taiyizeri";
  if (settings?.schema === "zeri-ziwei-v1" && settings?.module === "ziweizeri") return "ziweizeri";
  if (settings?.schema === "zeri-liureng-v1" && settings?.module === "liurengzeri") return "liurengzeri";
  if (settings?.schema === "zeri-sanshi-v1" && settings?.module === "sanshizeri") return "sanshizeri";
  if (settings?.schema === "zeri-qizheng-v1" && settings?.module === "qizhengzeri") return "qizhengzeri";
  if (settings?.schema === "zeri-india-v1" && settings?.module === "indiazeri") return "indiazeri";
  return undefined;
}
