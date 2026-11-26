import React, { useEffect } from "react";
import { Card } from "../../components/ui/card";
import { SectionHeader } from "../../components/shared/SectionHeader";
import { KeyValueRow } from "../../components/shared/KeyValueRow";
import { XQTabs } from "../../components/xq-ui";
import { saveShusuanSnapshot, shusuanShowValue } from "../../ai/original/shusuan/index";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { ShuSuanInspector } from "./ShuSuanInspector";
import { asRecord, TECHNIQUE_CONFIG, type ShuSuanBoardProps, type ShuSuanInfoTab } from "./shusuanConstants";
import "./NanjiWorkbench.css";
import { shusuanReferenceTabs } from "./shusuanReferenceTabs";
import { ShuSuanResultGroup } from "./ShuSuanResultGroup";

const list = (v: unknown): Record<string, any>[] => Array.isArray(v) ? v.filter(x => x && typeof x === "object") : [];
const show = shusuanShowValue;
export function MainNumerologyWorkbench({ kind, chart, activeTab, setActiveTab, framework, frameworkSnapshot = "" }: {
  kind: "shaozi" | "tieban"; chart: ShuSuanBoardProps["chart"]; activeTab: ShuSuanInfoTab;
  setActiveTab: (tab: ShuSuanInfoTab) => void; framework?: React.ReactNode; frameworkSnapshot?: string;
}) {
  const result = asRecord(chart.result);
  const available = (chart.kind === kind || (kind === "shaozi" && chart.kind === "shusuan")) && Object.keys(asRecord(result[kind])).length > 0;
  const pan = available ? asRecord(result[kind]) : {};
  const { sections, sectionsFor: sectionsForTab, tabs } = shusuanReferenceTabs(kind, chart)!;
  const snapshot = available && typeof result.snapshot === "string" ? [result.snapshot, frameworkSnapshot].filter(Boolean).join("\n\n") : "";
  useEffect(() => {
    if (!snapshot) { invalidateTechniqueSnapshot(kind); return; }
    saveShusuanSnapshot(kind, () => snapshot);
    return registerAiSnapshot(kind + ".main", () => ({id: kind + ".main", title: TECHNIQUE_CONFIG[kind].techniqueLabel, text: snapshot}));
  }, [kind, snapshot]);
  const cards = (items: Record<string, any>[]) => items.map((section, index) => <Card as="section" size="sm" className="nanji-info-card" key={String(section.title) + index}>
    <SectionHeader title={show(section.title)} titleAs="h3" /><dl>{list(section.rows).map((row, i) => <KeyValueRow as="div" key={i} label={show(row.label)} value={show(row.value)} />)}</dl>
  </Card>);
  const cfg = TECHNIQUE_CONFIG[kind];
  const selected = tabs.some(t => t.key === activeTab) ? activeTab : tabs[0]?.key || "overview";
  const full = asRecord(result.full);
  const key = asRecord(full.key);
  const sectionRows = (title: string) => list(sections.find(section => section.title === title)?.rows);
  const sectionValue = (title: string, label: string) => sectionRows(title).find(row => row.label === label)?.value;
  const shaoziVerse = pan.tiaowenText || sectionValue("条文", "基础条文");
  const keyMeaning = key["說明"] || sectionValue("64钥匙", "说明");
  const keyNote = key["特殊事項"] || sectionValue("64钥匙", "特殊事项");
  const suanpan = pan.method === "suanpan";
  const coreTitle = suanpan ? "算盘定部" : "命身刻分";
  const core = sectionRows(coreTitle);
  const coreValue = (label: string) => core.find(row => row.label === label)?.value;
  const verse = suanpan ? sectionValue("条文", "条文") : sectionValue("条文", "足本条文") || sectionValue("条文", "主条文");
  const dayun = sectionRows("大运").slice(0, 3);
  const firstDayunVerse = show(dayun[0]?.value).split("｜").slice(1).join("｜");
  const palaces = sectionRows("十二宫条文").slice(0, 6);
  const tiebanMeta = suanpan ? [
    ["算盘总数", coreValue("算盘总数")], ["条文编号", sectionValue("条文", "条文编号")],
    ["五部", coreValue("五部")], ["纳音", coreValue("纳音")], ["岁君加数", coreValue("岁君加数")],
  ] : [
    ["铁板号码", sectionValue("神数号码", "铁板号码")], ["坤集条文号", sectionValue("神数号码", "坤集条文号")],
    ["命宫", coreValue("命宫")], ["身宫", coreValue("身宫")],
    ["刻分", core.length ? [asRecord(pan.kunji).ke_label ?? coreValue("刻"), coreValue("分")].map(show).join(" / ") : undefined],
  ];
  const meta = kind === "shaozi" ? [["条文号", pan.tiaowenId], ["集", pan.collection], ["卦名", pan.guaName],
    ["基础数", full.base_number], ["钥匙", key["名稱"]], ["刻数", result.ke]] : [["算法", pan.methodLabel],
    ...tiebanMeta.filter(([, value]) => value != null),
    ...(core.length ? [] : [["起运年龄", result.startAge], ["大运步数", result.dayunSteps]]),
  ];
  const tiebanDetails = sections.filter(section => !["起盘", "四柱", "条文库"].includes(section.title));
  return <>
    <main className="horosa-kinastro-board nanji-board main-numerology-board" aria-label={cfg.techniqueLabel + "盘面"}>
      <header className="nanji-board-heading"><h2>{cfg.techniqueLabel}</h2><span>{show(result.dateStr)} {show(result.timeStr)}</span></header>
      {!available ? <p role="status" className="nanji-empty">{cfg.techniqueLabel}原生结果未取数，请重新起盘。</p> : <>
        <dl className="nanji-meta-grid">{meta.map(([label,value]) => <KeyValueRow as="div" key={label} label={label} value={show(value)} />)}</dl>
        <div className="nanji-pillars" aria-label="四柱">{list(result.pillars).map((p,i) => <div key={i}><span>{show(p.label)}</span><strong>{show(p.ganzhi)}</strong></div>)}</div>
        {kind === "shaozi" ? <div className="shusuan-summary-grid">
          <Card as="section" size="sm" className="nanji-info-card">
            <SectionHeader title="四位起数" titleAs="h3" />
            <strong className="shusuan-summary-value">{[pan.yearDigit, pan.monthDigit, pan.dayDigit, pan.hourDigit].map(show).join(" / ")}</strong>
            {pan.note && <p className="fendjing-verse">{show(pan.note)}</p>}
          </Card>
          {shaoziVerse && <Card as="section" size="sm" className="nanji-info-card">
            <SectionHeader title="条文" titleAs="h3" /><p className="fendjing-verse">{show(shaoziVerse)}</p>
          </Card>}
          {(keyMeaning || keyNote) && <Card as="section" size="sm" className="nanji-info-card">
            <SectionHeader title="64钥匙" titleAs="h3" />
            {keyMeaning && <p className="fendjing-verse">{show(keyMeaning)}</p>}
            {keyNote && <p className="shusuan-result-subtitle">{show(keyNote)}</p>}
          </Card>}
        </div> : <>
          <div className="shusuan-summary-grid">
            {core.length > 0 && <Card as="section" size="sm" className="nanji-info-card">
              <SectionHeader title={suanpan ? "算盘结构" : coreTitle} titleAs="h3" />
              <strong className="shusuan-summary-value">{(suanpan ? ["天干合计", "地支合计", "岁君加数"] : ["命宫", "身宫", "五行局"])
                .map(label => show(coreValue(label))).join(suanpan ? " + " : " / ")}</strong>
              {suanpan ? <p className="fendjing-verse">{show(sectionValue("条文", "备注"))}</p>
                : <p className="fendjing-verse">河洛数 {show(coreValue("河洛数"))} · 扣入 {show(sectionValue("神数号码", "扣入天干"))}</p>}
            </Card>}
            {verse && <Card as="section" size="sm" className="nanji-info-card">
              <SectionHeader title="条文" titleAs="h3" /><p className="fendjing-verse">{show(verse)}</p>
            </Card>}
            {dayun.length > 0 && <Card as="section" size="sm" className="nanji-info-card">
              <SectionHeader title="大运" titleAs="h3" />
              <strong className="shusuan-summary-value">{dayun.map(row => show(row.label)).join(" / ")}</strong>
              {firstDayunVerse && <p className="fendjing-verse">{firstDayunVerse}</p>}
            </Card>}
          </div>
          {palaces.length > 0 && <ShuSuanResultGroup title="宫位条文">
            {palaces.map(row => {
              const [branch, number, ...reading] = show(row.value).split("｜");
              return <article key={row.label}>
                <span>{show(row.label)}{number && branch ? ` · ${branch}` : ""}</span>
                {number && <strong className="shusuan-summary-value">{number}</strong>}
                <p>{number ? reading.join("｜") : branch}</p>
              </article>;
            })}
          </ShuSuanResultGroup>}
          {tiebanDetails.length > 0 && <details className="shusuan-result-details">
            <summary>完整排盘明细</summary><div className="nanji-overview">{cards(tiebanDetails)}</div>
          </details>}
        </>}
      </>}
      {framework}
    </main>
    <ShuSuanInspector className="shusuan-inspector-container nanji-inspector" aria-label="数算信息">
      <header><h2>数算信息</h2><p>{cfg.techniqueLabel}</p></header>
      <XQTabs aria-label={cfg.techniqueLabel + "信息页签"} size="small" activeKey={selected} onChange={setActiveTab} items={tabs.map(tab => ({key:tab.key,label:tab.label,children:
        <div className="nanji-overview">{tab.key === "framework" ? <pre className="fendjing-verse">{frameworkSnapshot || "框架未取数。"}</pre> : cards(sectionsForTab(tab.key))}
          {!available && tab.key !== "framework" && <p className="nanji-empty">当前盘尚未取数。</p>}
        </div>}))} />
    </ShuSuanInspector>
  </>;
}
export function ShaoziWorkbench(props: Omit<React.ComponentProps<typeof MainNumerologyWorkbench>, "kind">) {
  return <MainNumerologyWorkbench kind="shaozi" {...props} />;
}
