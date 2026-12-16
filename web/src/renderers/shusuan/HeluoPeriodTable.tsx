import React, { Fragment } from "react";
import { Solar } from "lunar-javascript";
import { Table } from "../../components/ui/table";
import verses from "../../ai/original/shusuan/data/heluoTiaowen.json";
import { guaRelations } from "../../ai/original/shusuan/heluoLocal.js";
export interface HeluoYaoDictEntry {
  verdict?: string;
  yaoci?: string;
  detail?: string;
  shige?: string;
}

export interface HeluoVerseDictEntry {
  verdict?: string;
  gist?: string;
  meaning?: string;
  guaci?: string;
  zongjue?: string;
  yao?: Record<string, HeluoYaoDictEntry>;
  mingtiao?: { xiantian?: string; houtian?: string; liunian?: string; [key: string]: string | undefined };
}

export interface HeluoPeriodRow {
  gua?: string;
  pos?: number | string;
  lines?: number[];
  [key: string]: unknown;
}

export type HeluoPeriodLevel = "segment" | "year" | "month" | "day";
const dictionary = verses as Record<string, HeluoVerseDictEntry>;
const names: Record<HeluoPeriodLevel, string> = { segment: "大限", year: "流年", month: "流月", day: "流日" };
export const HELUO_MONTH_JIE: Record<string, string> = { 寅: "立春", 卯: "惊蛰", 辰: "清明", 巳: "立夏", 午: "芒种", 未: "小暑", 申: "立秋", 酉: "白露", 戌: "寒露", 亥: "立冬", 子: "大雪", 丑: "小寒" };
const jieQiCache = new Map<number, Record<string, { toYmdHms: () => string }>>();
export function heluoJieQiLabel(year: number, name: string): string {
  if (!Number.isInteger(year) || year < 1 || year > 9999) return "";
  try {
    let table = jieQiCache.get(year);
    if (!table) {
      table = Solar.fromYmd(year, 6, 1).getLunar().getJieQiTable() as unknown as Record<string, { toYmdHms: () => string }>;
      if (jieQiCache.size >= 32) jieQiCache.delete(jieQiCache.keys().next().value!);
      jieQiCache.set(year, table);
    }
    const value = table[name];
    return value ? value.toYmdHms().slice(5, 16) : "";
  } catch {
    return "";
  }
}
export function HeluoPeriodTable<T extends HeluoPeriodRow>({ label, headers, rows, level, openKey, setOpenKey, rowKey, cells, drill, lineName, reading }: {
  label: string; headers: string[]; rows: T[]; level: HeluoPeriodLevel; openKey: string; setOpenKey: (value: string) => void;
  rowKey: (row: T, index: number) => string; cells: (row: T, index: number) => React.ReactNode;
  drill?: (row: T, index: number) => React.ReactNode; lineName: (lines: unknown, pos: unknown) => string; reading: Record<string, unknown>;
}) {
 return <Table density="compact" containerProps={{className:"canping-table-scroll"}} aria-label={label}>
  <thead><tr>{headers.map((header,index)=><th scope="col" key={index}>{header}</th>)}{drill && <th scope="col">展开</th>}</tr></thead>
  <tbody>{rows.map((row,index)=>{
    const key=level+":"+rowKey(row,index),open=key===openKey,source=(row.gua ? dictionary[row.gua] : undefined) || {};
    const detail=source.yao?.[String(row.pos)] || {};
    const slot=level==="segment" ? (index<6 ? "xiantian" : "houtian") : "liunian";
    const mingtiao=source.mingtiao?.[slot];
    const hasText=Boolean(detail.yaoci || detail.detail || detail.shige || mingtiao);
    const relations=Array.isArray(row.lines) ? (guaRelations(row.lines,reading) as string[]).filter(item=>!item.includes("即")) : [];
    const toggle=()=>setOpenKey(open ? "" : key);
    return <Fragment key={key}><tr tabIndex={0} aria-expanded={open} className={open ? "heluo-period-row is-open" : "heluo-period-row"}
      onClick={toggle} onKeyDown={event=>{if(event.target===event.currentTarget && (event.key==="Enter" || event.key===" ")){event.preventDefault();toggle();}}}>
      {cells(row,index)}{drill && <td onClick={event=>event.stopPropagation()}>{drill(row,index)}</td>}
    </tr>{open && <tr><td colSpan={headers.length+(drill ? 1 : 0)}><section className="heluo-row-detail" aria-label={names[level]+"爻辞"}>
      {hasText ? <><strong>{row.gua} · {lineName(row.lines,row.pos)} · {detail.verdict || "—"}{relations.length ? " · "+relations.join("，") : ""}</strong>
        {([["易经爻辞",detail.yaoci],["摘要",detail.detail],["诗歌",detail.shige],["易经爻辞推命",mingtiao]] as Array<[string, string | undefined]>).map(([title,text])=>text ? <div key={title}><span>{title}</span><p>{text}</p></div> : null)}</> : <p>（空爻·无条文）</p>}
    </section></td></tr>}</Fragment>;
  })}</tbody>
 </Table>;
}
