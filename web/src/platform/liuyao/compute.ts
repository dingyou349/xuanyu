/**
 * 六爻端到端计算入口（原版引擎 + 起卦）。
 *
 * 与星阙 Windows 端一致：六爻是纯前端算法（原版在浏览器内直接计算），
 * 因此本模块由逐字移植的原版引擎在本地真实计算，不使用任何近似或示例数据。
 *
 * 时间口径：按原版 `/nongli/time` 同口径做真太阳时/直接时间校正，再用 lunar-javascript
 * 构造农历（与原版同库同版）。若上游已提供经校正的农历四柱，可直接传 `nongli` 覆盖。
 */
import {
  castLiuyao,
  analyzeLiuyaoCase,
  type LiuyaoAnalysisResult,
  type LiuyaoCastInput,
  type LiuyaoNongli,
} from "./adapter";
import { buildLiuyaoNongli } from "./nongli";
import { HourZi } from "./GuaConst.js";
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from "../yizhangjing/dayBoundary.js";

export interface LiuyaoComputeParams {
  date?: string;
  time?: string;
  zone?: string;
  /** 真太阳时校正所需经度（116e24 / 116.4）；缺省按 120°。 */
  lon?: string | number;
  /** 纬度；仅随盘记录，日界与真太阳时按参考核心（不参与时间校正）。 */
  lat?: string | number;
  /** 0=真太阳时，1/2=直接时间，3=平太阳时。 */
  timeAlg?: number;
  after23NewDay?: number | boolean;
  lateZiHourUseNextDay?: number | boolean;
  /**
   * 模块目录表单写入的选项（键与下列顶层参数同名）。
   * 表单目录（completeModuleDirectory/moduleConstants 的 optionFields）把用户选择写在
   * `params.options.*`，这里按 `options.<key> ?? <key>` 读取，避免表单选择被顶层旧值顶掉。
   */
  options?: Record<string, unknown>;
  /** 起卦方式，默认 time */
  castMode?: LiuyaoCastInput["mode"];
  numberValue?: number | string;
  numberMovingLine?: number;
  numberRandomSeed?: number | null;
  hourZhi?: string;
  upTrigram?: number;
  downTrigram?: number;
  movingLine?: number;
  customRandomSeed?: number | null;
  coinFaces?: string | boolean[][];
  coinFace?: "standard" | "alt";
  yarrowRolls?: number[] | string;
  lines?: number[] | string;
  moving?: number[] | string;
  /** 已由上游校正的农历（可选） */
  nongli?: LiuyaoNongli;
  /** 六爻流派设置（原版 liuyaoSchools 同键） */
  liuyaoSettings?: Record<string, unknown>;
}

export interface LiuyaoComputeResult {
  ok: boolean;
  error?: string;
  engine: "liuyao-original-source";
  cast?: {
    mode: string;
    lines: number[];
    moving: number[];
    guaIndex: number | null;
    guaName: string;
  };
  nongli?: LiuyaoNongli;
  context?: Record<string, unknown>;
  analysis?: LiuyaoAnalysisResult;
}

function parseLines(value: unknown): number[] | undefined {
  if (Array.isArray(value)) return value.map((v) => Number(v) ? 1 : 0);
  if (typeof value === "string" && value.trim()) {
    return value.split(/[,\s，]+/).filter(Boolean).map((v) => (Number(v) ? 1 : 0));
  }
  return undefined;
}

function parseMoving(value: unknown): number[] | undefined {
  if (Array.isArray(value)) return value.map(Number).filter((n) => n >= 1 && n <= 6);
  if (typeof value === "string" && value.trim()) {
    return value.split(/[,\s，]+/).filter(Boolean).map(Number).filter((n) => n >= 1 && n <= 6);
  }
  return undefined;
}

export function parseCoinFaces(value: unknown): boolean[][] | undefined {
  if (Array.isArray(value)) {
    return value.length === 6 && Array.from(value).every(row => Array.isArray(row) && row.length === 3 && Array.from(row).every(coin => typeof coin === "boolean"))
      ? value as boolean[][] : undefined;
  }
  if (typeof value === "string" && value.trim()) {
    // 每爻三个字符，1/背/阳=背；0/字/阴=字。允许逗号/空格/斜杠分隔。
    const rows = value.split(/[,，;；\s/|]+/).filter(Boolean);
    if (rows.length !== 6) return undefined;
    const normalizeRow = (row: string): boolean[] | null => {
      if (!/^[01背字阳阴]{3}$/.test(row)) return null;
      const chars = row.split("");
      return chars.map((c) => c === "1" || c === "背" || c === "阳");
    };
    const parsed = rows.map(normalizeRow);
    if (parsed.some((row) => row === null)) return undefined;
    return parsed as boolean[][];
  }
  return undefined;
}

