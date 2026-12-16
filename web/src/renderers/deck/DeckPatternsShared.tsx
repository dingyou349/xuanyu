import { ZodiacGlyph } from "../astro/ZodiacGlyph";
import { getZodiacSign, ZODIAC_SIGNS } from "../astro/astroConstants";
import { PlanetIcon } from "@/components/shared/PlanetIcon";
import { ZodiacIcon } from "@/components/shared/ZodiacIcon";
import { Table as SharedTable } from "@/components/ui/table";
import React, { createContext, useContext } from "react";
import { chartParamsForAnalysis } from "../../platform/mundane/nativeRequest";
import { ZH_NAMES, ZH_SYMBOLS, ZODIAC_NAMES, formatDegMin } from "./astroDeckConstants";
import { CLASSICAL_GLOBALS_EVENT, classicalGlobalValue, fixedStarOrbParamsFor } from "../astroClassical/classicalChartGlobals.js";
import { astroSymbol } from "../astroClassical/AstroExtraCommon";
import { asNullableRecord, asRecord, type AstroRecord } from "../astro/astroTypes";

export const PATTERN_CN: Record<string, string> = {
  grand_trine: "大三角",
  yod: "上帝之指（Yod）",
  t_square: "T 三角",
  grand_cross: "大十字",
  mystic_rectangle: "神秘矩形",
  kite: "风筝",
  cradle: "摇篮",
  grand_sextile: "大六角",
  stellium_sign: "同座星群",
  stellium_orb: "紧密星群",
};

export interface PatternRow {
  type?: string;
  label?: string;
  points?: unknown[];
  apex?: string;
  tail?: string;
  sign?: string;
  span?: number;
}

export interface AnalysisResponseData {
  patterns: PatternRow[];
  classicalPatterns?: unknown;
  aspectDynamics?: unknown;
  accidentalDignity?: unknown;
  distribution?: unknown;
  almutem?: unknown;
  topicAlmuten?: unknown;
  planetaryHours?: unknown;
  egyptianCalendar?: unknown;
  temperament?: unknown;
  extraLots?: unknown;
  fixedStarHits?: unknown;
  babylonianStars?: unknown;
}

export const pointLabel = (id: unknown): string => ZH_NAMES[`${id}`] || `${id ?? "?"}`;

export function patternTitle(pattern: PatternRow): string {
  const cn = pattern.type ? PATTERN_CN[pattern.type] : "";
  const raw = pattern.label || pattern.type || "未标注格局";
  return cn ? `${cn}（${raw}）` : raw;
}

export const glyphStyle: React.CSSProperties = { display: "inline-block", minWidth: "1.3em", textAlign: "center" };
export const mutedStyle: React.CSSProperties = { opacity: 0.7, marginLeft: 4 };
export const dimStyle: React.CSSProperties = { opacity: 0.6 };
export const wordStyle: React.CSSProperties = { margin: "0 4px" };
export const bodyStyle: React.CSSProperties = { fontSize: 12.5, lineHeight: 2 };
export const sectionBodyStyle: React.CSSProperties = { fontSize: 12.5 };
export const subHintStyle: React.CSSProperties = { opacity: 0.65, fontSize: 11, marginLeft: 4 };
export const subtleTagStyle: React.CSSProperties = { opacity: 0.55, fontSize: 11, marginLeft: 6 };
export const dimSmallStyle: React.CSSProperties = { opacity: 0.5, fontSize: 11, marginLeft: 6 };
export const dimSmallTightStyle: React.CSSProperties = { opacity: 0.5, fontSize: 11, marginLeft: 4 };
export const smallNoteStyle: React.CSSProperties = { opacity: 0.6, fontSize: 11 };
export const smallNoteSpacedStyle: React.CSSProperties = { opacity: 0.6, fontSize: 11, marginLeft: 4 };
export const smallNoteWideStyle: React.CSSProperties = { opacity: 0.6, fontSize: 11, marginLeft: 6 };
export const hourSubHeaderStyle: React.CSSProperties = { fontSize: 11, opacity: 0.6, marginBottom: 3 };
export const hourIntroStyle: React.CSSProperties = { marginBottom: 6, opacity: 0.85, fontSize: 12 };
export const hourIndexStyle: React.CSSProperties = { opacity: 0.5, fontSize: 11, marginRight: 4 };
export const hourStartStyle: React.CSSProperties = { opacity: 0.7, fontSize: 11 };
export const egyptBodyStyle: React.CSSProperties = { lineHeight: 1.95, fontSize: 12.5 };
export const almutemLeadStyle: React.CSSProperties = { marginBottom: 8, fontSize: 12.5 };
export const cubitTextStyle: React.CSSProperties = { fontSize: 11.5 };

export const SIGN_KEYS = ZODIAC_SIGNS.map((sign) => sign.id);

export const ReferenceGlyphContext = createContext(false);

export function Glyph({ id }: { id: unknown }) {
  const key = `${id}`;
  const reference = useContext(ReferenceGlyphContext);
  const fallbackNode = reference ? <span aria-hidden="true">{astroSymbol(key)}</span> : (ZH_SYMBOLS[key] || key);
  const signEntry = getZodiacSign(key);
  return (
    <span style={glyphStyle} className="pat-glyph" role={reference ? "img" : undefined} aria-label={reference ? pointLabel(key) : undefined}>
      {signEntry ? (
        <ZodiacIcon sign={signEntry.id} size="1.05em" />
      ) : (
        <PlanetIcon planet={key} size="1.05em" fallback={fallbackNode} />
      )}
    </span>
  );
}

