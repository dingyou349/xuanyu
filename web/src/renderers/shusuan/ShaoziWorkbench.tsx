import React, { useEffect, useMemo, useState } from "react";
import { Card } from "../../components/ui/card";
import { SectionHeader } from "../../components/shared/SectionHeader";
import { saveShusuanSnapshot, shusuanShowValue } from "../../ai/original/shusuan/index";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { asRecord, TECHNIQUE_CONFIG, type ShuSuanBoardProps, type ShuSuanInfoTab } from "./shusuanConstants";
import "./nanji-workbench.css";
import { shusuanReferenceTabs } from "./shusuanReferenceTabs";
import { ShuSuanInspectorPane, ShuSuanSectionCard } from "./ShuSuanInspectorPane";
import { ShuSuanCorpusNote, ShuSuanVerseCard } from "./ShuSuanVerseCard";
import { ShuSuanKeCalibrationBar } from "./ShuSuanKeCalibrationBar";
import { ShuSuanVerseToolbar } from "./ShuSuanVerseToolbar";
import { ShuSuanEditorialMasthead } from "./ShuSuanEditorialMasthead";
import { makeShuSuanBookmarkId, useShuSuanBookmarks } from "./shusuanBookmarks";
import { asObjectList, computeNominalAge } from "./shusuanDisplayHelpers";

const list = asObjectList;
const show = shusuanShowValue;

