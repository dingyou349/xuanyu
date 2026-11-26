import type { ZodiacResult } from "../labResults";
import { numericText as num, pointName } from "../labText";
import { zodiacVersionLabel } from "./zodiacSettings";

export function zodiacSnapshotLines(result:ZodiacResult,label=pointName):string[] {
  const out = ["[黄道制]",`黄道版本:${zodiacVersionLabel(result.version)}(黄经不变,只换分段)`,`银心回归黄经 ${num(result.galacticCenter)}°`];
  for (const row of result.rows) {
    const seg = row.versions[result.version];
    const parts = [`回归黄经 ${num(row.lon)}°`];
    if (seg) parts.push(`${seg.sign} ${num(seg.deg)}°(折30° ${num(seg.equalDeg)}°)`);
    parts.push(`星座 ${row.conName}${row.onZodiac ? "" : "(黄道外)"}`);
    if (row.galactic) parts.push(`银河黄道 ${row.galactic.sign} ${num(row.galactic.deg)}°`);
    out.push(`${label(row.id)}:${parts.join(" · ")}`);
  }
  for (const row of result.around) {
    if (row.last) out.push(`${label(row.id)} 上次换星座:${row.last.date} 自${row.last.fromName}`);
    if (row.next) out.push(`${label(row.id)} 下次换星座:${row.next.date} 入${row.next.toName}`);
  }
  const houses = result.rows.filter(row=>row.houses13);
  if (houses.length) out.push(`十三宫(上升起按十三星座各座长度排宫):${houses.map(row=>
    `${label(row.id)} ${row.houses13!.house} 宫(宫内折 30° 为 ${num(row.houses13!.fraction*30,1)}°)`).join("、")}`);
  if (result.houses13Cusps.length) out.push(`十三宫宫头:${result.houses13Cusps.map((lon,index)=>`${index+1}宫 ${num(lon)}°`).join("、")}`);
  out.push("[一年跨界]（月亮太频繁不列）");
  for (const row of result.year) out.push(`${row.date} ${label(row.id)}:${row.fromName} → ${row.toName}`);
  if (!result.year.length) out.push("此后一年的搜索范围内无跨界");
  return out;
}
