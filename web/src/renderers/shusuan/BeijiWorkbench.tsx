import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { ShuSuanInspector } from "./ShuSuanInspector";
import React, { useEffect } from "react";
import { XQTabs } from "../../components/xq-ui";
import { saveShusuanSnapshot, shusuanShowValue } from "../../ai/original/shusuan/index";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import type { ShuSuanInfoTab } from "./shusuanConstants";
import "./NanjiWorkbench.css";
import { shusuanReferenceTabs } from "./shusuanReferenceTabs";
import { ShuSuanResultGroup } from "./ShuSuanResultGroup";

const record = (value: unknown): Record<string, any> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};
const list = (value: unknown): Record<string, any>[] => Array.isArray(value) ? value.filter((item) => item && typeof item === "object" && !Array.isArray(item)) : [];
const show = (value: unknown) => shusuanShowValue(value);

export function BeijiWorkbench({ chart, activeTab, setActiveTab }: {
  chart: { kind: string; result?: unknown }; activeTab: ShuSuanInfoTab; setActiveTab: (tab: ShuSuanInfoTab) => void;
}) {
  const result = record(chart.result);
  const beiji = chart.kind === "beiji" ? record(result.beiji) : {};
  const available = Object.keys(beiji).length > 0;
  const snapshot = available && typeof result.snapshot === "string" ? result.snapshot : "";
  useEffect(() => {
    if (snapshot) saveShusuanSnapshot("beiji", () => snapshot);
    else invalidateTechniqueSnapshot("beiji");
  }, [snapshot]);
  const { sectionsFor: sectionsForTab, tabs } = shusuanReferenceTabs("beiji", chart)!;
  const selected = tabs.some((tab) => tab.key === activeTab) ? activeTab : (tabs[0]?.key || "overview");
  const entries = list(beiji.queries);
  const dayun = list(beiji.dayun);
  const items = tabs.map((tab) => ({ key: tab.key, label: tab.label, children: <div className="nanji-overview">
    {sectionsForTab(tab.key).map((section, index) =>
      <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`} key={`${show(section.title)}-${index}`}><SharedSectionHeader title={<>{show(section.title)}</>} titleAs="h3" />
        <dl>{list(section.rows).map((item, i) => <SharedKeyValueRow as="div" key={`${show(item.label)}-${i}`} label={<>{show(item.label)}</>} value={<>{show(item.value)}</>} />)}</dl>
      </SharedCard>)}
    {!sectionsForTab(tab.key).length && <p className="nanji-empty">当前盘没有这一部分的数据。</p>}
  </div> }));
  return <>
    <main className="horosa-kinastro-board nanji-board" aria-label="北极神数盘面">
      <header className="nanji-board-heading"><h2>北极神数</h2><span>{show(result.dateStr)} {show(result.timeStr)}</span></header>
      {!available ? <p role="status" className="nanji-empty">当前盘未取得北极神数结果，请重新起盘。</p> : <>
        <dl className="nanji-meta-grid">{[
          ["年干支", `${show(beiji.yearStem)}${show(beiji.yearBranch)}`], ["生肖", beiji.yearShengxiao],
          ["时辰", beiji.hourBranch ? `${beiji.hourBranch}时` : null], ["刻", `${show(beiji.keValue)} · ${show(beiji.keLabel)}`],
          ["刻法", beiji.keModeLabel], ["条文库", beiji.verseCount],
          ...(beiji.keMode === "manual" ? [["自动刻", `${show(beiji.autoKeValue)} · ${show(beiji.autoKeLabel)}`]] : []),
        ].map(([label, value]) => <SharedKeyValueRow as="div" key={String(label)} label={<>{label}</>} value={<>{show(value)}</>} />)}</dl>
        <div className="nanji-pillars" aria-label="年时">{[["年干", beiji.yearStem], ["年支", beiji.yearBranch],
          ["时辰", beiji.hourBranch ? `${beiji.hourBranch}时` : null], ["刻分", beiji.keLabel]].map(([label, value]) =>
            <div key={String(label)}><span>{label}</span><strong>{show(value)}</strong></div>)}</div>
        {entries.length > 0 && <ShuSuanResultGroup title="九项条文">{entries.map((entry, index) =>
          <article key={`${show(entry.code)}-${index}`}><span>{show(entry.label)}{entry.surname ? ` · 姓${show(entry.surname)}` : ""}</span>
            <strong className="shusuan-summary-value">{show(entry.code)} <small>{show(entry.palaceName)}宫</small></strong>
            <p>{show(entry.verse)}</p></article>)}</ShuSuanResultGroup>}
        {dayun.length > 0 && <ShuSuanResultGroup title="大运" kind="period">{dayun.map((item, index) =>
          <article key={`${show(item.index)}-${index}`}><span>{show(item.startAge)}–{show(item.endAge)}岁</span>
            <strong>{show(item.stemBranch)}</strong><small>{show(item.code)} · {show(item.direction)}行</small></article>)}</ShuSuanResultGroup>}
      </>}
    </main>
    <ShuSuanInspector className="shusuan-inspector-container nanji-inspector" aria-label="数算信息">
      <header><h2>数算信息</h2><p>北极神数 · 刻分与条文</p></header>
      <XQTabs aria-label="北极信息页签" size="small" activeKey={selected} onChange={setActiveTab} items={items} />
    </ShuSuanInspector>
  </>;
}
