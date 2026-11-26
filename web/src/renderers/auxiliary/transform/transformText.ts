import type { LabChart, TransformResult } from "../labResults";
import { normalizeLongitude, numericText as num, pointName, SIGN_IDS } from "../labText";
import { transformKindDefinition, type TransformSettings } from "./transformSettings";

/** Node houses draw reverse segments; text uses the actual cusp, 30° ahead. */
export function transformSnapshotChart(result:TransformResult):LabChart|undefined {
  const chart = result.chart;
  if (!chart || result.kind !== "nodeHouses") return chart;
  const houses = chart.chart.houses.map(house => {
    const lon = normalizeLongitude(house.lon+30);
    return {...house,lon,sign:SIGN_IDS[Math.floor(lon/30)],signlon:lon%30};
  });
  return {...chart,chart:{...chart.chart,houses}};
}

export function transformSnapshotLines(result:TransformResult,settings:TransformSettings,label=pointName):string[] {
  if (!result.chart) return [];
  const def = transformKindDefinition(result.kind), options = def.options || [];
  const out = ["[变换盘]",`变换:${def.label}。${def.desc}`];
  if (options.includes("planet")) out.push(`基准星:${label(settings.planet)}`);
  if (options.includes("shift")) out.push(`宫位:${settings.shift ? "随之旋转" : "不动"}`);
  if (options.includes("house")) out.push(`对应本命第 ${settings.house} 宫头`);
  if (options.includes("variant")) out.push(`口径:${settings.variant === "classic" ? "经典(四轴留在本命;现代宫主表白羊主冥王、天蝎主火星)" : "改进"}`);
  if (result.moment) out.push(`起盘时刻:${result.moment}`);
  if (result.coordinatesMoved === false) out.push("这张盘的黄经是换算出来的量,赤经赤纬、方位高度、出界和赤纬平行仍按星体本来的位置。");
  if (result.natalHorizon === true) out.push("地平上下和得时失时取出生时的值,不随变换改。");
  for (const row of result.positions || []) out.push(`${label(row.id)}:本命黄经 ${num(row.natalLon)}° → ${num(row.lon)}°`);
  const outside = (result.vertical || []).filter(row => row.outside);
  if (outside.length) out.push(`出黄道带:${outside.map(row=>label(row.id)).join("、")}`);
  for (const row of result.vertical || []) if (!row.outside)
    out.push(`${label(row.id)} 赤纬 ${num(row.declination)}°:两解 ${num(row.first!)}° / ${num(row.second!)}°`);
  const list = (ids:string[]) => ids.map(id=>label(id)).join("、");
  for (const row of result.rulers || []) {
    const retro = (id:string,other?:string|null) => `${label(id)}${other ? `/${label(other)}逆` : ""}`;
    const parts = [`主星 ${retro(row.ruler,row.rulerRetro)}`,`共主 ${retro(row.coRuler,row.coRulerRetro)}`];
    if (row.nextRuler) parts.push(`次共主 ${retro(row.nextRuler,row.nextRulerRetro)}`);
    if (row.inside.length) parts.push(`宫内 ${list(row.inside)}`);
    if (row.nearCusp.length) parts.push(`宫头前 3° ${list(row.nearCusp)}`);
    out.push(`本命第 ${row.house} 宫现代宫主:${parts.join(",")}`);
  }
  for (const row of result.golden || [])
    out.push(`黄金分割点 ${num(row.lon)}°(比例 ${num(row.ratio,3)},四分投影 +${row.extra}°):${row.near.length ? list(row.near) : "1°内无星"}`);
  return out;
}
