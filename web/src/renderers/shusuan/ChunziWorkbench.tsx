import { useMemo, useState } from "react";
import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { shusuanShowValue } from "../../ai/original/shusuan/index";
import { asRecord, type ShuSuanInfoTab } from "./shusuanConstants";
import "./nanji-workbench.css";
import { shusuanReferenceTabs } from "./shusuanReferenceTabs";
import { ShuSuanResultGroup } from "./ShuSuanResultGroup";
import { buildShusuanInspectorItems, ShuSuanInspectorPane } from "./ShuSuanInspectorPane";
import { ShuSuanCorpusNote, ShuSuanVerseCard } from "./ShuSuanVerseCard";
import { ShuSuanKeCalibrationBar, useShuSuanStageControls } from "./ShuSuanKeCalibrationBar";
import { ShuSuanVerseToolbar } from "./ShuSuanVerseToolbar";
import { makeShuSuanBookmarkId, useShuSuanBookmarks } from "./shusuanBookmarks";
import { asObjectList, dedupeShuSuanTokens, useShusuanDirectSnapshot } from "./shusuanDisplayHelpers";

const record = asRecord;
const list = asObjectList;
const CHUNZI_KE_OPTIONS = Array.from({ length: 10 }, (_, i) => `${i + 1}刻`);

function show(value: unknown): string {
  if (typeof value === "boolean") return value ? "是" : "否";
  return shusuanShowValue(value);
}

