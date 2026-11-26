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
const sixSections = [
  ["foundation", "基业"], ["siblings", "兄弟"], ["conduct", "行藏"],
  ["marriage", "婚姻"], ["children", "子息"], ["harvest", "收成"],
] as const;

export function FendjingWorkbench({ chart, activeTab, setActiveTab }: {
  chart: { kind: string; result?: unknown }; activeTab: ShuSuanInfoTab; setActiveTab: (tab: ShuSuanInfoTab) => void;
}) {
  const result = record(chart.result);
  const fendjing = chart.kind === "fendjing" ? record(result.fendjing) : {};
  const available = Object.keys(fendjing).length > 0;
  const snapshot = available && typeof result.snapshot === "string" ? result.snapshot : "";
  useEffect(() => {
    if (snapshot) saveShusuanSnapshot("fendjing", () => snapshot);
    else invalidateTechniqueSnapshot("fendjing");
  }, [snapshot]);

  const { sectionsFor: sectionsForTab, tabs } = shusuanReferenceTabs("fendjing", chart)!;
  const selected = tabs.some((tab) => tab.key === activeTab) ? activeTab : tabs[0]?.key || "overview";
  const items = tabs.map((tab) => {
    const selectedSections = sectionsForTab(tab.key);
    return { key: tab.key, label: tab.label, children: <div className="nanji-overview">
      {selectedSections.map((section, index) => <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`} key={`${show(section.title)}-${index}`}>
        <SharedSectionHeader title={<>{show(section.title)}</>} titleAs="h3" /><dl>{list(section.rows).map((row, i) => <SharedKeyValueRow as="div" key={`${show(row.label)}-${i}`} label={<>{show(row.label)}</>} value={<>{show(row.value)}</>} />)}</dl>
      </SharedCard>)}
      {!selectedSections.length && <p className="nanji-empty">当前盘没有这一部分的数据。</p>}
    </div> };
  });
  const verses = record(fendjing.sections);
  return <>
    <main className="horosa-kinastro-board nanji-board" aria-label="鬼谷分定经盘面">
      <header className="nanji-board-heading"><h2>鬼谷分定经</h2><span>{show(result.dateStr)} {show(result.timeStr)}</span></header>
      {!available ? <p role="status" className="nanji-empty">鬼谷分定经原生结果未取数，请重新起盘。</p> : <>
        <dl className="nanji-meta-grid">{[
          ["两头钳", fendjing.twoGanKey], ["年干", fendjing.yearStem], ["时干", fendjing.hourStem],
          ["命格", fendjing.minggeName], ["来源", fendjing.stemOverride ? "手动指定" : "自动换算"], ["组合库", fendjing.dataSize],
        ].map(([label, value]) => <SharedKeyValueRow as="div" key={String(label)} label={<>{label}</>} value={<>{show(value)}</>} />)}</dl>
        <div className="nanji-pillars" aria-label="四柱">{list(result.pillars).map((pillar, index) =>
          <div key={`${show(pillar.key)}-${index}`}><span>{show(pillar.label)}</span><strong>{show(pillar.ganzhi)}</strong></div>)}</div>
        <div className="shusuan-summary-grid">
          <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>判断</>} titleAs="h3" /><p className="fendjing-verse">{show(fendjing.judgment)}</p></SharedCard>
          <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>命格</>} titleAs="h3" /><strong className="shusuan-summary-value">{show(fendjing.minggeName)}</strong><p className="fendjing-verse">{show(fendjing.minggeText)}</p></SharedCard>
          <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>两头取象</>} titleAs="h3" /><strong className="shusuan-summary-value">{show(fendjing.twoGanKey)}</strong><p className="fendjing-verse">{show(fendjing.yearStem)} 年干 · {show(fendjing.hourStem)} 时干</p></SharedCard>
        </div>
        <ShuSuanResultGroup title="六段断语">{sixSections.map(([key, label]) => <article key={key}>
          <strong>{label}</strong><p>{show(verses[key])}</p>
        </article>)}</ShuSuanResultGroup>
      </>}
    </main>
    <ShuSuanInspector className="shusuan-inspector-container nanji-inspector" aria-label="数算信息">
      <header><h2>数算信息</h2><p>鬼谷分定经 · 两头钳与断语</p></header>
      <XQTabs aria-label="鬼谷信息页签" size="small" activeKey={selected} onChange={setActiveTab} items={items} />
    </ShuSuanInspector>
  </>;
}