export function resolveLiuyaoNongli(params: LiuyaoComputeParams): LiuyaoNongli | null {
  if (params.nongli) return params.nongli;
  const options = params.options && typeof params.options === "object" ? (params.options as Record<string, unknown>) : {};
  const pick = (key: keyof LiuyaoComputeParams): unknown =>
    options[key] !== undefined ? options[key] : params[key];
  return buildLiuyaoNongli({
    date: params.date,
    time: params.time,
    zone: params.zone,
    lon: pick("lon") as string | number | undefined,
    lat: pick("lat") as string | number | undefined,
    timeAlg: pick("timeAlg") as number | undefined,
    after23NewDay: (pick("after23NewDay") ?? defaultAfter23NewDay()) as number | boolean,
    lateZiHourUseNextDay: (pick("lateZiHourUseNextDay") ?? defaultLateZiHourUseNextDay()) as number | boolean,
  });
}

/** 真实六爻计算：起卦 → 原版分析（装卦/六亲/六神/世应/神煞/动变/断诀/古法/应期/天时）。 */
export function computeLiuyaoCase(params: LiuyaoComputeParams): LiuyaoComputeResult {
  const nongli = resolveLiuyaoNongli(params);
  if (!nongli) {
    return { ok: false, engine: "liuyao-original-source", error: "六爻起课需要真实出生/起课时间（公历日期与时间）" };
  }
  // 表单目录选项优先于顶层同名参数（表单是用户的显式选择，顶层可能是旧值）。
  const options = params.options && typeof params.options === "object" ? params.options : {};
  const pick = (key: keyof LiuyaoComputeParams): unknown =>
    options[key] !== undefined ? options[key] : params[key];
  const mode = (pick("castMode") as LiuyaoCastInput["mode"]) || "time";
  const yarrowRolls = pick("yarrowRolls");
  const numberMovingLine = pick("numberMovingLine") as number | undefined;
  const movingLine = pick("movingLine") as number | undefined;
  // The reference's explicit 附加时辰 choice uses the selected wall-clock hour.
  // Legacy records with no choice (or custom value 0) use their stored calendar branch.
  const civilHour = /^(\d{1,2}):/.exec(params.time || "");
  const useCivilHour = mode === "number" ? numberMovingLine === -1 : mode === "custom" && movingLine === -1;
  const castInput: LiuyaoCastInput = {
    mode,
    nongli,
    numberValue: pick("numberValue") as number | string | undefined,
    numberMovingLine,
    numberRandomSeed: pick("numberRandomSeed") as number | null | undefined,
    hourZhi: (useCivilHour && civilHour ? HourZi[Number(civilHour[1])] : undefined) ||
      (pick("hourZhi") as string | undefined) || nongli.time?.substr(1),
    upTrigram: pick("upTrigram") as number | undefined,
    downTrigram: pick("downTrigram") as number | undefined,
    movingLine,
    customRandomSeed: pick("customRandomSeed") as number | null | undefined,
    coinFaces: parseCoinFaces(pick("coinFaces")),
    coinFace: (params.liuyaoSettings?.coinFace ?? pick("coinFace") ?? "standard") as LiuyaoCastInput["coinFace"],
    yarrowRolls: Array.isArray(yarrowRolls)
      ? (yarrowRolls as number[])
      : typeof yarrowRolls === "string"
        ? yarrowRolls.split(/[,\s，]+/).filter(Boolean).map(Number)
        : undefined,
    lines: parseLines(pick("lines")),
    moving: parseMoving(pick("moving")),
  };
  const cast = castLiuyao(castInput);
  if (!cast.ok) {
    return { ok: false, engine: "liuyao-original-source", nongli, error: cast.error || "起卦失败" };
  }
  const analysis = analyzeLiuyaoCase(cast.lines, cast.moving, nongli, params.liuyaoSettings || null);
  if (!analysis.ok) {
    return {
      ok: false,
      engine: "liuyao-original-source",
      nongli,
      cast: { mode, lines: cast.lines, moving: cast.moving, guaIndex: cast.guaIndex, guaName: cast.guaName },
      error: analysis.error || "六爻分析失败",
    };
  }
  return {
    ok: true,
    engine: "liuyao-original-source",
    cast: { mode, lines: cast.lines, moving: cast.moving, guaIndex: cast.guaIndex, guaName: cast.guaName },
    nongli,
    context: analysis.context as Record<string, unknown>,
    analysis: analysis.result,
  };
}