export function ChunziWorkbench({
  chart,
  activeTab,
  setActiveTab,
}: {
  chart: { kind: string; result?: unknown };
  activeTab: ShuSuanInfoTab;
  setActiveTab: (tab: ShuSuanInfoTab) => void;
}) {
  const result = record(chart.result);
  const chunzi = chart.kind === "chunzi" ? record(result.chunzi) : {};
  const available = Object.keys(chunzi).length > 0;
  const snapshot = available && typeof result.snapshot === "string" ? result.snapshot : "";
  useShusuanDirectSnapshot("chunzi", snapshot);

  const stageControls = useShuSuanStageControls();
  const { isBookmarked } = useShuSuanBookmarks();
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("全部");
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [expanded, setExpanded] = useState(true);

  const analysis = record(chunzi.analysis);
  const family = (value: unknown, fields: Array<[string, string]>) => {
    const source = record(value);
    return (
      fields
        .filter(([key]) => source[key] !== undefined && source[key] !== null)
        .map(([key, label]) => `${label}：${show(source[key])}`)
        .join("；") || "—"
    );
  };
  const { sectionsFor: sectionsForTab, tabs } = shusuanReferenceTabs("chunzi", chart)!;
  const selected = tabs.some((tab) => tab.key === activeTab) ? activeTab : tabs[0]?.key || "overview";
  const items = buildShusuanInspectorItems(tabs, sectionsForTab);
  const allEntries = list(chunzi.verses);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(allEntries.map((entry) => `${show(entry.category)}宿`).filter((v) => v !== "—宿")));
    return unique.length > 1 ? ["全部", ...unique] : [];
  }, [allEntries]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allEntries.filter((entry) => {
      const title = `${show(entry.category)}宿`;
      if (activeCategory !== "全部" && title !== activeCategory) return false;
      if (onlyStarred) {
        const id = makeShuSuanBookmarkId({
          schoolLabel: "蠢子数",
          title,
          code: typeof entry.code === "string" || typeof entry.code === "number" ? entry.code : undefined,
          verse: show(entry.verse),
        });
        if (!isBookmarked(id)) return false;
      }
      if (!q) return true;
      return `${title} ${show(entry.code)} ${show(entry.star)} ${show(entry.branch)} ${show(entry.verse)}`
        .toLowerCase()
        .includes(q);
    });
  }, [allEntries, query, activeCategory, onlyStarred, isBookmarked]);

  const visibleEntries = expanded || query.trim() || onlyStarred || activeCategory !== "全部"
    ? filteredEntries
    : filteredEntries.slice(0, 6);

  const careerSummary = dedupeShuSuanTokens([
    analysis.career,
    analysis.conflicts,
    analysis.flags,
    analysis.longevity == null ? null : `寿元${analysis.longevity}岁`,
  ]);
  const activeKeLabel =
    stageControls && stageControls.chunziKeMode === "manual"
      ? `${stageControls.chunziKe}刻`
      : show(chunzi.keValueLabel) !== "—"
        ? show(chunzi.keValueLabel)
        : stageControls
          ? `${stageControls.chunziKe}刻`
          : "";

  return (
    <>
      <main className="xuanyu-kinastro-board nanji-board" aria-label="蠢子数盘面">
        <header className="nanji-board-heading">
          <h2>蠢子数</h2>
          <span>
            {show(result.dateStr)} {show(result.timeStr)}
          </span>
        </header>
        {!available ? (
          <p role="status" className="nanji-empty">
            当前盘未取得蠢子数结果，请重新起盘。
          </p>
        ) : (
          <>
            {stageControls ? (
              <ShuSuanKeCalibrationBar
                title="蠢子考刻 · 刻数标注"
                options={CHUNZI_KE_OPTIONS}
                value={activeKeLabel}
                onChange={(nextLabel) => {
                  const n = Number(nextLabel.replace(/\D/g, ""));
                  if (Number.isInteger(n) && n >= 1 && n <= 10) stageControls.onChangeChunziKe(n);
                }}
                hint="快速切换刻数标注并对照下方二十八宿缠度与全部诗词候选。"
              />
            ) : null}
            <dl className="nanji-meta-grid">
              {[
                ["命造", chunzi.genderLabel],
                ["刻法 · 刻数", `${show(chunzi.keModeLabel)} · ${show(chunzi.keValueLabel)}`],
                ["月日匹配", chunzi.lunarModeLabel],
                ["农历月日", chunzi.lunarText],
                ["候选代码", Array.isArray(chunzi.codes) ? `${chunzi.codes.length} 码` : null],
                ["显示上限", chunzi.resultLimit == null ? null : `${chunzi.resultLimit} 条`],
              ].map(([label, value]) => (
                <SharedKeyValueRow as="div" key={String(label)} label={<>{label}</>} value={<>{show(value)}</>} />
              ))}
            </dl>
            <div className="nanji-pillars" aria-label="四柱">
              {list(chunzi.pillars).map((pillar, index) => (
                <div key={`${show(pillar.key)}-${index}`}>
                  <span>{show(pillar.label)}</span>
                  <strong>{show(pillar.ganzhi)}</strong>
                </div>
              ))}
            </div>
            <ShuSuanResultGroup title="结构解析" kind="analysis">
              {[
                ["父母", family(analysis.parents, [["father", "父属"], ["mother", "母属"], ["father_first", "父先亡"], ["mother_first", "母先亡"]])],
                ["妻宫", family(analysis.spouse, [["zodiac", "属相"], ["concubine", "侧室"], ["remarriage", "再娶"]])],
                ["子息", family(analysis.children, [["count", "数量"], ["stone_skin", "带石皮"]])],
                ["事业 / 特记", careerSummary],
              ].map(([label, value]) => (
                <article key={label}>
                  <strong>{label}</strong>
                  <p>{show(value)}</p>
                </article>
              ))}
            </ShuSuanResultGroup>
            <section className="shusuan-result-group" aria-label="候选条文">
              <h3 className="shusuan-result-group-title">候选条文（{allEntries.length} 条）</h3>
              {allEntries.length > 0 ? (
                <ShuSuanVerseToolbar
                  schoolLabel="蠢子数"
                  query={query}
                  onQueryChange={setQuery}
                  categories={categories}
                  activeCategory={activeCategory}
                  onCategoryChange={setActiveCategory}
                  onlyBookmarked={onlyStarred}
                  onOnlyBookmarkedChange={setOnlyStarred}
                  totalCount={allEntries.length}
                  visibleCount={visibleEntries.length}
                  collapsedLimit={6}
                  expanded={expanded}
                  onToggleExpanded={() => setExpanded((prev) => !prev)}
                  placeholder="搜索宿名、代码、星度或诗句关键词…"
                />
              ) : null}
              <div className="shusuan-result-verses">
                {visibleEntries.length ? (
                  visibleEntries.map((entry, index) => (
                    <ShuSuanVerseCard
                      key={`${show(entry.code)}-${index}`}
                      schoolLabel="蠢子数"
                      title={`${show(entry.category)}宿`}
                      code={typeof entry.code === "string" || typeof entry.code === "number" ? entry.code : undefined}
                      meta={[entry.star, entry.degree == null ? null : `${entry.degree}度`, entry.branch]
                        .map(show)
                        .filter((s) => s !== "—")
                        .join(" · ")}
                      verse={show(entry.verse)}
                    />
                  ))
                ) : (
                  <p className="nanji-empty">
                    {allEntries.length
                      ? "未找到符合条件的候选条文，可清空筛选条件查看全部。"
                      : "当前盘未命中候选条文，可改用手动代码、宿名或关键词检索补查。"}
                  </p>
                )}
              </div>
            </section>
            <ShuSuanCorpusNote corpusLabel="蠢子诗词库" corpusCount={chunzi.verseCount} />
          </>
        )}
      </main>
      <ShuSuanInspectorPane
        subtitle="蠢子数 · 宿度与诗词候选"
        tabsAriaLabel="蠢子数信息页签"
        activeKey={selected}
        onChange={setActiveTab}
        items={items}
      />
    </>
  );
}
