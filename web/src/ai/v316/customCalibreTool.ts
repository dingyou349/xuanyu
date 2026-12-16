import {
  PD_CUSTOM_TERMS_EVENT,
  PD_CUSTOM_TERMS_STORAGE,
  savePdCustomTerms,
} from "../../direction/pdOriginalCustomTerms";
import { assertAllowedObject, isRecord, sameJson } from "../readOnlyToolHelpers";

export const CUSTOM_TERMS_STORAGE_KEY = PD_CUSTOM_TERMS_STORAGE;
export const CUSTOM_AYAN_STORAGE_KEY = "horosa.astro.customAyanamsa.v1";
export const AYAN_MAX_SLOTS = 10;
export const CUSTOM_CALIBRE_UNDO_KIND = "restore-custom-calibre";

const TERMS_SIGNS_CN = [
  "白羊",
  "金牛",
  "双子",
  "巨蟹",
  "狮子",
  "处女",
  "天秤",
  "天蝎",
  "射手",
  "摩羯",
  "水瓶",
  "双鱼",
] as const;
export const TERMS_STARS = ["saturn", "jupiter", "mars", "venus", "mercury"] as const;

export function jdOfYear(year: number): number {
  return 2451545.0 + (Number(year) - 2000) * 365.25;
}

function termsRowSum(row: unknown): number {
  if (!Array.isArray(row)) return 0;
  return row.reduce((acc: number, cell) => acc + (Array.isArray(cell) ? Number(cell[1]) || 0 : 0), 0);
}

/** Exact XingQue v3.16.0 terms table validation: returns '' when valid or first human-readable issue. */
export function termsTableProblem(rows: unknown, which: string): string {
  if (!Array.isArray(rows) || rows.length !== 12) return `${which}要 12 行（白羊到双鱼各一行）`;
  for (let i = 0; i < 12; i += 1) {
    const row = rows[i];
    const where = `${which}第 ${i + 1} 行（${TERMS_SIGNS_CN[i]}）`;
    if (!Array.isArray(row) || row.length !== 5) return `${where}要五段`;
    const bad = row.find(
      (cell) =>
        !Array.isArray(cell) ||
        cell.length !== 2 ||
        typeof cell[0] !== "string" ||
        !(TERMS_STARS as readonly string[]).includes(cell[0]) ||
        !Number.isFinite(Number(cell[1])) ||
        !(Number(cell[1]) > 0),
    );
    if (bad) {
      return `${where}有一段写法不对：每段写成 ["行星英文小写", 度数]，星只能是 ${TERMS_STARS.join(" / ")}，度数要大于 0`;
    }
    if (new Set(row.map((cell) => cell[0])).size !== 5) return `${where}五星要各占一段`;
    const sum = termsRowSum(row);
    if (Math.abs(sum - 30) > 1e-9) return `${where}度数相加是 ${sum}，要恰好 30`;
  }
  return "";
}

interface StoredCustomTerms {
  day: unknown[];
  night: unknown[] | null;
}

interface StoredAyanSlot {
  name: string;
  t0: number | null;
  deg: number | null;
}

interface StoredCustomAyanamsa {
  slots: StoredAyanSlot[];
  current: number | null;
}

export function loadStoredCustomTerms(): StoredCustomTerms | null {
  try {
    const raw = localStorage.getItem(CUSTOM_TERMS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isRecord(parsed) || termsTableProblem(parsed.day, "昼表") !== "") return null;
    const night =
      parsed.night !== undefined && parsed.night !== null && termsTableProblem(parsed.night, "夜表") === ""
        ? (parsed.night as unknown[])
        : null;
    return { day: parsed.day as unknown[], night };
  } catch {
    return null;
  }
}

