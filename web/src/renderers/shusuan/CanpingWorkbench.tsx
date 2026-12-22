import { canpingSnapshotFromNative, saveShusuanBSnapshot } from "../../ai/original/shusuan/adapters-b";
import { invalidateTechniqueSnapshot, loadTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Button } from "@/components/ui/button";
import { StudioProTable, type StudioProColumn } from "../../components/workbench/StudioProTable";
import { ShuSuanReadingLinks } from "./ShuSuanReadingLinks";
import { ShuSuanInspectorPane } from "./ShuSuanInspectorPane";
import { ShuSuanCorpusNote, ShuSuanVerseCard } from "./ShuSuanVerseCard";
import { ShuSuanEditorialMasthead } from "./ShuSuanEditorialMasthead";
import { computeNominalAge } from "./shusuanDisplayHelpers";
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ganzhiYearBase } from "../../ai/original/eastern/ziweiVerbatim/ganzhiYearBase";
import { canpingRpcPayload } from "../../platform/canpingChart";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { invokeChartRpc } from "../../platform/tauriBridge";
import {
  canpingDayunSignature as dayunSignature,
  canpingMethodLabel as methodLabel,
  showCanpingValue as show,
  validateCanpingAnnual as validateAnnual,
  type CanpingAnnualRow,
  type CanpingAnnualRpcResponse,
  type CanpingAnnualState,
  type CanpingDayunRow,
  type CanpingResult,
} from "./canpingModel";
import "./nanji-workbench.css";

function renderVerseCell(num: unknown, text: unknown) {
  const cleanText = typeof text === "string" ? text.trim() : "";
  return (
    <div className="min-w-0 whitespace-normal">
      <b className="xy-telemetry-num">{show(num)}</b>{" "}
      {cleanText ? (
        <span>{cleanText}</span>
      ) : (
        <span className="shusuan-missing-verse">原典未录此条</span>
      )}
    </div>
  );
}

