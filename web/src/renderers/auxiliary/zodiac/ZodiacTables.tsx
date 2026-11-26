import type { ZodiacResult } from "../labResults";
import { LabTable } from "../LabControls";
import { degreeMinute, longitudeText, numericText, pointName } from "../labText";
import type { ZodiacSettings } from "./zodiacSettings";

export function ZodiacTables({result,view}:{result:ZodiacResult;view:ZodiacSettings["view"]}) {
  if (view==="around") return <LabTable title="上次与下次换星座" note="按真实赤经赤纬查星座边界。未查到的时刻显示—。" headers={["星","现在","上次","下次"]}>
    {result.around.map(row=><tr key={row.id}><th scope="row">{pointName(row.id)}</th><td>{row.conName}{row.retro ? " 逆" : ""}</td>
      <td>{row.last ? <>{row.last.date}<span className="block whitespace-nowrap text-xy-text-secondary">自{row.last.fromName}</span></> : "—"}</td>
      <td>{row.next ? <>{row.next.date}<span className="block whitespace-nowrap text-xy-text-secondary">入{row.next.toName}</span></> : "—"}</td></tr>)}
  </LabTable>;
  if (view==="year") return <LabTable title="此后一年的跨界" note="月亮太频繁不列。" headers={["时刻","星","变化"]} empty={!result.year.length}>
    {result.year.map((row,index)=><tr key={index}><td>{row.date}</td><th scope="row">{pointName(row.id)}</th><td>{row.fromName} → {row.toName}</td></tr>)}
  </LabTable>;
  if (view==="houses13") return <LabTable title="十三宫" note={result.houses13Cusps.length ? `第1宫头=上升 ${numericText(result.houses13Cusps[0])}°。固定按十三星座甲本的座长排，不随版本变。` : "这张盘取不到上升，排不出十三宫。"}
    headers={["点","回归黄经","宫","离宫头","折30°","本宫宫头"]} empty={!result.houses13Cusps.length}>
    {result.rows.filter(row=>row.houses13).map(row=><tr key={row.id}><th scope="row">{pointName(row.id)}</th><td>{longitudeText(row.lon)}</td><td>{row.houses13!.house}</td>
      <td>{degreeMinute(row.houses13!.deg)}</td><td>{degreeMinute(row.houses13!.fraction*30)}</td><td>{longitudeText(result.houses13Cusps[row.houses13!.house-1])}</td></tr>)}
  </LabTable>;
  return <LabTable title="各点落段" note={`银心回归黄经 ${numericText(result.galacticCenter)}°；* 表示星体位于黄道外星座。`} headers={["点","回归黄经","本版本","折算","88星座","银河黄道"]}>
    {result.rows.map(row=> {const segment=row.versions[result.version];return <tr key={row.id}><th scope="row">{pointName(row.id)}</th><td>{longitudeText(row.lon)}</td>
      <td>{segment ? `${segment.sign} ${degreeMinute(segment.deg)}` : "—"}</td><td>{segment ? degreeMinute(segment.equalDeg) : "—"}</td>
      <td>{row.conName}{row.onZodiac ? "" : " *"}</td><td>{row.galactic ? `${row.galactic.sign} ${degreeMinute(row.galactic.deg)}` : "—"}</td></tr>;})}
  </LabTable>;
}
