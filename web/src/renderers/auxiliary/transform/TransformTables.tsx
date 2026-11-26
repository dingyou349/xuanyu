import type { TransformResult } from "../labResults";
import { LabTable } from "../LabControls";
import { degreeMinute, longitudeText, numericText, pointName } from "../labText";
import { transformKindDefinition, type TransformSettings } from "./transformSettings";

const planetList=(values:string[])=>values.length ? values.map(id=>pointName(id)).join("、") : "—";
const ruler=(id?:string|null,retro?:string|null)=>id ? `${pointName(id)}${retro ? ` / ${pointName(retro)}逆` : ""}` : "—";
const longitude=(value:number|null)=>value==null ? "—" : <span title={`${numericText(value,6)}°`}>{longitudeText(value)}</span>;
export function TransformTables({result,settings}:{result:TransformResult;settings:TransformSettings}) {
  if (settings.view === "vertical" && result.vertical?.length) return <LabTable fitToPane title="赤纬相同的两解" note="出黄道带的星没有解" headers={["星","赤纬","解一","解二"]}>
    {result.vertical.map(row=><tr key={row.id}><th scope="row">{pointName(row.id)}</th><td>{row.declination<0 ? "−" : "+"}{degreeMinute(Math.abs(row.declination))}</td>
      <td>{row.outside ? "出黄道带" : longitude(row.first)}</td><td>{row.outside ? "—" : longitude(row.second)}</td></tr>)}
  </LabTable>;
  if (settings.view === "rulers") return <LabTable title="现代宫主" note="按本命盘算：主星看宫头所在座，共主看宫序对应的座，次共主看跨入的下一座。" headers={["宫","主星","共主","次共主","宫内星","宫头前3°"]}>
    {(result.rulers||[]).map(row=><tr key={row.house}><th scope="row">{row.house}</th><td>{ruler(row.ruler,row.rulerRetro)}</td><td>{ruler(row.coRuler,row.coRulerRetro)}</td>
      <td>{ruler(row.nextRuler,row.nextRulerRetro)}</td><td>{planetList(row.inside)}</td><td>{planetList(row.nearCusp)}</td></tr>)}
  </LabTable>;
  if (settings.view === "golden") {
    const start=transformKindDefinition(settings.kind).options?.includes("planet") ? pointName(settings.planet) : "白羊0°";
    return <LabTable fitToPane title="黄金分割点" note={`按本命盘算，从${start}量；列出落点1°内的星。`} headers={["黄经","比例","四分投影","落点的星"]}>
      {(result.golden||[]).map((row,index)=><tr key={index}><td>{longitude(row.lon)}</td><td>{numericText(row.ratio,3)}</td><td>+{row.extra}°</td><td>{planetList(row.near)}</td></tr>)}
    </LabTable>;
  }
  return <LabTable fitToPane title="变换前后位置" note="本命与变换后的真实取数；悬停经度查看十进制值。" headers={["点","本命","变换后","位移"]}>
    {(result.positions||[]).map(row=>{
      const shift=((row.lon-row.natalLon+540)%360)-180;
      return <tr key={row.id}><th scope="row">{pointName(row.id)}</th><td>{longitude(row.natalLon)}</td><td>{longitude(row.lon)}</td><td>{shift>0 ? "+" : ""}{degreeMinute(shift)}</td></tr>;
    })}
  </LabTable>;
}