/** 本命、大运和流年都以当前已起盘的参数为准；编辑草稿不会混入旧盘。 */
export function CanpingWorkbench({
  result: rawResult,
  params,
  sourceSignature,
  calculatedAt,
}: {
  result: Record<string, unknown>;
  params: Record<string, unknown>;
  sourceSignature?: string;
  calculatedAt?: string;
}) {
  const result = rawResult as CanpingResult;
  const sectionId = useId();
  const annualCardRef = useRef<HTMLDivElement | null>(null);
  const [inspectorTab, setInspectorTab] = useState("info");
  const civilYear = typeof params.birthYear === "number" ? params.birthYear : parseCivilInputDate(String(params.date || ""))?.year;
  // 按本盘实际年柱确定流年基准；立春前出生时它可能属于前一个干支年。
  const birthYear = Number.isInteger(civilYear) ? ganzhiYearBase(civilYear, result.fourPillars?.yearGz) : undefined;
  const nominalAge = computeNominalAge(String(params.date || ""));
  const [selectedAge, setSelectedAge] = useState<string | null>(nominalAge != null ? String(nominalAge) : null);
  const validInput = Number.isInteger(birthYear) && Boolean(params.date && params.time);
  const request = {
    ...canpingRpcPayload(params).params,
    method: result.method,
    dayunRule: result.dayunRule,
    birthYear,
    startAge: 1,
    endAge: 120,
  };
  const requestKey = JSON.stringify(request);
  const resultKey = JSON.stringify([result.element, result.partName, result.qiyunAge, result.dayunRule, dayunSignature(result.dayun || [])]);
  const key = JSON.stringify([requestKey, resultKey, sourceSignature ?? null, calculatedAt ?? null]);
  const [retry, setRetry] = useState(0);
  const [annual, setAnnual] = useState<CanpingAnnualState>({ key: "", loading: false, error: "", rows: [] });

  useEffect(() => {
    setSelectedAge(nominalAge != null ? String(nominalAge) : null);
  }, [nominalAge]);

  useEffect(() => {
    if (!validInput) return;
    let current = true;
    setAnnual({ key, loading: true, error: "", rows: [] });
    invokeChartRpc<CanpingAnnualRpcResponse>("shusuan/canping-liunian-series", { params: JSON.parse(requestKey) })
      .then((response) => {
        if (response?.ResultCode !== 0) throw new Error("未能取得流年结果，请重试。");
        const rows = validateAnnual(response.Result, result);
        if (current) setAnnual({ key, loading: false, error: "", rows });
      })
      .catch((reason: unknown) => {
        if (current) setAnnual({ key, loading: false, error: reason instanceof Error ? reason.message : String(reason), rows: [] });
      });
    return () => {
      current = false;
    };
  }, [key, requestKey, validInput, retry]);

  const state = annual.key === key ? annual : { key, loading: validInput, error: "", rows: [] };
  useEffect(() => {
    if (state.loading || state.error || state.rows.length !== 120) {
      if (loadTechniqueSnapshot("canping")?.meta?.sourceSignature === sourceSignature) invalidateTechniqueSnapshot("canping");
      return;
    }
    const text = canpingSnapshotFromNative(result, { liunianRows: state.rows });
    if (text) {
      saveShusuanBSnapshot("canping", text, {
        tab: "canping",
        method: result.method,
        dayunRule: result.dayunRule,
        annualRows: 120,
        ...(sourceSignature === undefined ? {} : { sourceSignature }),
      });
    }
  }, [key, state.loading, state.error, state.rows, sourceSignature]);

  const bm = result.benming || {};
  const verses = bm.verses || {};
  const pillars = result.fourPillars || {};
  const gender = result.kindMain === "female" ? "女命" : "男命";
  const qiyun = result.qiyunDetail || {};
  const dayunLabel =
    result.dayunRule === "baziStyle"
      ? `八字大运法 · ${result.dayunForward ? "顺行" : "逆行"}${result.baziSourced ? " · 与八字盘同法" : ""}`
      : "命宫顺行";
  const startLabel = result.baziSourced
    ? `节气起运（自 ${show(result.qiyunAge)} 岁行运）`
    : qiyun.usable
      ? `起运 ${show(qiyun.years)}岁${qiyun.months ? `${qiyun.months}个月` : ""}（自 ${show(result.qiyunAge)} 岁行运）`
      : "一岁起运";

  const dayunColumns = useMemo<StudioProColumn<CanpingDayunRow>[]>(() => {
    const cols: StudioProColumn<CanpingDayunRow>[] = [
      {
        key: "age",
        header: "年龄",
        numeric: true,
        nowrap: true,
        render: (row) => {
          const isCurrent = nominalAge != null && nominalAge >= Number(row.ageStart) && nominalAge <= Number(row.ageEnd);
          return (
            <span>
              {show(row.ageStart)}–{show(row.ageEnd)}
              {isCurrent ? <em className="shusuan-current-age-badge">当运</em> : null}
            </span>
          );
        },
      },
    ];
    if (result.baziSourced) {
      cols.push({
        key: "years",
        header: "公历年",
        numeric: true,
        nowrap: true,
        render: (row) => (row.startYear && row.endYear ? `${row.startYear}–${row.endYear}` : "—"),
      });
    }
    cols.push(
      {
        key: "branch",
        header: result.baziSourced ? "干支" : "支",
        nowrap: true,
        render: (row) => show(result.baziSourced && row.ganzi ? row.ganzi : row.branch),
      },
      {
        key: "shun",
        header: "顺 · 歲運",
        render: (row) => renderVerseCell(row.numShun, row.verses?.textShun),
      },
      {
        key: "ni",
        header: "逆 · 歲運",
        render: (row) => renderVerseCell(row.numNi, row.verses?.textNi),
      },
    );
    return cols;
  }, [result.baziSourced, nominalAge]);

  const annualColumns = useMemo<StudioProColumn<CanpingAnnualRow>[]>(
    () => [
      {
        key: "age",
        header: "岁",
        numeric: true,
        nowrap: true,
        sortable: true,
        sortValue: (row) => Number(row.age),
        searchValue: (row) => `${row.age}岁 ${row.age} ${row.year ?? ""}`,
        render: (row) => (
          <span>
            {row.age}
            {nominalAge != null && Number(row.age) === nominalAge ? (
              <em className="shusuan-current-age-badge">今岁</em>
            ) : null}
          </span>
        ),
      },
      {
        key: "ganzhi",
        header: "干支",
        nowrap: true,
        searchValue: (row) => `${show(row.ganzhi)} ${show(row.dayunBranch)}`,
        render: (row) => show(row.ganzhi),
      },
      {
        key: "dayunBranch",
        header: "大运",
        nowrap: true,
        render: (row) => show(row.dayunBranch),
      },
      {
        key: "shun",
        header: "顺 · 歲運",
        searchValue: (row) => `${row.verses?.numShun ?? ""} ${row.verses?.textShun ?? ""}`,
        render: (row) => renderVerseCell(row.verses?.numShun, row.verses?.textShun),
      },
      {
        key: "ni",
        header: "逆 · 歲運",
        searchValue: (row) => `${row.verses?.numNi ?? ""} ${row.verses?.textNi ?? ""}`,
        render: (row) => renderVerseCell(row.verses?.numNi, row.verses?.textNi),
      },
    ],
    [nominalAge],
  );

  const jumpToAge = (age: number) => {
    setSelectedAge(String(age));
    const host = annualCardRef.current;
    const row = host?.querySelector<HTMLElement>(`tr[data-highlight-key="${age}"]`);
    row?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const jumpToCurrentAge = () => {
    if (nominalAge != null) jumpToAge(nominalAge);
  };

  const cards: Array<[string, Array<[string, unknown]>]> = [
    ["四柱", [["年柱", pillars.yearGz], ["月支", pillars.monthBranch], ["日支", pillars.dayBranch], ["时支", pillars.hourBranch]]],
    ["纳音 · 取法", [["年纳音", `${show(result.element)}（${show(result.partName)}）`], ["取法", methodLabel(result.method)], ["日宫支", result.dayPalaceBranch], ["命宫", result.mingGong]]],
    ["起数", [["顺数", bm.shun], ["逆数", bm.ni], ["子上轮", bm.ziRound], ["本命数·顺", verses.numShun], ["本命数·逆", verses.numNi]]],
  ];

  const currentStep = nominalAge != null
    ? (result.dayun || []).find((row: CanpingDayunRow) => nominalAge >= Number(row.ageStart) && nominalAge <= Number(row.ageEnd))
    : null;

  return (
    <>
      <main className="xuanyu-kinastro-board nanji-board canping-board" aria-label="邵子参评数盘面">
        <ShuSuanEditorialMasthead
          title="邵子参评数"
          badge={`${show(result.element)} · ${show(result.partName)}`}
          timestamp={gender}
          pillars={[
            { label: "年柱", value: show(pillars.yearGz) },
            { label: "月支", value: show(pillars.monthBranch) },
            { label: "日支", value: show(pillars.dayBranch) },
            { label: "时支", value: show(pillars.hourBranch) },
          ]}
          metrics={[
            { label: "取法", value: methodLabel(result.method), accent: true },
            { label: "日宫支", value: show(result.dayPalaceBranch) },
            { label: "命宫", value: show(result.mingGong) },
          ]}
        />
        <ShuSuanReadingLinks
          label="参评盘面章节"
          items={[
            { id: sectionId + "-natal", label: "本命" },
            { id: sectionId + "-dayun", label: "大运" },
            { id: sectionId + "-annual", label: "流年" },
          ]}
        />
        <SharedCard as="section" size="sm" id={sectionId + "-natal"} tabIndex={-1} className={`${INFO_CARD} nanji-info-card shusuan-reading-section`}>
          <SharedSectionHeader title={<>本命（{gender}）</>} titleAs="h3" />
          <div className="shusuan-summary-grid shusuan-summary-grid--two">
            <ShuSuanVerseCard
              variant="featured"
              schoolLabel="邵子参评数"
              title="本命 · 顺数"
              code={verses.numShun}
              verse={verses.textShun || "（空条·主贫贱夭折/灾咎）"}
              disableAsk={!verses.textShun}
            />
            <ShuSuanVerseCard
              variant="featured"
              schoolLabel="邵子参评数"
              title="本命 · 逆数"
              code={verses.numNi}
              verse={verses.textNi || "（空条·主贫贱夭折/灾咎）"}
              disableAsk={!verses.textNi}
            />
          </div>
        </SharedCard>
        <SharedCard as="section" size="sm" id={sectionId + "-dayun"} tabIndex={-1} className={`${INFO_CARD} nanji-info-card shusuan-reading-section`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SharedSectionHeader title="大运（歲運）" titleAs="h3" />
            {nominalAge != null && state.rows.length > 0 ? (
              <Button type="button" size="sm" variant="outline" onClick={jumpToCurrentAge}>
                跳至当前虚岁（{nominalAge}岁）
              </Button>
            ) : null}
          </div>
          <p className="shusuan-result-subtitle">
            {dayunLabel} · {startLabel}
          </p>
          {Array.isArray(result.dayun) && result.dayun.length > 0 ? (
            <div className="canping-timeline-strip" role="group" aria-label="1至120岁大运时间轴">
              {result.dayun.map((row: CanpingDayunRow, idx: number) => {
                const start = Number(row.ageStart);
                const end = Number(row.ageEnd);
                const isCurrent = nominalAge != null && nominalAge >= start && nominalAge <= end;
                const isFocused = selectedAge != null && Number(selectedAge) >= start && Number(selectedAge) <= end;
                return (
                  <button
                    key={String(row.index ?? idx)}
                    type="button"
                    className="canping-decade-btn"
                    aria-pressed={isFocused}
                    onClick={() => {
                      if (Number.isFinite(start) && state.rows.length > 0) jumpToAge(isCurrent && nominalAge ? nominalAge : start);
                    }}
                  >
                    <span>{show(row.ageStart)}–{show(row.ageEnd)}岁</span>
                    <strong>{show(result.baziSourced && row.ganzi ? row.ganzi : row.branch)}</strong>
                    {isCurrent ? <em className="shusuan-current-age-badge">当运</em> : null}
                  </button>
                );
              })}
            </div>
          ) : null}
          <StudioProTable
            as="div"
            title="参评大运表"
            rows={Array.isArray(result.dayun) ? result.dayun : []}
            columns={dayunColumns}
            getRowKey={(row, i) => String(row.index ?? i)}
            wrap
            density="compact"
          />
        </SharedCard>
        <SharedCard as="section" size="sm" id={sectionId + "-annual"} tabIndex={-1} className={`${INFO_CARD} nanji-info-card shusuan-reading-section`} aria-busy={state.loading}>
          <div ref={annualCardRef} className="grid min-w-0 gap-2">
            <SharedSectionHeader title="流年（歲運）· 全表 1–120 岁" titleAs="h3" />
            <p className="shusuan-result-subtitle">太岁替日、大运替时；可按虚岁、干支或条文关键词速查。</p>
            {!validInput && <p className="nanji-empty">需要完整出生日期和时间才能列出流年。</p>}
            {state.loading && <p role="status" className="nanji-empty">正在加载流年…</p>}
            {state.error && (
              <div role="alert" className="canping-error">
                {state.error}{" "}
                <Button size="sm" onClick={() => setRetry((n) => n + 1)} variant="outline" type="button">
                  重试
                </Button>
              </div>
            )}
            {state.rows.length > 0 && (
              <StudioProTable
                as="div"
                className="canping-annual-table"
                title="参评流年表"
                rows={state.rows}
                columns={annualColumns}
                getRowKey={(row) => String(row.age)}
                getHighlightKey={(row) => String(row.age)}
                selectedKey={selectedAge}
                searchable
                searchPlaceholder="检索虚岁、干支或条文…"
                densityToggle
                stickyHeader
                wrap
                headerExtra={
                  nominalAge != null ? (
                    <Button type="button" size="sm" variant="outline" onClick={jumpToCurrentAge}>
                      定位今岁（{nominalAge}岁）
                    </Button>
                  ) : undefined
                }
              />
            )}
          </div>
        </SharedCard>
        <ShuSuanCorpusNote extra="原典未录条目保留原编码，不臆补正文" />
      </main>

      <ShuSuanInspectorPane
        subtitle="邵子参评数 · 命盘与岁运"
        tabsAriaLabel="参评信息页签"
        activeKey={inspectorTab}
        onChange={setInspectorTab}
        items={[
          {
            key: "info",
            label: "命盘信息",
            children: (
              <div className="nanji-overview">
                {cards.map(([title, rows]) => (
                  <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`} key={title}>
                    <SharedSectionHeader title={<>{title}</>} titleAs="h3" />
                    <dl>
                      {rows.map(([label, value]) => (
                        <SharedKeyValueRow as="div" key={label} label={<>{label}</>} value={<>{show(value)}</>} />
                      ))}
                    </dl>
                  </SharedCard>
                ))}
              </div>
            ),
          },
          {
            key: "pace",
            label: "运步纲要",
            children: (
              <div className="nanji-overview">
                <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}>
                  <SharedSectionHeader title="起运与当前运步" titleAs="h3" />
                  <dl>
                    <SharedKeyValueRow as="div" label="排法" value={dayunLabel} />
                    <SharedKeyValueRow as="div" label="起运" value={startLabel} />
                    {nominalAge != null ? <SharedKeyValueRow as="div" label="当前虚岁" value={`${nominalAge} 岁`} /> : null}
                    {currentStep ? (
                      <SharedKeyValueRow
                        as="div"
                        label="当步大运"
                        value={`${show(currentStep.ageStart)}–${show(currentStep.ageEnd)}岁（${show(currentStep.ganzi || currentStep.branch)}）`}
                      />
                    ) : null}
                  </dl>
                </SharedCard>
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