export function MainNumerologyWorkbench({
  kind,
  chart,
  activeTab,
  setActiveTab,
  framework,
  frameworkSnapshot = "",
  viewMode = "pro",
}: {
  kind: "shaozi" | "tieban";
  chart: ShuSuanBoardProps["chart"];
  activeTab: ShuSuanInfoTab;
  setActiveTab: (tab: ShuSuanInfoTab) => void;
  framework?: React.ReactNode;
  frameworkSnapshot?: string;
  viewMode?: "plain" | "pro";
}) {
  const result = asRecord(chart.result);
  const available = (chart.kind === kind || (kind === "shaozi" && chart.kind === "shusuan")) && Object.keys(asRecord(result[kind])).length > 0;
  const pan = available ? asRecord(result[kind]) : {};
  const { sections, sectionsFor: sectionsForTab, tabs } = shusuanReferenceTabs(kind, chart)!;
  const [selectedPalace, setSelectedPalace] = useState<string | null>(null);
  const [palaceQuery, setPalaceQuery] = useState("");
  const [palaceOnlyStarred, setPalaceOnlyStarred] = useState(false);
  const [palacesExpanded, setPalacesExpanded] = useState(true);
  const { isBookmarked } = useShuSuanBookmarks();
  const snapshot = available && typeof result.snapshot === "string" ? [result.snapshot, frameworkSnapshot].filter(Boolean).join("\n\n") : "";
  useEffect(() => {
    if (!snapshot) {
      invalidateTechniqueSnapshot(kind);
      return;
    }
    saveShusuanSnapshot(kind, () => snapshot);
    return registerAiSnapshot(kind + ".main", () => ({ id: kind + ".main", title: TECHNIQUE_CONFIG[kind].techniqueLabel, text: snapshot }));
  }, [kind, snapshot]);

  const cards = (items: Record<string, unknown>[]) =>
    items.map((section, index) => <ShuSuanSectionCard key={`${String(section.title)}-${index}`} section={section} />);

  const cfg = TECHNIQUE_CONFIG[kind];
  const selected = tabs.some((t) => t.key === activeTab) ? activeTab : tabs[0]?.key || "overview";
  const full = asRecord(result.full);
  const key = asRecord(full.key);
  const sectionRows = (title: string) => list(sections.find((section) => section.title === title)?.rows);
  const sectionValue = (title: string, label: string) => sectionRows(title).find((row) => row.label === label)?.value;
  const shaoziVerse = pan.tiaowenText || sectionValue("条文", "基础条文");
  const keyMeaning = key["說明"] || sectionValue("64钥匙", "说明");
  const keyNote = key["特殊事項"] || sectionValue("64钥匙", "特殊事项");
  const suanpan = pan.method === "suanpan";
  const coreTitle = suanpan ? "算盘定部" : "命身刻分";
  const core = sectionRows(coreTitle);
  const coreValue = (label: string) => core.find((row) => row.label === label)?.value;
  const verse = suanpan ? sectionValue("条文", "条文") : sectionValue("条文", "足本条文") || sectionValue("条文", "主条文");
  const dayunAll = sectionRows("大运");
  const allPalaces = sectionRows("十二宫条文");
  const filteredPalaces = useMemo(() => {
    const q = palaceQuery.trim().toLowerCase();
    return allPalaces.filter((row) => {
      const palaceName = show(row.label);
      const raw = show(row.value);
      const [branch, number, ...reading] = raw.split("｜");
      const title = number && branch ? `${palaceName} · ${branch}` : palaceName;
      const verseText = number ? reading.join("｜") : branch;
      if (palaceOnlyStarred) {
        const id = makeShuSuanBookmarkId({ schoolLabel: "铁板神数", title, code: number || undefined, verse: verseText });
        if (!isBookmarked(id)) return false;
      }
      if (!q) return true;
      return `${palaceName} ${raw}`.toLowerCase().includes(q);
    });
  }, [allPalaces, palaceQuery, palaceOnlyStarred, isBookmarked]);
  const visiblePalaces = palacesExpanded || palaceQuery.trim() || palaceOnlyStarred ? filteredPalaces : filteredPalaces.slice(0, 6);
  const corpusCount = sectionValue("条文库", "条文总数");
  const nominalAge = computeNominalAge(String(result.dateStr || asRecord(chart.params).date || ""));

  const tiebanMeta: Array<readonly [string, unknown]> = suanpan
    ? [
        ["算盘总数", coreValue("算盘总数")],
        ["条文编号", sectionValue("条文", "条文编号")],
        ["五部", coreValue("五部")],
        ["纳音", coreValue("纳音")],
        ["岁君加数", coreValue("岁君加数")],
      ]
    : [
        ["铁板号码", sectionValue("神数号码", "铁板号码")],
        ["坤集条文号", sectionValue("神数号码", "坤集条文号")],
        ["命宫", coreValue("命宫")],
        ["身宫", coreValue("身宫")],
        ["刻分", core.length ? [asRecord(pan.kunji).ke_label ?? coreValue("刻"), coreValue("分")].map(show).join(" / ") : undefined],
      ];

  const meta: Array<readonly [string, unknown]> =
    kind === "shaozi"
      ? [
          ["条文号", pan.tiaowenId],
          ["集别", pan.collection],
          ["卦名", pan.guaName],
          ["基础数", full.base_number],
          ["六十四钥匙", key["名稱"]],
          ["刻数", result.ke],
        ]
      : [
          ["算法", pan.methodLabel],
          ...tiebanMeta.filter(([, value]) => value != null),
          ...(core.length ? [] : ([["起运年龄", result.startAge], ["大运步数", result.dayunSteps]] as Array<readonly [string, unknown]>)),
        ];

  const tiebanDetails = sections.filter((section) => !["起盘", "四柱", "条文库"].includes(section.title));
  const rawMainVerseCode = kind === "shaozi" ? pan.tiaowenId : suanpan ? sectionValue("条文", "条文编号") : sectionValue("神数号码", "坤集条文号") ?? sectionValue("神数号码", "铁板号码");
  const mainVerseCode = typeof rawMainVerseCode === "string" || typeof rawMainVerseCode === "number" ? rawMainVerseCode : undefined;
  const mastheadPillars = available
    ? list(result.pillars).map((p) => ({ label: show(p.label), value: show(p.ganzhi) }))
    : undefined;
  const mastheadBadge = available
    ? kind === "shaozi"
      ? [pan.collection ? show(pan.collection) : "", pan.guaName ? `${show(pan.guaName)}卦` : ""].filter(Boolean).join(" · ") || undefined
      : pan.methodLabel
        ? show(pan.methodLabel)
        : undefined
    : undefined;

  return (
    <>
      <main className="xuanyu-kinastro-board nanji-board main-numerology-board" aria-label={cfg.techniqueLabel + "盘面"}>
        <ShuSuanEditorialMasthead
          title={cfg.techniqueLabel}
          badge={mastheadBadge}
          timestamp={`${show(result.dateStr)} ${show(result.timeStr)}`}
          pillars={mastheadPillars}
          metrics={
            available
              ? meta.map(([label, value], idx) => ({
                  label,
                  value: show(value),
                  accent: idx === 0,
                }))
              : undefined
          }
        />

        {!available ? (
          <p role="status" className="nanji-empty">
            {cfg.techniqueLabel}暂无排盘结果，请重新起盘。
          </p>
        ) : (
          <>
            <ShuSuanKeCalibrationBar
              title={kind === "shaozi" ? "邵子考刻 · 逐刻试算" : "铁板考刻 · 逐刻核对"}
              hint={
                kind === "shaozi"
                  ? "切换出生刻分后立即重算四位起数与本命诗诀，便于核对父母兄弟与平生际遇。"
                  : "铁板神数同辰异刻条文各异，可在此逐刻切盘对照十二宫与六亲定刻。"
              }
            />

            {kind === "shaozi" ? (
              <>
                {Boolean(shaoziVerse) && (
                  <ShuSuanVerseCard
                    variant="featured"
                    schoolLabel="邵子神数"
                    title="本命条文"
                    code={mainVerseCode}
                    meta={pan.guaName ? `${show(pan.guaName)}卦` : undefined}
                    verse={show(shaoziVerse)}
                  />
                )}
                <div className="shusuan-companion-grid">
                  <Card as="section" size="sm" className="nanji-info-card shusuan-formula-card">
                    <SectionHeader title="四位起数" titleAs="h3" />
                    <strong className="shusuan-summary-value xy-telemetry-num">
                      {[pan.yearDigit, pan.monthDigit, pan.dayDigit, pan.hourDigit].map(show).join(" / ")}
                    </strong>
                    {Boolean(pan.note) && <p className="fendjing-verse">{show(pan.note)}</p>}
                  </Card>
                  {Boolean(keyMeaning || keyNote) && (
                    <ShuSuanVerseCard
                      schoolLabel="邵子神数"
                      title={`六十四钥匙${key["名稱"] ? ` · ${show(key["名稱"])}` : ""}`}
                      verse={keyMeaning ? show(keyMeaning) : show(keyNote)}
                      comment={keyMeaning && keyNote ? show(keyNote) : undefined}
                    />
                  )}
                </div>
                <ShuSuanCorpusNote corpusCount={corpusCount} />
              </>
            ) : (
              <>
                {Boolean(verse) && (
                  <ShuSuanVerseCard
                    variant="featured"
                    schoolLabel="铁板神数"
                    title={suanpan ? "算盘主条文" : "本命主条文"}
                    code={mainVerseCode}
                    meta={show(pan.methodLabel)}
                    verse={show(verse)}
                  />
                )}
                {core.length > 0 && (
                  <Card as="section" size="sm" className="nanji-info-card shusuan-formula-strip">
                    <div className="shusuan-formula-strip-row">
                      <SectionHeader title={suanpan ? "算盘结构" : coreTitle} titleAs="h3" />
                      <strong className="shusuan-summary-value xy-telemetry-num">
                        {(suanpan ? ["天干合计", "地支合计", "岁君加数"] : ["命宫", "身宫", "五行局"])
                          .map((label) => show(coreValue(label)))
                          .join(suanpan ? " + " : " / ")}
                      </strong>
                    </div>
                    {suanpan ? (
                      <p className="fendjing-verse">{show(sectionValue("条文", "备注"))}</p>
                    ) : (
                      <p className="fendjing-verse">
                        河洛数 {show(coreValue("河洛数"))} · 扣入 {show(sectionValue("神数号码", "扣入天干"))}
                      </p>
                    )}
                  </Card>
                )}

                {allPalaces.length > 0 && (
                  <section className="shusuan-result-group" aria-label="宫位条文" role="region">
                    <h3 className="shusuan-result-group-title">宫位条文（{allPalaces.length} 宫）</h3>
                    <ShuSuanVerseToolbar
                      schoolLabel="铁板神数"
                      query={palaceQuery}
                      onQueryChange={setPalaceQuery}
                      onlyBookmarked={palaceOnlyStarred}
                      onOnlyBookmarkedChange={setPalaceOnlyStarred}
                      totalCount={allPalaces.length}
                      visibleCount={visiblePalaces.length}
                      collapsedLimit={6}
                      expanded={palacesExpanded}
                      onToggleExpanded={() => setPalacesExpanded((prev) => !prev)}
                      placeholder="搜索宫位、条文号或断语关键词…"
                    />
                    <div className="shusuan-result-verses">
                      {visiblePalaces.length > 0 ? (
                        visiblePalaces.map((row) => {
                          const [branch, number, ...reading] = show(row.value).split("｜");
                          const palaceName = show(row.label);
                          const verseText = number ? reading.join("｜") : branch;
                          return (
                            <ShuSuanVerseCard
                              key={palaceName}
                              schoolLabel="铁板神数"
                              title={number && branch ? `${palaceName} · ${branch}` : palaceName}
                              code={number || undefined}
                              verse={verseText}
                              selected={selectedPalace === palaceName}
                              onSelect={() => setSelectedPalace((prev) => (prev === palaceName ? null : palaceName))}
                            />
                          );
                        })
                      ) : (
                        <p className="nanji-empty">未找到符合条件的宫位条文，可清空筛选条件查看全部。</p>
                      )}
                    </div>
                  </section>
                )}

                {dayunAll.length > 0 && (
                  <section className="shusuan-result-group" aria-label="大运步序">
                    <h3 className="shusuan-result-group-title">大运步序</h3>
                    <div className="tieban-dayun-grid">
                      {dayunAll.map((row, idx) => {
                        const label = show(row.label);
                        const [rawCode, ...rest] = show(row.value).split("｜");
                        const cleanCode = rawCode.replace(/^条文\s*/, "").trim();
                        const hasPrefix = /^条文\s*/.test(rawCode);
                        const startMatch = /(\d+)/.exec(label);
                        const startAge = startMatch ? Number(startMatch[1]) : null;
                        const isCurrent = nominalAge != null && startAge != null && nominalAge >= startAge && nominalAge < startAge + 10;
                        return (
                          <article
                            key={label + idx}
                            className="tieban-dayun-card"
                            data-current={isCurrent ? "true" : undefined}
                          >
                            <div className="tieban-dayun-age">
                              <span>{label}</span>
                              {isCurrent ? <em className="shusuan-current-age-badge">当运</em> : null}
                            </div>
                            <strong className="tieban-dayun-num xy-telemetry-num">
                              {cleanCode || rawCode}
                            </strong>
                            <span className="tieban-dayun-gz">
                              {rest.length > 0 ? rest.join(" · ") : hasPrefix ? "铁板条文号" : "大运条文"}
                            </span>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                )}

                {tiebanDetails.length > 0 && viewMode === "pro" && (
                  <details className="shusuan-result-details">
                    <summary>完整排盘明细（{tiebanDetails.length} 项）</summary>
                    <div className="nanji-overview">{cards(tiebanDetails)}</div>
                  </details>
                )}

                <ShuSuanCorpusNote corpusCount={corpusCount} />
              </>
            )}
          </>
        )}

        {framework ? (
          viewMode === "plain" && available ? (
            <details className="shusuan-result-details">
              <summary>展开铁板考刻框架层（太玄配数 / 八刻 / 八卦滚）</summary>
              {framework}
            </details>
          ) : (
            framework
          )
        ) : null}
      </main>

      <ShuSuanInspectorPane
        subtitle={cfg.techniqueLabel}
        tabsAriaLabel={cfg.techniqueLabel + "信息页签"}
        activeKey={selected}
        onChange={setActiveTab}
        items={tabs.map((tab) => ({
          key: tab.key,
          label: tab.label,
          children: (
            <div className="nanji-overview">
              {tab.key === "framework" ? (
                <pre className="fendjing-verse">{frameworkSnapshot || "框架暂无数据。"}</pre>
              ) : (
                cards(sectionsForTab(tab.key))
              )}
              {!available && tab.key !== "framework" && <p className="nanji-empty">当前盘面暂无数据。</p>}
            </div>
          ),
        }))}
      />
    </>
  );
}

export function ShaoziWorkbench(props: Omit<React.ComponentProps<typeof MainNumerologyWorkbench>, "kind">) {
  return <MainNumerologyWorkbench kind="shaozi" {...props} />;
}
