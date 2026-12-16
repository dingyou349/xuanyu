import { useMemo, useState } from "react";
import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { shusuanShowValue } from "../../ai/original/shusuan/index";
import { asRecord, type ShuSuanInfoTab } from "./shusuanConstants";
import "./nanji-workbench.css";
import { shusuanReferenceTabs } from "./shusuanReferenceTabs";
import { buildShusuanInspectorItems, ShuSuanInspectorPane } from "./ShuSuanInspectorPane";
import { ShuSuanCorpusNote, ShuSuanVerseCard } from "./ShuSuanVerseCard";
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
        <header className="nanji-board-heading">
          <h2>北极神数</h2>
          <span>
            {show(result.dateStr)} {show(result.timeStr)}
          </span>
        </header>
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
            <dl className="nanji-meta-grid">
              {([
                ["年干支 · 生肖", `${show(beiji.yearStem)}${show(beiji.yearBranch)}（属${show(beiji.yearShengxiao)}）`],
                ["时辰 · 刻分", `${beiji.hourBranch ? `${beiji.hourBranch}时` : "—"} · ${show(beiji.keValue)}（${show(beiji.keLabel)}）`],
                ["刻法口径", beiji.keMode === "manual" ? `${show(beiji.keModeLabel)}（自动刻：${show(beiji.autoKeLabel)}）` : beiji.keModeLabel],
              ] as ReadonlyArray<readonly [string, unknown]>).map(([label, value]) => (
                <SharedKeyValueRow as="div" key={label} label={<>{label}</>} value={<>{show(value)}</>} />
              ))}
            </dl>
            <div className="nanji-pillars" aria-label="年时">
              {([
                ["年干", beiji.yearStem],
                ["年支", beiji.yearBranch],
                ["时辰", beiji.hourBranch ? `${beiji.hourBranch}时` : null],
                ["刻分", beiji.keLabel],
              ] as ReadonlyArray<readonly [string, unknown]>).map(([label, value]) => (
                <div key={label}>
                  <span>{label}</span>
                  <strong>{show(value)}</strong>
                </div>
              ))}
            </div>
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
