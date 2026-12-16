import { archiveRepository } from "../../archive/repository";
import {
  finishZeriSavedSearch,
  freezeZeriSavedSearch,
  type ZeriSavedSearch,
} from "../../platform/zeri/zeriCase";
import type { Params } from "../../types";
import { isRecord } from "../readOnlyToolHelpers";
import type { V316ToolRuntimeOptions } from "./types";
import {
  minuteTextOf,
  parseZeriBound,
  pickTextOf,
  runLocalZeriSchoolScan,
  SAVE_ZERI_CASE_SCHOOLS,
  ZERI_SCHOOL_META,
  type SaveZeriCaseArgs,
  type SaveZeriCaseSchool,
} from "./zeriCaseScan";

export {
  minuteTextOf,
  pickTextOf,
  SAVE_ZERI_CASE_SCHOOLS,
  ZERI_SCHOOL_META,
  type SaveZeriCaseArgs,
  type SaveZeriCaseSchool,
};

export function validateSaveZeriCaseArgs(raw: unknown): SaveZeriCaseArgs {
  if (!isRecord(raw)) throw new Error("save_zeri_case 参数须为对象。");
  const school = raw.school;
  if (typeof school !== "string" || !(SAVE_ZERI_CASE_SCHOOLS as readonly string[]).includes(school)) {
    throw new Error(`不支持的择日流派：${String(school || "")}`);
  }
  parseZeriBound(raw.start, "00:00");
  parseZeriBound(raw.end, "23:59");
  if (!isRecord(raw.conditions)) throw new Error("conditions 须为条件树对象。");
  const pick = raw.pick === undefined ? 1 : raw.pick;
  if (typeof pick !== "number" || !Number.isInteger(pick) || pick < 1 || pick > 200) {
    throw new Error("pick 须为 1–200 的整数。");
  }
  if (raw.event !== undefined && (typeof raw.event !== "string" || raw.event.length > 120)) {
    throw new Error("event 标题不超过 120 字。");
  }
  if (raw.question !== undefined && (typeof raw.question !== "string" || raw.question.length > 2000)) {
    throw new Error("question 备注不超过 2000 字。");
  }
  const zone = typeof raw.zone === "string" && /^[+-]\d{2}:[0-5]\d$/.test(raw.zone.trim()) ? raw.zone.trim() : "+08:00";
  const gpsLat = raw.gpsLat !== undefined && Number.isFinite(Number(raw.gpsLat)) ? Number(raw.gpsLat) : 39.9042;
  const gpsLon = raw.gpsLon !== undefined && Number.isFinite(Number(raw.gpsLon)) ? Number(raw.gpsLon) : 116.4074;
  if (gpsLat < -90 || gpsLat > 90 || gpsLon < -180 || gpsLon > 180) throw new Error("经纬度超出有效范围。");
  const tags = Array.isArray(raw.tags)
    ? raw.tags
        .filter((t): t is string => typeof t === "string" && Boolean(t.trim()))
        .map((t) => t.trim().slice(0, 20))
        .slice(0, 10)
    : [];
  const options = isRecord(raw.options) ? raw.options : undefined;
  return {
    school: school as SaveZeriCaseSchool,
    start: String(raw.start).trim(),
    end: String(raw.end).trim(),
    conditions: raw.conditions,
    pick,
    event: typeof raw.event === "string" && raw.event.trim() ? raw.event.trim() : undefined,
    question: typeof raw.question === "string" && raw.question.trim() ? raw.question.trim() : undefined,
    zone,
    place: typeof raw.place === "string" && raw.place.trim() ? raw.place.trim().slice(0, 80) : "北京",
    gpsLat,
    gpsLon,
    tags,
    options,
    allowDuplicate: raw.allowDuplicate === true,
  };
}

function zeriCaseFingerprint(args: SaveZeriCaseArgs): string {
  return JSON.stringify({
    school: args.school,
    start: args.start,
    end: args.end,
    conditions: args.conditions,
    pick: args.pick,
    zone: args.zone,
    gpsLat: args.gpsLat,
    gpsLon: args.gpsLon,
    options: args.options || null,
    question: args.question || "",
  });
}

