import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { FieldSelect } from "../../components/shared";
import { shusuanShowValue } from "../../ai/original/shusuan/index";
import { asRecord, type ShuSuanInfoTab } from "./shusuanConstants";
import "./nanji-workbench.css";
import { shusuanReferenceTabs } from "./shusuanReferenceTabs";
import { ShuSuanResultGroup } from "./ShuSuanResultGroup";
import { buildShusuanInspectorItems, ShuSuanInspectorPane } from "./ShuSuanInspectorPane";
import { ShuSuanCorpusNote, ShuSuanVerseCard } from "./ShuSuanVerseCard";
import { useShuSuanStageControls } from "./ShuSuanKeCalibrationBar";
import { asObjectList, useShusuanDirectSnapshot } from "./shusuanDisplayHelpers";

const show = (value: unknown) => shusuanShowValue(value);
const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"] as const;
const sixSections = [
  ["foundation", "基业"],
  ["siblings", "兄弟"],
  ["conduct", "行藏"],
  ["marriage", "婚姻"],
  ["children", "子息"],
  ["harvest", "收成"],
] as const;

export function FendjingWorkbench({
  chart,
  activeTab,
  setActiveTab,
}: {
  chart: { kind: string; result?: unknown };
  activeTab: ShuSuanInfoTab;
  setActiveTab: (tab: ShuSuanInfoTab) => void;
}) {
  const result = asRecord(chart.result);
  const fendjing = chart.kind === "fendjing" ? asRecord(result.fendjing) : {};
  const available = Object.keys(fendjing).length > 0;
  const snapshot = available && typeof result.snapshot === "string" ? result.snapshot : "";
  useShusuanDirectSnapshot("fendjing", snapshot);

  const stageControls = useShuSuanStageControls();
  const { sectionsFor: sectionsForTab, tabs } = shusuanReferenceTabs("fendjing", chart)!;
  const selected = tabs.some((tab) => tab.key === activeTab) ? activeTab : tabs[0]?.key || "overview";
  const items = buildShusuanInspectorItems(tabs, sectionsForTab);
  const verses = asRecord(fendjing.sections);
  const activeYearStem = stageControls?.fendjingManual ? stageControls.fendjingYearStem : show(fendjing.yearStem);
  const activeHourStem = stageControls?.fendjingManual ? stageControls.fendjingHourStem : show(fendjing.hourStem);

  return (
    <>
      <main className="xuanyu-kinastro-board nanji-board" aria-label="鬼谷分定经盘面">
        <header className="nanji-board-heading">
          <h2>鬼谷分定经</h2>
          <span>
            {show(result.dateStr)} {show(result.timeStr)}
          </span>
        </header>
        {!available ? (
          <p role="status" className="nanji-empty">
            鬼谷分定经暂无排盘结果，请重新起盘。
          </p>
        ) : (
          <>
            <section className="fendjing-medallion-hero" aria-label="两头钳百格印章">
              <div className="fendjing-medallion-seal">
                <strong>{show(fendjing.twoGanKey)}</strong>
                <span>两头钳</span>
              </div>
              <div className="flex min-w-0 flex-col gap-1.5">
                <div className="flex flex-wrap items-baseline gap-2">
                  <h3 className="m-0 font-serif text-lg font-bold tracking-wide text-xy-accent">
                    {show(fendjing.minggeName)}
                  </h3>
                  <span className="text-xs text-xy-text-secondary">
                    {show(fendjing.yearStem)}年干 × {show(fendjing.hourStem)}时干（{fendjing.stemOverride ? "手动试算" : "依生辰自动"}）
                  </span>
                </div>
                <dl className="nanji-meta-grid">
                  {[
                    ["两头钳", fendjing.twoGanKey],
                    ["本命格局", fendjing.minggeName],
                    ["两头取干", `${show(fendjing.yearStem)}年干 · ${show(fendjing.hourStem)}时干（${fendjing.stemOverride ? "手动" : "自动"}）`],
                  ].map(([label, value]) => (
                    <SharedKeyValueRow as="div" key={String(label)} label={<>{label}</>} value={<>{show(value)}</>} />
                  ))}
                </dl>
              </div>
            </section>

            {stageControls ? (
              <section className="fendjing-quick-stems" aria-label="两头钳百格快捷试算">
                <span className="text-xs font-semibold text-xy-text-secondary">百格试算</span>
                <button
                  type="button"
                  className="shusuan-filter-chip"
                  aria-pressed={!stageControls.fendjingManual}
                  disabled={stageControls.calculating}
                  onClick={() => stageControls.onChangeFendjingStems({ manual: false })}
                >
                  按本人四柱
                </button>
                <div className="inline-flex items-center gap-1.5 text-xs text-xy-text-secondary">
                  <span className="shrink-0 whitespace-nowrap">年干</span>
                  <FieldSelect
                    ariaLabel="快捷试算年干"
                    value={STEMS.includes(activeYearStem as (typeof STEMS)[number]) ? activeYearStem : "甲"}
                    disabled={stageControls.calculating}
                    options={STEMS.map((stem) => ({ value: stem, label: stem }))}
                    onChange={(nextYearStem) =>
                      stageControls.onChangeFendjingStems({
                        manual: true,
                        yearStem: nextYearStem,
                        hourStem: STEMS.includes(activeHourStem as (typeof STEMS)[number]) ? activeHourStem : "甲",
                      })
                    }
                  />
                </div>
                <div className="inline-flex items-center gap-1.5 text-xs text-xy-text-secondary">
                  <span className="shrink-0 whitespace-nowrap">时干</span>
                  <FieldSelect
                    ariaLabel="快捷试算时干"
                    value={STEMS.includes(activeHourStem as (typeof STEMS)[number]) ? activeHourStem : "甲"}
                    disabled={stageControls.calculating}
                    options={STEMS.map((stem) => ({ value: stem, label: stem }))}
                    onChange={(nextHourStem) =>
                      stageControls.onChangeFendjingStems({
                        manual: true,
                        yearStem: STEMS.includes(activeYearStem as (typeof STEMS)[number]) ? activeYearStem : "甲",
                        hourStem: nextHourStem,
                      })
                    }
                  />
                </div>
              </section>
            ) : null}

            <div className="nanji-pillars" aria-label="四柱">
              {asObjectList(result.pillars).map((pillar, index) => (
                <div key={`${show(pillar.key)}-${index}`}>
                  <span>{show(pillar.label)}</span>
                  <strong>{show(pillar.ganzhi)}</strong>
                </div>
              ))}
            </div>
            <div className="shusuan-summary-grid shusuan-summary-grid--two">
              <ShuSuanVerseCard
                schoolLabel="鬼谷分定经"
                title="命格总断"
                code={typeof fendjing.twoGanKey === "string" || typeof fendjing.twoGanKey === "number" ? fendjing.twoGanKey : undefined}
                verse={show(fendjing.judgment)}
              />
              <ShuSuanVerseCard
                schoolLabel="鬼谷分定经"
                title={`命格原诗 · ${show(fendjing.minggeName)}`}
                verse={show(fendjing.minggeText)}
              />
            </div>
            <ShuSuanResultGroup title="六部断语">
              {sixSections.map(([key, label]) => (
                <ShuSuanVerseCard
                  key={key}
                  schoolLabel="鬼谷分定经"
                  title={label}
                  verse={show(verses[key])}
                />
              ))}
            </ShuSuanResultGroup>
            <ShuSuanCorpusNote corpusLabel="两头钳百格组合库" corpusCount={fendjing.dataSize} />
          </>
        )}
      </main>
      <ShuSuanInspectorPane
        subtitle="鬼谷分定经 · 两头钳与断语"
        tabsAriaLabel="鬼谷信息页签"
        activeKey={selected}
        onChange={setActiveTab}
        items={items}
      />
    </>
  );
}