export function loadStoredCustomAyanamsa(): StoredCustomAyanamsa {
  try {
    const raw = localStorage.getItem(CUSTOM_AYAN_STORAGE_KEY);
    if (!raw) return { slots: [], current: null };
    const parsed = JSON.parse(raw);
    if (!isRecord(parsed) || !Array.isArray(parsed.slots)) return { slots: [], current: null };
    const numOrNull = (v: unknown) =>
      v === null || v === undefined || `${v}` === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null;
    const slots: StoredAyanSlot[] = parsed.slots
      .slice(0, AYAN_MAX_SLOTS)
      .filter((s): s is Record<string, unknown> => isRecord(s))
      .map((s) => ({ name: String(s.name || "未命名"), t0: numOrNull(s.t0), deg: numOrNull(s.deg) }));
    const current =
      Number.isInteger(parsed.current) && (parsed.current as number) >= 0 && (parsed.current as number) < slots.length
        ? (parsed.current as number)
        : null;
    return { slots, current };
  } catch {
    return { slots: [], current: null };
  }
}

function writeStoredCustomAyanamsa(store: StoredCustomAyanamsa): void {
  localStorage.setItem(
    CUSTOM_AYAN_STORAGE_KEY,
    JSON.stringify({
      slots: store.slots.slice(0, AYAN_MAX_SLOTS),
      current: store.current,
    }),
  );
}

export type SaveCustomCalibreArgs =
  | { kind: "terms"; day: unknown[]; night?: unknown[] }
  | { kind: "ayanamsa"; name: string; epochYear?: number; epochJd?: number; deg: number; select: boolean };

export function validateSaveCustomCalibreArgs(raw: unknown): SaveCustomCalibreArgs {
  const args = assertAllowedObject(raw, "save_custom_calibre", [
    "kind",
    "day",
    "night",
    "name",
    "epochYear",
    "epochJd",
    "deg",
    "select",
  ]);
  if (args.kind === "terms") {
    const p1 = termsTableProblem(args.day, "昼表");
    if (p1) throw new Error(p1);
    if (args.night !== undefined) {
      const p2 = termsTableProblem(args.night, "夜表");
      if (p2) throw new Error(p2);
    }
    return {
      kind: "terms",
      day: args.day as unknown[],
      ...(args.night !== undefined ? { night: args.night as unknown[] } : {}),
    };
  }
  if (args.kind === "ayanamsa") {
    const name = typeof args.name === "string" ? args.name.trim() : "";
    if (!name || name.length > 30) throw new Error("kind=ayanamsa 须提供 1–30 字的槽名 name。");
    const hasYear = args.epochYear !== undefined;
    const hasJd = args.epochJd !== undefined;
    if (hasYear === hasJd) throw new Error("历元请提供 epochYear（公历年）或 epochJd（儒略日）其中之一。");
    if (
      hasYear &&
      (typeof args.epochYear !== "number" ||
        !Number.isFinite(args.epochYear) ||
        args.epochYear < -5000 ||
        args.epochYear > 5000)
    ) {
      throw new Error("epochYear 须为 -5000 到 5000 之间的数字。");
    }
    if (
      hasJd &&
      (typeof args.epochJd !== "number" ||
        !Number.isFinite(args.epochJd) ||
        args.epochJd <= 0 ||
        args.epochJd > 5_000_000)
    ) {
      throw new Error("epochJd 须为 0 到 5000000 之间的正数。");
    }
    if (typeof args.deg !== "number" || !Number.isFinite(args.deg) || args.deg < -60 || args.deg > 60) {
      throw new Error("deg 须为 -60 到 60 之间的岁差度数。");
    }
    const t0 = hasJd ? (args.epochJd as number) : jdOfYear(args.epochYear as number);
    if (!(t0 > 0)) throw new Error("历元换算为儒略日后须大于 0（公元前 4713 年之后）。");
    return {
      kind: "ayanamsa",
      name,
      ...(hasYear ? { epochYear: args.epochYear as number } : {}),
      ...(hasJd ? { epochJd: args.epochJd as number } : {}),
      deg: args.deg,
      select: args.select === true,
    };
  }
  throw new Error("kind 只能是 terms 或 ayanamsa。");
}

export type CustomCalibreUndoPayload =
  | { kind: "terms"; before: StoredCustomTerms | null; written: StoredCustomTerms | null }
  | {
      kind: "ayanamsa";
      index: number;
      slot: StoredAyanSlot;
      count: number;
      currentBefore: number | null;
      currentAfter: number | null;
    };

