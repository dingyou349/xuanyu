import { useMemo, useState } from "react";
import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { shusuanShowValue } from "../../ai/original/shusuan/index";
import { asRecord, type ShuSuanInfoTab } from "./shusuanConstants";
import "./nanji-workbench.css";
import { shusuanReferenceTabs } from "./shusuanReferenceTabs";
import { buildShusuanInspectorItems, ShuSuanInspectorPane } from "./ShuSuanInspectorPane";
import { ShuSuanCorpusNote, ShuSuanVerseCard } from "./ShuSuanVerseCard";
import { ShuSuanVerseToolbar } from "./ShuSuanVerseToolbar";
import { makeShuSuanBookmarkId, useShuSuanBookmarks } from "./shusuanBookmarks";
import { asObjectList, computeNominalAge, useShusuanDirectSnapshot } from "./shusuanDisplayHelpers";

const record = asRecord;
const list = asObjectList;
const show = (value: unknown) => shusuanShowValue(value);

export function NanjiWorkbench({
  chart,
  activeTab,
  setActiveTab,
}: {
  chart: { kind: string; result?: unknown; params?: unknown };
  activeTab: ShuSuanInfoTab;
  setActiveTab: (tab: ShuSuanInfoTab) => void;
}) {
  const result = record(chart.result);
  const nanji = chart.kind === "nanji" ? record(result.nanji) : {};
  const available = Object.keys(nanji).length > 0;
  const snapshot = available && typeof result.snapshot === "string" ? result.snapshot : "";
  useShusuanDirectSnapshot("nanji", snapshot);

  const { isBookmarked } = useShuSuanBookmarks();
  const [verseQuery, setVerseQuery] = useState("");
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [expanded, setExpanded] = useState(true);

  const pillars = record(nanji.fourPillars);
  const query = record(nanji.query);
  const divine = record(nanji.divine);
  const queryEntries = list(query.entries);
  const palaceEntries = list(nanji.palaceEntries);
  const allEntries = queryEntries.length ? queryEntries : palaceEntries;
  const dayun = list(nanji.daYun);
  const nominalAge = computeNominalAge(String(result.dateStr || record(chart.params).date || ""));

  const filteredEntries = useMemo(() => {
    const q = verseQuery.trim().toLowerCase();
    return allEntries.filter((entry) => {
      if (onlyStarred) {
        const id = makeShuSuanBookmarkId({
          schoolLabel: "南极神数",
          title: show(entry.section),
          code: typeof entry.code === "string" || typeof entry.code === "number" ? entry.code : undefined,
          verse: show(entry.verse),
        });
        if (!isBookmarked(id)) return false;
      }
      if (!q) return true;
      return `${show(entry.section)} ${show(entry.code)} ${show(entry.verse)} ${show(entry.comment)}`
        .toLowerCase()
        .includes(q);
    });
  }, [allEntries, verseQuery, onlyStarred, isBookmarked]);

  const visibleEntries = expanded || verseQuery.trim() || onlyStarred ? filteredEntries : filteredEntries.slice(0, 6);
  const { sectionsFor: sectionsForTab, tabs } = shusuanReferenceTabs("nanji", chart)!;
  const selected = tabs.some((tab) => tab.key === activeTab) ? activeTab : tabs[0]?.key || "overview";
  const items = buildShusuanInspectorItems(tabs, sectionsForTab);
  const groupTitle = queryEntries.length
    ? `查询条文（${queryEntries.length} 条）`
    : `宫部条文（${palaceEntries.length} 条）`;

  return (
    <>
      <main className="xuanyu-kinastro-board nanji-board" aria-label="南极神数盘面">
        <header className="nanji-board-heading">
          <h2>南极神数</h2>
          <span>
            {show(result.dateStr)} {show(result.timeStr)}
          </span>
        </header>
        {!available ? (
          <p role="status" className="nanji-empty">
            当前盘未取得南极神数结果，请重新起盘。
          </p>
        ) : (
          <>
            <dl className="nanji-meta-grid">
              {([
                ["宫部", nanji.palaceSection],
                ["起盘方式", `${show(nanji.modeLabel)} · 年干${show(pillars.yearYinyang)}`],
                ["宫部条文", `${palaceEntries.length} 条`],
                ["密码查询", `${show(query.code)}（命中 ${show(query.count)} 条）`],
                ["星图 · 推演宫", `第${show(divine.chart)}图 · ${show(divine.palace)}宫`],
                ["宿度", divine.degree],
              ] as ReadonlyArray<readonly [string, unknown]>).map(([label, value]) => (
                <SharedKeyValueRow as="div" key={label} label={<>{label}</>} value={<>{show(value)}</>} />
              ))}
            </dl>
            <div className="nanji-pillars" aria-label="四柱">
              {([
                ["年柱", pillars.year],
                ["月柱", pillars.month],
                ["日柱", pillars.day],
                ["时柱", pillars.hour],
              ] as ReadonlyArray<readonly [string, unknown]>).map(([label, value]) => (
                <div key={label}>
                  <span>{label}</span>
                  <strong>{show(value)}</strong>
                </div>
              ))}
            </div>
            {Boolean(nanji.dayPillarNote) && <p className="nanji-note">{show(nanji.dayPillarNote)}</p>}
            <section className="shusuan-result-group" aria-label={groupTitle}>
              <h3 className="shusuan-result-group-title">{groupTitle}</h3>
              {allEntries.length > 0 ? (
                <ShuSuanVerseToolbar
                  schoolLabel="南极神数"
                  query={verseQuery}
                  onQueryChange={setVerseQuery}
                  onlyBookmarked={onlyStarred}
                  onOnlyBookmarkedChange={setOnlyStarred}
                  totalCount={allEntries.length}
                  visibleCount={visibleEntries.length}
                  collapsedLimit={6}
                  expanded={expanded}
                  onToggleExpanded={() => setExpanded((prev) => !prev)}
                  placeholder="搜索宫部、编码或断语关键词…"
                />
              ) : null}
              <div className="shusuan-result-verses">
                {visibleEntries.length ? (
                  visibleEntries.map((entry, index) => (
                    <ShuSuanVerseCard
                      key={`${show(entry.section)}-${show(entry.code)}-${index}`}
                      schoolLabel="南极神数"
                      title={show(entry.section)}
                      code={typeof entry.code === "string" || typeof entry.code === "number" ? entry.code : undefined}
                      verse={show(entry.verse)}
                      comment={entry.comment ? show(entry.comment) : undefined}
                    />
                  ))
                ) : (
                  <p className="nanji-empty">
                    {allEntries.length ? "未找到符合条件的条文，可清空筛选查看全部。" : "当前盘未取得条文。"}
                  </p>
                )}
              </div>
            </section>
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
                        <strong className="tieban-dayun-num">{show(item.ganzhi)}</strong>
                        <span className="tieban-dayun-gz">第{show(item.index)}运</span>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}
            <ShuSuanCorpusNote
              corpusLabel="南极手稿库"
              corpusCount={nanji.verseCount}
              extra={queryEntries.length === 0 ? "当前密码「" + show(query.code) + "」无额外命中，已展示本宫部全量条文" : undefined}
            />
          </>
        )}
      </main>
      <ShuSuanInspectorPane
        subtitle="南极神数 · 宫部与条文"
        tabsAriaLabel="南极信息页签"
        activeKey={selected}
        onChange={setActiveTab}
        items={items}
      />
    </>
  );
}
