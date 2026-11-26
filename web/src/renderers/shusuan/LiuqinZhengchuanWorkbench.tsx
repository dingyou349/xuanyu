import { Table as SharedTable } from "@/components/ui/table";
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
import { calcLiuqin } from "../../platform/shusuan/zhengchuanLiuqin.js";
import type { ShuSuanLocalCalendar } from "./shusuanLocalCalendar";
import "./NanjiWorkbench.css";
import "./CanpingWorkbench.css";
import "./ZhengchuanWorkbench.css";

type Props = { calendar: ShuSuanLocalCalendar; gender: "male" | "female"; askHour: string; env: string;
  activeTab: string; setActiveTab: (tab: string) => void; chart: unknown };
const show = (value: unknown) => value == null || value === "" ? "—" : String(value);

function Steps({ title, steps }: { title: string; steps: Array<{label:string; detail:string; value:unknown}> }) {
  return <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>{title}</>} titleAs="h3" />
    <SharedTable density="compact" containerProps={{"className":"canping-table-scroll"}} aria-label={`${title}步骤`}><thead><tr><th>步骤</th><th>依据</th><th>结果</th></tr></thead>
      <tbody>{steps.map((step, index) => <tr key={index}><td>{index + 1} {step.label}</td>
        <td>{step.detail}</td><td>{show(step.value)}</td></tr>)}</tbody></SharedTable>
  </SharedCard>;
}

export function LiuqinZhengchuanWorkbench({ calendar, gender, askHour, env, activeTab, setActiveTab, chart }: Props) {
  const model = useMemo<any>(() => {
    if (!calendar.complete || !calendar.lunar) return null;
    const pillars = [calendar.pillars.year, calendar.pillars.month, calendar.pillars.day, calendar.pillars.hour];
    const hour = "子丑寅卯辰巳午未申酉戌亥".includes(askHour) && askHour ? askHour : pillars[3][1];
    const defaultEnv = "卯辰巳午未申".includes(hour) ? "晴" : "明";
    return calcLiuqin({ pillars, gender: gender === "male" ? 1 : 0, lunarMonth: calendar.lunar.month,
      lunarDay: calendar.lunar.day, isLeapMonth: calendar.lunar.leap, yearZhi: pillars[0][1],
      hourZhi: pillars[3][1], yangYear: "甲丙戊庚壬".includes(pillars[0][0]), askHourZhi: hour, env: env || defaultEnv });
  }, [calendar, gender, askHour, env]);
  const signature = sourceSignature(chart);
  useEffect(() => {
    if (!model) { invalidateTechniqueSnapshot("zhengchuan"); return; }
    const snapshot = buildZhengChuanSnapshotText(model) as string;
    if (snapshot) saveShusuanBSnapshot("zhengchuan", snapshot, { school: "liuqin", sourceSignature: signature });
    else invalidateTechniqueSnapshot("zhengchuan");
  }, [model, signature]);

  const sx = model?.shengxiao, xs = model?.xingshi, xj = model?.xuanji;
  const tabs = model ? [
    { key: "shengxiao", label: "六亲属相", children: <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>六亲属相</>} titleAs="h3" /><dl>
      {(["spouse", "parent"] as const).map((key) => { const item = sx.items[key]; return <SharedKeyValueRow as="div" key={key} label={<>{key === "spouse" ? "夫妻" : "父母"}</>} value={<>{item.gong} 宫 {item.gz} → 遁得 {item.dun.hitGz} → 属 {item.dun.shengxiao}</>} />; })}
    </dl></SharedCard> },
    { key: "xingshi", label: "妻室姓氏", children: <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>妻室姓氏</>} titleAs="h3" />
      {xs.missing ? <><strong>本格不推</strong><p>{xs.missing}</p></> : <><p>{xs.candidates?.map((c: any) => `${c.name}（${c.zhi} 栏）`).join("、") || "此格无合者"}</p><p>{xs.chengShuNote}</p></>}
    </SharedCard> },
    { key: "xuanji", label: "玄机卦", children: <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>玄机卦动爻</>} titleAs="h3" /><dl>
      <SharedKeyValueRow as="div" label={<>宫位</>} value={<>{show(xj?.gong)}</>} /><SharedKeyValueRow as="div" label={<>四象</>} value={<>{show(xj?.sixiang)}</>} />
      <SharedKeyValueRow as="div" label={<>动爻</>} value={<>{xj?.dongYao ? `${xj.dongYao} 爻动` : "—"}</>} /></dl></SharedCard> },
    { key: "gaps", label: "所缺", children: <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>本支所缺（古籍未载，不臆补）</>} titleAs="h3" /><dl>
      {(model.meta?.gaps || []).map((gap: any, index: number) => <SharedKeyValueRow as="div" key={index} label={<>{gap.item}</>} value={<>{gap.reason}</>} />)}
    </dl></SharedCard> },
  ] : [];
  const selected = tabs.some((tab) => tab.key === activeTab) ? activeTab : "shengxiao";
  return <>
    <main className="horosa-kinastro-board nanji-board zhengchuan-board" aria-label="神数正传盘面">
      <header className="nanji-board-heading"><h2>六亲属相姓氏断</h2></header>
      {!model ? <p role="status" className="nanji-empty">未取数：{calendar.error || "缺少农历月日"}</p> : <>
        <div className="nanji-pillars" aria-label="四柱">{(["年", "月", "日", "时"] as const).map((label, index) => <div key={label}>
          <span>{label}柱</span><strong>{model.input.pillars[index]}</strong></div>)}</div>
        <p className="nanji-note">{gender === "male" ? "乾造" : "坤造"}</p>
        <Steps title="十二宫与六亲宫" steps={sx.steps} />
        <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>旬遁断属相</>} titleAs="h3" /><dl>{(["spouse", "parent"] as const).map((key) => {
          const item = sx.items[key], dun = item.dun; return <SharedKeyValueRow as="div" key={key} label={<>{key === "spouse" ? "夫妻宫" : "父母宫"}</>} value={<>{item.gz} → {dun.ganUsed} 居 {dun.p0Gua}{dun.p0} → 起 {dun.xunShou} 顺数 {dun.k} 位落 {dun.pGua}{dun.p} → {dun.dunGan} → {dun.hitGz} → 属 {dun.shengxiao}</>} />;
        })}</dl></SharedCard>
        <Steps title="秘音断妻姓氏" steps={xs.steps} />
        {xj && <Steps title="玄机卦动爻" steps={xj.steps} />}
      </>}
    </main>
    <ShuSuanInspector className="shusuan-inspector-container nanji-inspector" aria-label="数算信息"><header><h2>数算信息</h2><p>六亲属相姓氏断</p></header>
      {model ? <XQTabs aria-label="正传信息页签" size="small" activeKey={selected} onChange={setActiveTab} items={tabs} />
        : <p className="nanji-empty">当前盘没有可展示的结果。</p>}
    </ShuSuanInspector>
  </>;
}