export async function executeSaveZeriCase(
  raw: unknown,
  options: Pick<V316ToolRuntimeOptions, "archiveRepo" | "onLocalArchiveWritten"> & { signal?: AbortSignal } = {},
): Promise<{
  cid: string;
  created: boolean;
  duplicate: boolean;
  persisted: boolean;
  pick: string;
  total: number;
  record: { event: string; caseType: string; divTime: string; zone: string; pos: string };
  message: string;
}> {
  const args = validateSaveZeriCaseArgs(raw);
  const meta = ZERI_SCHOOL_META[args.school];
  const repo = options.archiveRepo ?? archiveRepository;

  const scanned = await runLocalZeriSchoolScan(args, options.signal);
  if (!scanned.rows.length) {
    throw new Error("这段时间里没有满足条件树的时刻，未建事盘（请放宽条件或调整时间段）。");
  }
  if (args.pick > scanned.rows.length) {
    throw new Error(`只命中 ${scanned.rows.length} 个区间，没有第 ${args.pick} 个。`);
  }

  const chosen = scanned.rows[args.pick - 1];
  const pickText = pickTextOf(chosen);
  const eventName = (args.event || `${meta.label} ${minuteTextOf(pickText)}`).slice(0, 80);
  const inputFingerprint = zeriCaseFingerprint(args);

  if (!args.allowDuplicate) {
    const existing = await repo.listLocal({ recordType: "case", kind: "zeri" });
    const dup = existing.find((item) => {
      const origin = isRecord(item.settings) && isRecord(item.settings.aiOrigin) ? item.settings.aiOrigin : null;
      if (origin && origin.inputFingerprint === inputFingerprint) return true;
      const p = item.chart?.params as Record<string, unknown> | undefined;
      const savedPick = p ? `${p.date || ""} ${p.time || ""}`.trim() : "";
      return item.name === eventName && savedPick === pickText && (item.notes || "") === (args.question || "");
    });
    if (dup) {
      return {
        cid: dup.id,
        created: false,
        duplicate: true,
        persisted: true,
        pick: pickText,
        total: scanned.rows.length,
        record: { event: dup.name, caseType: meta.scope, divTime: pickText, zone: args.zone, pos: args.place || "" },
        message: `已存在同题同时刻的事盘「${dup.name}」，未重复新建（如需再建请传 allowDuplicate: true）。`,
      };
    }
  }

  const baseSearch: ZeriSavedSearch = freezeZeriSavedSearch({
    cfg: scanned.cfg,
    geo: scanned.geo,
    options: args.options || null,
    tree: scanned.uiTree,
    results: scanned.rows,
    truncated: scanned.truncated,
  });
  const frozenSearch = await finishZeriSavedSearch(baseSearch, scanned.explain);
  const [datePart, timePart = "12:00:00"] = pickText.split(/\s+/);
  const hourNum = Number(timePart.slice(0, 2));
  const schema = `zeri-${args.school}-v1`;
  const savedParams: Params & { hour: number; pos: string } = {
    date: datePart,
    time: timePart,
    hour: Number.isFinite(hourNum) ? hourNum : 12,
    zone: args.zone,
    latitude: args.gpsLat,
    longitude: args.gpsLon,
    pos: args.place || "",
    gender: "male",
  };

  const saved = await repo.saveLocal(
    {
      kind: "zeri",
      name: eventName,
      params: savedParams,
      result: {
        school: args.school,
        pick: pickText,
        total: scanned.rows.length,
        snapshot: scanned.snapshotText,
      },
      coreVersion: schema,
      calculatedAt: new Date().toISOString(),
    },
    {
      recordType: "case",
      name: eventName,
      notes: args.question || "",
      settings: {
        schema,
        module: meta.scope,
        search: frozenSearch,
        aiOrigin: { tool: "save_zeri_case", inputFingerprint },
      },
    },
  );
  if (args.tags.length && typeof repo.updateLocal === "function") {
    await repo.updateLocal(saved.id, { tags: args.tags });
  }
  options.onLocalArchiveWritten?.();

  return {
    cid: saved.id,
    created: true,
    duplicate: false,
    persisted: true,
    pick: pickText,
    total: scanned.rows.length,
    record: { event: saved.name, caseType: meta.scope, divTime: pickText, zone: args.zone, pos: args.place || "" },
    message: `已将${meta.label}第 ${args.pick} 个命中（${minuteTextOf(pickText)}）存为事盘「${saved.name}」。`,
  };
}
