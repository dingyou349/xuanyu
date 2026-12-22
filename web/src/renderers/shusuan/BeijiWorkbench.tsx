import { useMemo, useState } from "react";
import { shusuanShowValue } from "../../ai/original/shusuan/index";
import { asRecord, type ShuSuanInfoTab } from "./shusuanConstants";
import "./nanji-workbench.css";
import { shusuanReferenceTabs } from "./shusuanReferenceTabs";
import { buildShusuanInspectorItems, ShuSuanInspectorPane } from "./ShuSuanInspectorPane";
import { ShuSuanCorpusNote, ShuSuanVerseCard } from "./ShuSuanVerseCard";
import { ShuSuanEditorialMasthead } from "./ShuSuanEditorialMasthead";
import { ShuSuanKeCalibrationBar, useShuSuanStageControls } from "./ShuSuanKeCalibrationBar";
import { ShuSuanVerseToolbar } from "./ShuSuanVerseToolbar";
import { makeShuSuanBookmarkId, useShuSuanBookmarks } from "./shusuanBookmarks";
import { asObjectList, computeNominalAge, useShusuanDirectSnapshot } from "./shusuanDisplayHelpers";

const show = (value: unknown) => shusuanShowValue(value);
const BEIJI_KE_LABELS = ["初一刻", "初二刻", "初三刻", "初四刻", "正一刻", "正二刻", "正三刻", "正四刻"] as const;

