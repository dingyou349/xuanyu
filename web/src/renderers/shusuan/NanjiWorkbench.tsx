import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { ShuSuanInspector } from "./ShuSuanInspector";
import React, { useEffect } from "react";
import { XQTabs } from "../../components/xq-ui";
import { saveShusuanSnapshot } from "../../ai/original/shusuan/index";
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
  if (typeof value === "string" && value.trim()) return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return value ? "是" : "否";
  return "未取数";
}


function SectionRows({ section }: { section?: Record<string, any> }) {
  const rows = list(section?.rows);
  if (!section || !rows.length) return <p className="nanji-empty">当前盘没有这一部分的数据。</p>;
  return <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}>
    <SharedSectionHeader title={<>{show(section.title)}</>} titleAs="h3" />
    <dl>{rows.map((row, index) => <SharedKeyValueRow as="div" key={`${show(row.label)}-${index}`} label={<>{show(row.label)}</>} value={<>{show(row.value)}</>} />)}</dl>
  </SharedCard>;
}

export function NanjiWorkbench({ chart, activeTab, setActiveTab }: {
  chart: { kind: string; result?: unknown };
  activeTab: ShuSuanInfoTab;
  setActiveTab: (tab: ShuSuanInfoTab) => void;
}) {
  const result = record(chart.result);
  const nanji = chart.kind === "nanji" ? record(result.nanji) : {};
  const available = Object.keys(nanji).length > 0;
  const snapshot = available && typeof result.snapshot === "string" ? result.snapshot : "";
  useEffect(() => {
    if (snapshot) saveShusuanSnapshot("nanji", () => snapshot);
    else invalidateTechniqueSnapshot("nanji");
  }, [snapshot]);

  const pillars = record(nanji.fourPillars);
  const query = record(nanji.query);
  const divine = record(nanji.divine);
  const queryEntries = list(query.entries);
  const entries = (queryEntries.length ? queryEntries : list(nanji.palaceEntries)).slice(0, 6);
  const dayun = list(nanji.daYun);
  const { sectionsFor: sectionsForTab, tabs } = shusuanReferenceTabs("nanji", chart)!;
  const selected = tabs.some((tab) => tab.key === activeTab) ? activeTab : (tabs[0]?.key || "overview");
  const items = tabs.map((tab) => ({
    key: tab.key, label: tab.label,
    children: tab.key === "overview" && available
      ? <div className="nanji-overview">{sectionsForTab(tab.key).map((section, index) =>
          <SectionRows key={`${section.title}-${index}`} section={section} />)}</div>
      : <SectionRows section={sectionsForTab(tab.key)[0]} />,
  }));

  return <>
    <main className="horosa-kinastro-board nanji-board" aria-label="南极神数盘面">
      <header className="nanji-board-heading">
        <h2>南极神数</h2><span>{show(result.dateStr)} {show(result.timeStr)}</span>
      </header>
      {!available ? <p role="status" className="nanji-empty">当前盘未取得南极神数结果，请重新起盘。</p> : <>
        <dl className="nanji-meta-grid">
          {[
            ["宫部", nanji.palaceSection], ["起盘方式", nanji.modeLabel], ["年干阴阳", pillars.yearYinyang],
            ["条文库", nanji.verseCount], ["查询密码", query.code], ["命中数", query.count],
            ["星图", divine.chart], ["推演宫", divine.palace], ["宿度", divine.degree],
          ].map(([label, value]) => <SharedKeyValueRow as="div" key={String(label)} label={<>{label}</>} value={<>{show(value)}</>} />)}
        </dl>
        <div className="nanji-pillars" aria-label="四柱">
          {[["年柱", pillars.year], ["月柱", pillars.month], ["日柱", pillars.day], ["时柱", pillars.hour]].map(([label, value]) =>
            <div key={String(label)}><span>{label}</span><strong>{show(value)}</strong></div>)}
        </div>
        {nanji.dayPillarNote && <p className="nanji-note">{show(nanji.dayPillarNote)}</p>}
        <ShuSuanResultGroup title={queryEntries.length ? "查询条文" : "宫部条文"}>
          {entries.length ? entries.map((entry, index) => <article key={`${show(entry.section)}-${show(entry.code)}-${index}`}>
            <span>{show(entry.section)} · {show(entry.code)}</span><p className="shusuan-reading-verse">{show(entry.verse)}</p>
            {entry.comment && <p>{show(entry.comment)}</p>}
          </article>) : <p className="nanji-empty">当前盘未取得条文。</p>}
        </ShuSuanResultGroup>
        {dayun.length > 0 && <ShuSuanResultGroup title="大运" kind="period">
          {dayun.map((item, index) => <article key={`${show(item.index)}-${index}`}>
            <span>{show(item.startAge)}–{show(item.endAge)}岁</span><strong>{show(item.ganzhi)}</strong><small>第{show(item.index)}运</small>
          </article>)}
        </ShuSuanResultGroup>}
      </>}
    </main>
    <ShuSuanInspector className="shusuan-inspector-container nanji-inspector" aria-label="数算信息">
      <header><h2>数算信息</h2><p>南极神数 · 宫部与条文</p></header>
      <XQTabs aria-label="南极信息页签" size="small" activeKey={selected} onChange={setActiveTab} items={items} />
    </ShuSuanInspector>
  </>;
}
