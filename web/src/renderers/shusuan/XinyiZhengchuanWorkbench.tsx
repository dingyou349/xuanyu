import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { ShuSuanInspector } from "./ShuSuanInspector";
import { useEffect, useMemo } from "react";
import { XQTabs } from "../../components/xq-ui";
import { buildZhengChuanSnapshotText, saveShusuanBSnapshot } from "../../ai/original/shusuan/adapters-b";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { sourceSignature } from "../../ai/sourceIdentity";
import { bakeTable, calcXinyi, xiangTable, xingqingTable, XINYI_GONG } from "../../platform/shusuan/zhengchuanXinyi.js";
import type { XinyiSettings } from "./XinyiOptions";
import "./NanjiWorkbench.css";
import "./CanpingWorkbench.css";
import "./ZhengchuanWorkbench.css";

type Props = { gender:"male" | "female"; settings:XinyiSettings; activeTab:string; setActiveTab:(tab:string)=>void; chart:unknown };
const cell = (item:any) => typeof item === "number" ? String(item) : `${item.mark ? `${item.mark} ` : ""}${item.num}`;
const rows = (values:any[]) => values.map(cell).join("、") || "—";
function RowList({ title, values }: { title:string; values:Array<{label:string; text:string; selected?:boolean}> }) {
  return <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card zhengchuan-lookup`}>
    <SharedSectionHeader title={title} titleAs="h3" />
    <dl>{values.map((row, index) => <SharedKeyValueRow as="div" key={index} aria-current={row.selected || undefined}
      label={row.label} value={row.text} />)}</dl>
  </SharedCard>;
}

export function XinyiZhengchuanWorkbench({ gender, settings, activeTab, setActiveTab, chart }:Props) {
  const model = useMemo<any>(() => calcXinyi({ ...settings, gender: gender === "male" ? 1 : 0 }), [settings, gender]);
  const signature = sourceSignature(chart);
  useEffect(() => {
    const text = buildZhengChuanSnapshotText(model) as string;
    if (text) saveShusuanBSnapshot("zhengchuan", text, { school: "xinyi", sourceSignature: signature });
    else invalidateTechniqueSnapshot("zhengchuan");
  }, [model, signature]);
  const xiang = xiangTable(settings.item), xq = xingqingTable().find((row:any) => row.zhi === settings.xqZhi);
  const tabs = [
    { key:"bake", label:"八刻分命", children:<SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>八刻分命 · 所得</>} titleAs="h3" /><dl>
      <SharedKeyValueRow as="div" label={<>刻数 × 宫</>} value={<>{settings.ke} × {settings.gong}</>} /><SharedKeyValueRow as="div" label={<>本命卦</>} value={<>{model.bake?.gua || "—"}</>} />
    </dl></SharedCard> },
    { key:"xiang", label:`${settings.item}项`, children:<SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>{settings.item}项 · {settings.sound}声 · 所得</>} titleAs="h3" /><dl>
      <SharedKeyValueRow as="div" label={<>条文号</>} value={<>{(model.xiang?.picked || []).map((item:any) => item.num).join("、") || "—"}</>} />
      {model.xiang?.pickNote && <SharedKeyValueRow as="div" label={<>取值之别</>} value={<>{model.xiang.pickNote}</>} />}
      <SharedKeyValueRow as="div" label={<>本格全数</>} value={<>{rows(model.xiang?.all || [])}</>} />
      {model.xiang?.bracketNote && <SharedKeyValueRow as="div" label={<>括号之注</>} value={<>{model.xiang.bracketNote}</>} />}
    </dl></SharedCard> },
    { key:"xingqing", label:"性情项", children:<SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>性情项 · {settings.xqZhi} 支 · 余 {settings.xqYushu} · 所得</>} titleAs="h3" /><dl>
      <SharedKeyValueRow as="div" label={<>条文号</>} value={<>{model.xingqing?.nums?.join("、") || "—"}</>} />
      {model.xingqing?.ambiguous && <SharedKeyValueRow as="div" label={<>存疑</>} value={<>{model.xingqing.ambiguous}</>} />}
    </dl></SharedCard> },
    { key:"gaps", label:"所缺", children:<SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>本支所缺（古籍未载，不臆补）</>} titleAs="h3" /><dl>
      {(model.meta?.gaps || []).map((gap:any, index:number) => <SharedKeyValueRow as="div" key={index} label={<>{gap.item}</>} value={<>{gap.reason}</>} />)}
    </dl></SharedCard> },
  ];
  const selected = tabs.some((tab) => tab.key === activeTab) ? activeTab : "bake";
  return <>
    <main className="horosa-kinastro-board nanji-board zhengchuan-board" aria-label="神数正传盘面">
      <header className="nanji-board-heading"><h2>铁算心易（查询）</h2><span>{gender === "male" ? "乾造" : "坤造"}</span></header>
      <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>本支体例</>} titleAs="h3" /><dl>
        <SharedKeyValueRow as="div" label={<>性质</>} value={<>查询层 —— 古籍只出部分口诀与部分图表，未出起数入口。</>} />
        <SharedKeyValueRow as="div" label={<>何以不推</>} value={<>由生辰求各项声音、卦气、余数的方法古籍未载；命例只列结果而不示推导。</>} />
        <SharedKeyValueRow as="div" label={<>条文正文</>} value={<>本支条文库古籍未载，仅存秘数表，只出条文号。</>} />
      </dl></SharedCard>
      <RowList title="八刻分命表（刻数 × 八宫 → 本命卦）" values={bakeTable().map((row:any) => ({ label:row.ke,
        selected:row.ke === settings.ke, text:row.guas.map((gua:string, index:number) => row.ke === settings.ke && XINYI_GONG[index] === settings.gong ? `【${gua}】` : gua).join(" ") }))} />
      {xiang && <RowList title={`${settings.item}项条文秘数表`} values={[...xiang.rowsA, ...xiang.rowsB].map((row:any) => ({
        label:row.sound, selected:row.sound === settings.sound, text:rows(row.cell) }))} />}
      {xq && <RowList title={`性情项条文秘数表 · ${settings.xqZhi} 支`} values={xq.cells.map((value:number[], index:number) => ({
        label:`余 ${index + 1}`, selected:String(index + 1) === settings.xqYushu, text:value.join("、") || "—" }))} />}
    </main>
    <ShuSuanInspector className="shusuan-inspector-container nanji-inspector" aria-label="数算信息"><header><h2>数算信息</h2><p>铁算心易（查询）</p></header>
      <XQTabs aria-label="正传信息页签" size="small" activeKey={selected} onChange={setActiveTab} items={tabs} />
    </ShuSuanInspector>
  </>;
}