export function BeijiWorkbench({
  chart,
  activeTab,
  setActiveTab,
}: {
  chart: { kind: string; result?: unknown; params?: unknown };
  activeTab: ShuSuanInfoTab;
  setActiveTab: (tab: ShuSuanInfoTab) => void;
}) {
  const result = asRecord(chart.result);
  const beiji = chart.kind === "beiji" ? asRecord(result.beiji) : {};
  const available = Object.keys(beiji).length > 0;
  const snapshot = available && typeof result.snapshot === "string" ? result.snapshot : "";
  useShusuanDirectSnapshot("beiji", snapshot);

  const stageControls = useShuSuanStageControls();
  const { isBookmarked } = useShuSuanBookmarks();
  const [query, setQuery] = useState("");
  const [onlyStarred, setOnlyStarred] = useState(false);

  const { sectionsFor: sectionsForTab, tabs } = shusuanReferenceTabs("beiji", chart)!;
  const selected = tabs.some((tab) => tab.key === activeTab) ? activeTab : tabs[0]?.key || "overview";
  const entries = asObjectList(beiji.queries);
  const dayun = asObjectList(beiji.dayun);
  const nominalAge = computeNominalAge(String(result.dateStr || asRecord(chart.params).date || ""));
  const currentKeLabel =
    BEIJI_KE_LABELS[(Number(beiji.keValue) || stageControls?.beijiKe || 1) - 1] ?? show(beiji.keLabel);

  const visibleEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) => {
      const title = `${show(entry.label)}${entry.surname ? ` · 姓${show(entry.surname)}` : ""}`;
      if (onlyStarred) {
        const id = makeShuSuanBookmarkId({
          schoolLabel: "北极神数",
          title,
          code: typeof entry.code === "string" || typeof entry.code === "number" ? entry.code : undefined,
          verse: show(entry.verse),
        });
        if (!isBookmarked(id)) return false;
      }
      if (!q) return true;
      return `${title} ${show(entry.code)} ${show(entry.palaceName)} ${show(entry.verse)}`.toLowerCase().includes(q);
    });
  }, [entries, query, onlyStarred, isBookmarked]);

  const items = buildShusuanInspectorItems(tabs, sectionsForTab);

  return (
    <>
      <main className="xuanyu-kinastro-board nanji-board" aria-label="北极神数盘面">
        <ShuSuanEditorialMasthead
          title="北极神数"
          badge={available ? (beiji.keMode === "manual" ? `${show(beiji.keModeLabel)}（自动：${show(beiji.autoKeLabel)}）` : show(beiji.keModeLabel)) : undefined}
          timestamp={`${show(result.dateStr)} ${show(result.timeStr)}`}
          pillarsAriaLabel="年时"
          pillars={
            available
              ? [
                  { label: "年干", value: show(beiji.yearStem) },
                  { label: "年支", value: show(beiji.yearBranch) },
                  { label: "时辰", value: beiji.hourBranch ? `${beiji.hourBranch}时` : "—" },
                  { label: "刻分", value: show(beiji.keLabel) },
                ]
              : undefined
          }
          metrics={
            available
              ? [
                  { label: "年干支 · 生肖", value: `${show(beiji.yearStem)}${show(beiji.yearBranch)}（属${show(beiji.yearShengxiao)}）`, accent: true },
                  { label: "时辰 · 刻分", value: `${beiji.hourBranch ? `${beiji.hourBranch}时` : "—"} · ${show(beiji.keValue)}（${show(beiji.keLabel)}）` },
                  { label: "九项条文", value: `${entries.length} 项` },
                ]
              : undefined
          }
        />
        {!available ? (
          <p role="status" className="nanji-empty">
            当前盘未取得北极神数结果，请重新起盘。
          </p>
        ) : (
          <>
            {stageControls ? (
              <ShuSuanKeCalibrationBar
                title="北极考刻 · 八刻分断"
                options={BEIJI_KE_LABELS}
                value={currentKeLabel}
                onChange={(nextLabel) => {
                  const idx = BEIJI_KE_LABELS.indexOf(nextLabel as (typeof BEIJI_KE_LABELS)[number]);
                  if (idx >= 0) stageControls.onChangeBeijiKe(idx + 1);
                }}
                hint="切换初一至正四刻立即重算九项主题条文，便于按父母、兄弟与财官核对准刻。"
              />
            ) : null}
            {entries.length > 0 && (
              <section className="shusuan-result-group" aria-label="九项条文">
                <h3 className="shusuan-result-group-title">九项条文（{entries.length} 项）</h3>
                <ShuSuanVerseToolbar
                  schoolLabel="北极神数"
                  query={query}
                  onQueryChange={setQuery}
                  onlyBookmarked={onlyStarred}
                  onOnlyBookmarkedChange={setOnlyStarred}
                  totalCount={entries.length}
                  visibleCount={visibleEntries.length}
                  placeholder="搜索主题、条文码、宫位或诗句…"
                />
                <div className="shusuan-result-verses">
                  {visibleEntries.length > 0 ? (
                    visibleEntries.map((entry, index) => (
                      <ShuSuanVerseCard
                        key={`${show(entry.code)}-${index}`}
                        schoolLabel="北极神数"
                        title={`${show(entry.label)}${entry.surname ? ` · 姓${show(entry.surname)}` : ""}`}
                        code={typeof entry.code === "string" || typeof entry.code === "number" ? entry.code : undefined}
                        meta={entry.palaceName ? `${show(entry.palaceName)}宫` : undefined}
                        verse={show(entry.verse)}
                      />
                    ))
                  ) : (
                    <p className="nanji-empty">未找到匹配的条文，可清空筛选条件查看全部九项。</p>
                  )}
                </div>
              </section>
            )}
            {dayun.length > 0 && (
              <section className="shusuan-result-group" aria-label="大运">
                <h3 className="shusuan-result-group-title">大运</h3>
                <div className="tieban-dayun-grid">
                  {dayun.map((item, index) => {
                    const isCurrent = nominalAge != null && nominalAge >= Number(item.startAge) && nominalAge <= Number(item.endAge);
                    return (
                      <article
                        key={`${show(item.index)}-${index}`}
                        className="tieban-dayun-card"
                        data-current={isCurrent ? "true" : undefined}
                      >
                        <div className="tieban-dayun-age">
                          <span>{show(item.startAge)}–{show(item.endAge)}岁</span>
                          {isCurrent ? <em className="shusuan-current-age-badge">当运</em> : null}
                        </div>
                        <strong className="tieban-dayun-num">{show(item.stemBranch)}</strong>
                        <span className="tieban-dayun-gz">
                          {show(item.code)} · {show(item.direction)}行
                        </span>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}
            <ShuSuanCorpusNote corpusLabel="北极条文库" corpusCount={beiji.verseCount} />
          </>
        )}
      </main>
      <ShuSuanInspectorPane
        subtitle="北极神数 · 刻分与条文"
        tabsAriaLabel="北极信息页签"
        activeKey={selected}
        onChange={setActiveTab}
        items={items}
      />
    </>
  );
}
