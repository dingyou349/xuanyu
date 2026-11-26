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

function record(value: unknown): Record<string, any> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};
}
function list(value: unknown): Record<string, any>[] {
  return Array.isArray(value) ? value.filter((item) => item && typeof item === "object" && !Array.isArray(item)) : [];
}
function show(value: unknown): string {
  if (typeof value === "boolean") return value ? "是" : "否";
  return shusuanShowValue(value);
}

function Sections({ sections }: { sections: Record<string, any>[] }) {
  if (!sections.length) return <p className="nanji-empty">当前盘没有这一部分的数据。</p>;
  return <div className="nanji-overview">{sections.map((section, index) => <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`} key={`${show(section.title)}-${index}`}>
    <SharedSectionHeader title={<>{show(section.title)}</>} titleAs="h3" /><dl>{list(section.rows).map((row, i) => <SharedKeyValueRow as="div" key={`${show(row.label)}-${i}`} label={<>{show(row.label)}</>} value={<>{show(row.value)}</>} />)}</dl>
  </SharedCard>)}</div>;
}


export function ChunziWorkbench({ chart, activeTab, setActiveTab }: {
  chart: { kind: string; result?: unknown }; activeTab: ShuSuanInfoTab; setActiveTab: (tab: ShuSuanInfoTab) => void;
}) {
  const result = record(chart.result);
  const chunzi = chart.kind === "chunzi" ? record(result.chunzi) : {};
  const available = Object.keys(chunzi).length > 0;
  const snapshot = available && typeof result.snapshot === "string" ? result.snapshot : "";
  useEffect(() => {
    if (snapshot) saveShusuanSnapshot("chunzi", () => snapshot);
    else invalidateTechniqueSnapshot("chunzi");
  }, [snapshot]);
  const analysis = record(chunzi.analysis);
  const family = (value: unknown, fields: Array<[string, string]>) => {
    const source = record(value);
    return fields.filter(([key]) => source[key] !== undefined && source[key] !== null)
      .map(([key, label]) => `${label}：${show(source[key])}`).join("；") || "—";
  };
  const { sectionsFor: sectionsForTab, tabs } = shusuanReferenceTabs("chunzi", chart)!;
  const selected = tabs.some((tab) => tab.key === activeTab) ? activeTab : (tabs[0]?.key || "overview");
  const items = tabs.map((tab) => ({ key: tab.key, label: tab.label,
    children: <Sections sections={sectionsForTab(tab.key)} /> }));
  const entries = list(chunzi.verses).slice(0, 6);
  return <>
    <main className="horosa-kinastro-board nanji-board" aria-label="蠢子数盘面">
      <header className="nanji-board-heading"><h2>蠢子数</h2><span>{show(result.dateStr)} {show(result.timeStr)}</span></header>
      {!available ? <p role="status" className="nanji-empty">当前盘未取得蠢子数结果，请重新起盘。</p> : <>
        <dl className="nanji-meta-grid">{[
          ["命造", chunzi.genderLabel], ["刻法", chunzi.keModeLabel], ["刻数", chunzi.keValueLabel],
          ["月日匹配", chunzi.lunarModeLabel], ["农历月日", chunzi.lunarText],
          ["候选代码", Array.isArray(chunzi.codes) ? chunzi.codes.length : null],
          ["显示数量", chunzi.resultLimit == null ? null : `${chunzi.resultLimit}条`], ["条文库", chunzi.verseCount],
        ].map(([label, value]) => <SharedKeyValueRow as="div" key={String(label)} label={<>{label}</>} value={<>{show(value)}</>} />)}</dl>
        <div className="nanji-pillars" aria-label="四柱">{list(chunzi.pillars).map((pillar, index) =>
          <div key={`${show(pillar.key)}-${index}`}><span>{show(pillar.label)}</span><strong>{show(pillar.ganzhi)}</strong></div>)}</div>
        <ShuSuanResultGroup title="结构解析" kind="analysis">{[
          ["父母", family(analysis.parents, [["father","父属"],["mother","母属"],["father_first","父先亡"],["mother_first","母先亡"]])],
          ["妻宫", family(analysis.spouse, [["zodiac","属相"],["concubine","侧室"],["remarriage","再娶"]])],
          ["子息", family(analysis.children, [["count","数量"],["stone_skin","带石皮"]])],
          ["事业 / 特记", [analysis.career, analysis.conflicts, analysis.flags, analysis.longevity == null ? null : `寿元${analysis.longevity}岁`].map(show).filter((s) => s !== "—").join("、") || "—"],
        ].map(([label, value]) => <article key={label}><strong>{label}</strong><p>{show(value)}</p></article>)}</ShuSuanResultGroup>
        <ShuSuanResultGroup title="候选条文">{entries.length ? entries.map((entry, index) =>
          <article key={`${show(entry.code)}-${index}`}><span>{show(entry.code)} · {show(entry.category)}宿</span>
            <strong>{[entry.star, entry.degree == null ? null : `${entry.degree}度`, entry.branch].map(show).filter((s) => s !== "—").join(" · ") || "—"}</strong>
            <p>{show(entry.verse)}</p></article>) : <p className="nanji-empty">当前盘未命中候选条文，可改用手动代码、宿名或关键词检索补查。</p>}</ShuSuanResultGroup>
      </>}
    </main>
    <ShuSuanInspector className="shusuan-inspector-container nanji-inspector" aria-label="数算信息">
      <header><h2>数算信息</h2><p>蠢子数 · 宿度与诗词候选</p></header>
      <XQTabs aria-label="蠢子数信息页签" size="small" activeKey={selected} onChange={setActiveTab} items={items} />
    </ShuSuanInspector>
  </>;
}
