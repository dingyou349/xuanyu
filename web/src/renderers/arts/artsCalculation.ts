import {calculateChartNative} from "../../platform/tauriBridge";
import {invokeAstroPredictiveNative} from "../../direction/astroPredictiveNativeRpc";
import {auxiliaryLabCalculationParams} from "../auxiliary/labCalculationSettings";
import {artsBirthParams} from "../../platform/eastasia/input";
import type {ZhufangSettings} from "../../platform/eastasia/settings";
import type {ZhufangRemote} from "../../platform/zhufang/model";

type Data = Record<string, unknown>;
type NatalObjectRow = { id?: unknown; lon?: unknown; [key: string]: unknown };
type NatalChartPayload = { objects?: unknown; [key: string]: unknown };
type NatalChartResponse = { result?: { chart?: NatalChartPayload }; chart?: NatalChartPayload };
const isRecord = (v: unknown): v is Data => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const POINTS = ["Sun", "Earth", "North Node", "South Node", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"];
const CENTERS = ["head", "ajna", "throat", "g", "heart", "spleen", "sacral", "solar", "root"];
const gate = (v: unknown) => Number.isInteger(v) && Number(v) >= 1 && Number(v) <= 64;
const letter = (v: unknown) => isRecord(v) && Number.isInteger(v.index) && Number(v.index) >= 1 && Number(v.index) <= 22 && typeof v.name === "string" && typeof v.glyph === "string";
const SEVEN = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
export function artsCalculationParams(source: Data): Data {
  const input = artsBirthParams(source);
  if (!input) throw Error("出生时间、时区或地点无效");
  try { return { ...auxiliaryLabCalculationParams(input), gender: input.gender }; }
  catch (error) { throw Error((error instanceof Error ? error.message : String(error)).replaceAll("辅盘", "出生资料")); }
}
export async function loadEastAsiaNatal(source: Data): Promise<Data> {
  const p = artsCalculationParams(source);
  const result = await calculateChartNative<NatalChartResponse>({
    kind: "astrology",
    name: "东亚易卦本命",
    fullAstrology: true,
    params: { ...p, latitude: p.lat, longitude: p.lon, gender: p.gender === 0 ? "female" : "male" },
  });
  const chart = result?.result?.chart ?? result?.chart;
  const objects = Array.isArray(chart?.objects) ? (chart.objects as NatalObjectRow[]) : null;
  if (!chart || !objects || !SEVEN.every((id) => objects.some((point) => point.id === id && typeof point.lon === "number" && Number.isFinite(point.lon))))
    throw Error("本命星位不完整，易卦星盘未出");
  // The Rust object array is not display ordered. Keep every row and coordinate,
  // but project the seven classical planets in the reference table/text order.
  const orderOf = (id: unknown) => {
    const idx = typeof id === "string" ? SEVEN.indexOf(id) : -1;
    return idx < 0 ? 99 : idx;
  };
  return { ...chart, objects: objects.toSorted((a, b) => orderOf(a.id) - orderOf(b.id)) };
}
export function validateZhufangResult(raw: unknown): ZhufangRemote {
  if (!isRecord(raw) || !("humanDesign" in raw) || !("spiritNames" in raw)) throw Error("诸方计算结果不完整");
  const hd = raw.humanDesign, sn = raw.spiritNames;
  if (hd !== null) {
    if (!isRecord(hd) || !Array.isArray(hd.personality) || !Array.isArray(hd.design) || hd.personality.length !== 13 || hd.design.length !== 13
      || !Array.isArray(hd.channels) || !Array.isArray(hd.defined) || !Array.isArray(hd.profile) || hd.profile.length !== 2 || !Array.isArray(hd.cross) || hd.cross.length !== 4
      || typeof hd.type !== "string" || typeof hd.authority !== "string"
      || typeof hd.birthJd !== "number" || !Number.isFinite(hd.birthJd) || typeof hd.designJd !== "number" || !Number.isFinite(hd.designJd) || typeof hd.trueNode !== "boolean"
      || typeof hd.definition !== "number" || !Number.isInteger(hd.definition) || hd.definition < 0 || hd.definition > 4
      || hd.profile.some((n: unknown) => !Number.isInteger(n) || Number(n) < 1 || Number(n) > 6) || hd.cross.some((n: unknown) => !gate(n))
      || hd.defined.some((c: unknown) => !CENTERS.includes(String(c)))
      || hd.channels.some((c: unknown) => !isRecord(c) || !Array.isArray(c.gates) || c.gates.length !== 2 || c.gates.some((g: unknown) => !gate(g)) || !Array.isArray(c.centers) || c.centers.length !== 2 || c.centers.some((p: unknown) => !CENTERS.includes(String(p))))
      || hd.personality.some((p: unknown, i: number) => !isRecord(p) || p.id !== POINTS[i]) || hd.design.some((p: unknown, i: number) => !isRecord(p) || p.id !== POINTS[i])
      || [...hd.personality, ...hd.design].some((p: unknown) => !isRecord(p) || typeof p.id !== "string" || typeof p.lon !== "number" || !Number.isFinite(p.lon) || typeof p.center !== "string" || !CENTERS.includes(p.center) || typeof p.gate !== "number" || !Number.isInteger(p.gate) || p.gate < 1 || p.gate > 64 || typeof p.line !== "number" || !Number.isInteger(p.line) || p.line < 1 || p.line > 6))
      throw Error("人类图点位或图结构不完整");
  }
  if (sn !== null) {
    if (!isRecord(sn) || !Array.isArray(sn.ibnEzra) || sn.ibnEzra.length !== 5 || !Array.isArray(sn.quadrantRows) || sn.quadrantRows.length !== 4 || !isRecord(sn.eleventh) || !sn.eleventh.letter
      || typeof sn.asc !== "number" || !Number.isFinite(sn.asc) || typeof sn.quadrant !== "number" || ![1, 2, 3].includes(sn.quadrant)
      || sn.ibnEzra.some((p: unknown) => !isRecord(p) || typeof p.id !== "string" || (p.lon !== null && (typeof p.lon !== "number" || !Number.isFinite(p.lon))) || (p.letter !== null && !letter(p.letter)))
      || [sn.eleventh, ...sn.quadrantRows].some((p: unknown) => !isRecord(p) || !letter(p.letter) || typeof p.almuten !== "string" || !SEVEN.includes(p.almuten) || typeof p.score !== "number" || !Number.isFinite(p.score) || typeof p.lon !== "number" || !Number.isFinite(p.lon) || typeof p.cusp !== "number" || !Number.isFinite(p.cusp))
      || sn.quadrantRows.some((p: unknown) => !isRecord(p) || typeof p.house !== "number" || !Number.isInteger(p.house) || p.house < 1 || p.house > 12))
      throw Error("灵名字母或评分不完整");
  }
  return {
    humanDesign: hd as ZhufangRemote["humanDesign"],
    spiritNames: sn as ZhufangRemote["spiritNames"],
  };
}
export async function loadZhufang(source:Data,settings:ZhufangSettings):Promise<ZhufangRemote>{
  const params={...artsCalculationParams(source),hdTrueNode:settings.hdTrueNode?1:0,spiritQuadrant:settings.spiritQuadrant};
  const raw=await invokeAstroPredictiveNative<unknown>("astro_predictive_native",{method:"zhufang",params});
  const result=validateZhufangResult(raw);
  if(result.humanDesign&&result.humanDesign.trueNode!==settings.hdTrueNode||result.spiritNames&&result.spiritNames.quadrant!==settings.spiritQuadrant)
    throw Error("诸方计算口径与请求不一致");
  return result;
}