export function SignGlyph({ sign }: { sign: string }) {
  const entry = getZodiacSign(sign);
  if (!entry) return <span className="pat-sign-glyph" style={glyphStyle}>{sign}</span>;
  return (
    <ZodiacGlyph
      sign={entry.id}
      style={glyphStyle}
      className="pat-sign-glyph"
      label={ZODIAC_NAMES[sign] || `${entry.zh}座`}
    />
  );
}

export function fmtNum(v: unknown, digits = 2): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return `${v ?? ""}`;
  return String(Number(n.toFixed(digits)));
}

export const signCn = (s?: string): string => (s ? ZODIAC_NAMES[s] || s : "");
export const glyphCnOne = (id?: string): string =>
  ({ Sun: "日", Moon: "月", Mercury: "水", Venus: "金", Mars: "火", Jupiter: "木", Saturn: "土" } as Record<string, string>)[id || ""] || (id || "");

export const LOT_CN: Record<string, string> = {
  "Pars Fortuna": "福点", "Pars Spirit": "精神点", "Pars Faith": "信仰点", "Pars Substance": "资财点",
  "Pars Wedding [Male]": "婚姻点(男)", "Pars Wedding [Female]": "婚姻点(女)", "Pars Sons": "子女点",
  "Pars Father": "父亲点", "Pars Mother": "母亲点", "Pars Brothers": "兄弟点", "Pars Diseases": "疾厄点",
  "Pars Death": "死亡点", "Pars Travel": "旅行点", "Pars Friends": "朋友点", "Pars Enemies": "仇敌点",
  "Pars Saturn": "土星点", "Pars Jupiter": "木星点", "Pars Mars": "火星点", "Pars Venus": "金星点",
  "Pars Mercury": "水星点", "Pars Horsemanship": "骑术点", "Pars Life": "生命点", "Pars Radix": "本源点",
  "Pars Basis": "根基点", "Pars Exaltation": "擢升点", "Pars Sons Valens": "儿子点",
  "Pars Daughters": "女儿点", "Pars Praxis": "事业点", "Pars Wedding Dorothean": "婚姻点(通式)",
  "Pars Eros": "爱欲点", "Pars Necessity": "必然点", "Pars Courage": "勇气点", "Pars Victory": "胜利点",
  "Pars Nemesis": "报应点",
};

export interface MiniTableColumn<T extends Record<string, unknown>> {
  key: keyof T & string;
  title: string;
  render?: (v: unknown, row: T) => React.ReactNode;
}

export function MiniTable<T extends Record<string, unknown>>({ columns, rows }: {
  columns: Array<MiniTableColumn<T>>;
  rows: T[];
}) {
  return (
    <SharedTable
      density="compact"
      containerProps={{ className: "pat-mini-table-scroll", style: { overflowX: "auto", maxWidth: "100%" } }}
      className="pat-mini-table"
      style={{ width: "100%" }}
    >
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c.key} style={{ textAlign: "left", opacity: 0.7, fontWeight: 600 }}>{c.title}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {columns.map((c) => (
              <td key={c.key}>
                {c.render ? c.render(row[c.key], row) : (row[c.key] as React.ReactNode)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </SharedTable>
  );
}

export function analysisParamsOf(chartData: unknown, voidClassical: boolean): AstroRecord | null {
  const env = asNullableRecord(chartData);
  if (!env) return null;
  const envResult = asNullableRecord(env.result);
  const source = envResult && envResult.chart ? envResult : env;
  const merged = {
    ...source,
    params: { ...asRecord(env.params), ...asRecord(source.params) },
  };
  const raw = asRecord(merged.params);
  const params = chartParamsForAnalysis(merged, {
    zone: raw.zone as string | undefined,
    lat: (raw.lat ?? raw.latitude) as string | number | undefined,
    lon: (raw.lon ?? raw.longitude) as string | number | undefined,
  });
  return params ? { ...params, ...fixedStarOrbParamsFor(raw), voidClassical } : null;
}

export function subscribeClassical(update: () => void) {
  window.addEventListener(CLASSICAL_GLOBALS_EVENT, update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener(CLASSICAL_GLOBALS_EVENT, update);
    window.removeEventListener("storage", update);
  };
}

export function fixedStarSnapshot(): string {
  return `${classicalGlobalValue("fixedStarOrb")}|${classicalGlobalValue("fixedStarOrbMode")}`;
}

export function analysisResultOf(response: unknown): AnalysisResponseData | null {
  const envelope = asNullableRecord(response);
  if (envelope && "Result" in envelope) {
    const code = Number(envelope.ResultCode);
    if (Number.isFinite(code) && code !== 0) {
      throw new Error(`astroextra/analysis 返回错误码 ${code}`);
    }
    return asNullableRecord(envelope.Result) as AnalysisResponseData | null;
  }
  return envelope as AnalysisResponseData | null;
}

export function onlyRulExaltEnabled(): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    const raw = window.localStorage.getItem("globalSetup");
    if (!raw) return false;
    const setup = asNullableRecord(JSON.parse(raw));
    return !!(setup && (setup.showOnlyRulExaltReception === 1 || setup.showOnlyRulExaltReception === true));
  } catch {
    return false;
  }
}

export function lotDegree(row: { sign?: string; signlon?: number | null; lon?: number }): string {
  let sign = row.sign;
  let signlon = row.signlon;
  if ((signlon == null || sign == null) && typeof row.lon === "number") {
    const L = ((row.lon % 360) + 360) % 360;
    const idx = Math.floor(L / 30);
    sign = SIGN_KEYS[idx];
    signlon = L - idx * 30;
  }
  if (signlon == null) return sign ? signCn(sign) : "—";
  return `${signCn(sign)} ${formatDegMin(signlon)}`.trim();
}