export function executeSaveCustomCalibre(raw: unknown): {
  kind: "terms" | "ayanamsa";
  hadTable?: boolean;
  slotIndex?: number;
  slots?: number;
  selected?: boolean;
  message: string;
  undo: { kind: typeof CUSTOM_CALIBRE_UNDO_KIND; payload: CustomCalibreUndoPayload };
} {
  const args = validateSaveCustomCalibreArgs(raw);
  if (args.kind === "terms") {
    const before = loadStoredCustomTerms();
    const next: StoredCustomTerms = { day: args.day, night: args.night ?? null };
    if (sameJson(before, next)) {
      throw new Error("提供的界表与现有自定义界表完全相同，未重复写入。");
    }
    savePdCustomTerms(next);
    const written = loadStoredCustomTerms();
    if (!written) throw new Error("自定义界表未能写入本机存储。");
    return {
      kind: "terms",
      hadTable: Boolean(before),
      message: `已${before ? "改写" : "新建"}自定义界表（可撤销）。盘上使用需在设置中将界表切至「自定义」（termsVariant=4）。`,
      undo: { kind: CUSTOM_CALIBRE_UNDO_KIND, payload: { kind: "terms", before, written } },
    };
  }

  const st = loadStoredCustomAyanamsa();
  if (st.slots.length >= AYAN_MAX_SLOTS) {
    throw new Error(`自定义恒星黄道已满 ${AYAN_MAX_SLOTS} 个槽位，请先在槽位管理中删除一个。`);
  }
  if (st.slots.some((slot) => slot.name === args.name)) {
    throw new Error(`已有同名槽位「${args.name}」，请换个名称（修改已有槽位请在设置页操作）。`);
  }
  const t0 = args.epochJd !== undefined ? args.epochJd : jdOfYear(args.epochYear!);
  const slot: StoredAyanSlot = { name: args.name, t0, deg: args.deg };
  const slots = [...st.slots, slot];
  const index = slots.length - 1;
  const current = args.select ? index : st.current;
  writeStoredCustomAyanamsa({ slots, current });
  const after = loadStoredCustomAyanamsa();
  return {
    kind: "ayanamsa",
    slotIndex: index,
    slots: after.slots.length,
    selected: args.select,
    message: `已新增自定义恒星黄道槽位「${args.name}」${args.select ? "并选为当前槽" : ""}（可撤销）。盘上使用需将黄道切至恒星黄道「自定义」档。`,
    undo: {
      kind: CUSTOM_CALIBRE_UNDO_KIND,
      payload: {
        kind: "ayanamsa",
        index,
        slot: after.slots[index],
        count: after.slots.length,
        currentBefore: st.current,
        currentAfter: after.current,
      },
    },
  };
}

export function undoCustomCalibre(payload: CustomCalibreUndoPayload): { ok: true } | { ok: false; message: string } {
  if (payload.kind === "terms") {
    const now = loadStoredCustomTerms();
    if (!sameJson(now, payload.written)) {
      return { ok: false, message: "自定义界表写好后又被改过，未自动恢复；请在界表编辑器中手工调整。" };
    }
    if (payload.before && termsTableProblem(payload.before.day, "昼表") === "") {
      savePdCustomTerms(payload.before);
    } else {
      localStorage.removeItem(CUSTOM_TERMS_STORAGE_KEY);
      if (typeof window !== "undefined") window.dispatchEvent(new Event(PD_CUSTOM_TERMS_EVENT));
    }
    return { ok: true };
  }
  const st = loadStoredCustomAyanamsa();
  const slot = st.slots[payload.index];
  if (
    st.slots.length !== payload.count ||
    !slot ||
    !sameJson(slot, payload.slot) ||
    st.current !== payload.currentAfter
  ) {
    return { ok: false, message: "自定义恒星黄道槽位之后又被改过，未自动恢复；请在槽位管理中手工删除。" };
  }
  const slots = st.slots.filter((_, i) => i !== payload.index);
  const current = payload.currentBefore !== null && payload.currentBefore < slots.length ? payload.currentBefore : null;
  writeStoredCustomAyanamsa({ slots, current });
  return { ok: true };
}
