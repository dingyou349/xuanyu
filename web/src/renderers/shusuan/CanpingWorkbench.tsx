import { canpingSnapshotFromNative, saveShusuanBSnapshot } from "../../ai/original/shusuan/adapters-b";
import { invalidateTechniqueSnapshot, loadTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { Table as SharedTable } from "@/components/ui/table";
import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Button } from "@/components/ui/button";
import { ShuSuanInspector } from "./ShuSuanInspector";
import { ShuSuanReadingLinks } from "./ShuSuanReadingLinks";
import React, { useEffect, useId, useState } from "react";
import { XQTabs } from "../../components/xq-ui";
import { ganzhiYearBase } from "../../ai/original/eastern/ziweiVerbatim/ganzhiYearBase";
import { canpingRpcPayload } from "../../platform/canpingChart";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { invokeChartRpc } from "../../platform/tauriBridge";
import "./NanjiWorkbench.css";
import "./CanpingWorkbench.css";

type RecordValue = Record<string, any>;
type AnnualState = { key: string; loading: boolean; error: string; rows: RecordValue[] };
const show = (value: unknown) => value === null || value === undefined || value === "" ? "—" : String(value);
const methodLabel = (method: unknown) => method === "gu" ? "古法（八字日支）" : "明法（月支反向）";
const dayunSignature = (rows: RecordValue[]) => JSON.stringify(rows.map((row) =>
  [row.branch, row.ganzi, row.ageStart, row.ageEnd, row.numShun, row.numNi]));

function validateAnnual(value: any, result: RecordValue): RecordValue[] {
  if (!value || !Array.isArray(value.rows) || value.rows.length !== 120 || !Array.isArray(value.dayun) ||
      value.rows.some((row: any, i: number) => row?.age !== i + 1 || !row?.verses ||
        !Number.isInteger(row.verses.numShun) || !Number.isInteger(row.verses.numNi) ||
        typeof row.verses.textShun !== "string" || typeof row.verses.textNi !== "string")) {
    throw new Error("流年结果不完整，请重试。");
  }
  if (value.element !== result.element || value.partName !== result.partName ||
      value.qiyunAge !== result.qiyunAge || value.dayunRule !== result.dayunRule ||
      dayunSignature(value.dayun) !== dayunSignature(result.dayun)) {
    throw new Error("流年结果与当前盘不一致，请重新起盘。");
  }
  return value.rows;
}

/** 本命、大运和流年都以当前已起盘的参数为准；编辑草稿不会混入旧盘。 */
export function CanpingWorkbench({ result, params, sourceSignature, calculatedAt }: {
  result: RecordValue;
  params: RecordValue;
  sourceSignature?: string;
  calculatedAt?: string;
}) {
  const sectionId = useId();
  const civilYear = typeof params.birthYear === "number" ? params.birthYear : parseCivilInputDate(String(params.date || ""))?.year;
  // 按本盘实际年柱确定流年基准；立春前出生时它可能属于前一个干支年。
  const birthYear = Number.isInteger(civilYear) ? ganzhiYearBase(civilYear, result.fourPillars?.yearGz) : undefined;
  const validInput = Number.isInteger(birthYear) && Boolean(params.date && params.time);
  const request = { ...canpingRpcPayload(params).params, method: result.method, dayunRule: result.dayunRule,
    birthYear, startAge: 1, endAge: 120 };
  const requestKey = JSON.stringify(request);
  const resultKey = JSON.stringify([result.element, result.partName, result.qiyunAge, result.dayunRule, dayunSignature(result.dayun || [])]);
  // 同参重算也会清掉旧快照，随新盘重新加载流年并保存快照。
  const key = JSON.stringify([requestKey, resultKey, sourceSignature ?? null, calculatedAt ?? null]);
  const [retry, setRetry] = useState(0);
  const [annual, setAnnual] = useState<AnnualState>({ key: "", loading: false, error: "", rows: [] });

  useEffect(() => {
    if (!validInput) return;
    let current = true;
    setAnnual({ key, loading: true, error: "", rows: [] });
    invokeChartRpc<any>("shusuan/canping-liunian-series", { params: JSON.parse(requestKey) })
      .then((response) => {
        if (response?.ResultCode !== 0) throw new Error("未能取得流年结果，请重试。");
        const rows = validateAnnual(response.Result, result);
        if (current) setAnnual({ key, loading: false, error: "", rows });
      })
      .catch((reason: unknown) => {
        if (current) setAnnual({ key, loading: false, error: reason instanceof Error ? reason.message : String(reason), rows: [] });
      });
    return () => { current = false; };
    // key includes the source as well as every value used by request and validation.
  }, [key, requestKey, validInput, retry]);

  const state = annual.key === key ? annual : { key, loading: validInput, error: "", rows: [] };
  useEffect(() => {
    if (state.loading || state.error || state.rows.length !== 120) {
      if (loadTechniqueSnapshot("canping")?.meta?.sourceSignature === sourceSignature) invalidateTechniqueSnapshot("canping");
      return;
    }
    const text=canpingSnapshotFromNative(result,{liunianRows:state.rows});
    if (text) saveShusuanBSnapshot("canping",text,{tab:"canping",method:result.method,dayunRule:result.dayunRule,annualRows:120,
      ...(sourceSignature === undefined ? {} : {sourceSignature})});
  },[key,state.loading,state.error,state.rows,sourceSignature]);
  const bm = result.benming || {};
  const verses = bm.verses || {};
  const pillars = result.fourPillars || {};
  const gender = result.kindMain === "female" ? "女命" : "男命";
  const qiyun = result.qiyunDetail || {};
  const dayunLabel = result.dayunRule === "baziStyle"
    ? `八字大运法 · ${result.dayunForward ? "顺行" : "逆行"}${result.baziSourced ? " · 与八字盘同源" : ""}`
    : "命宫顺行";
  const startLabel = result.baziSourced ? `节气起运（自 ${show(result.qiyunAge)} 岁行运）`
    : qiyun.usable ? `起运 ${show(qiyun.years)}岁${qiyun.months ? `${qiyun.months}个月` : ""}（自 ${show(result.qiyunAge)} 岁行运）` : "一岁起运";
  const cards: Array<[string, Array<[string, unknown]>]> = [
    ["四柱", [["年柱", pillars.yearGz], ["月支", pillars.monthBranch], ["日支", pillars.dayBranch], ["时支", pillars.hourBranch]]],
    ["纳音 · 取法", [["年纳音", `${show(result.element)}（${show(result.partName)}）`], ["取法", methodLabel(result.method)], ["日宫支", result.dayPalaceBranch], ["命宫", result.mingGong]]],
    ["起数", [["顺数", bm.shun], ["逆数", bm.ni], ["子上轮", bm.ziRound], ["本命数·顺", verses.numShun], ["本命数·逆", verses.numNi]]],
  ];

  return <>
    <main className="horosa-kinastro-board nanji-board canping-board" aria-label="邵子参评数盘面">
      <header className="nanji-board-heading"><h2>邵子参评数</h2>
        <span><strong>{show(result.element)} · {show(result.partName)}</strong> · {gender}</span>
      </header>
      <dl className="nanji-meta-grid canping-meta">
        <SharedKeyValueRow as="div" label="取法" value={methodLabel(result.method)} />
        <SharedKeyValueRow as="div" label="日宫支" value={show(result.dayPalaceBranch)} />
        <SharedKeyValueRow as="div" label="命宫" value={show(result.mingGong)} />
      </dl>
      <ShuSuanReadingLinks label="参评盘面章节" items={[
        { id: sectionId + "-natal", label: "本命" }, { id: sectionId + "-dayun", label: "大运" }, { id: sectionId + "-annual", label: "流年" },
      ]} />
      <SharedCard as="section" size="sm" id={sectionId + "-natal"} tabIndex={-1} className={`${INFO_CARD} nanji-info-card shusuan-reading-section`}>
        <SharedSectionHeader title={<>本命（{gender}）</>} titleAs="h3" />
        <div className="canping-natal">
          <div><strong>顺 {show(verses.numShun)}</strong><p>{verses.textShun || "（空条·主贫贱夭折/灾咎）"}</p></div>
          <div><strong>逆 {show(verses.numNi)}</strong><p>{verses.textNi || "（空条·主贫贱夭折/灾咎）"}</p></div>
        </div>
      </SharedCard>
      <SharedCard as="section" size="sm" id={sectionId + "-dayun"} tabIndex={-1} className={`${INFO_CARD} nanji-info-card shusuan-reading-section`}>
        <SharedSectionHeader title="大运（歲運）" titleAs="h3" />
        <p className="shusuan-result-subtitle">{dayunLabel} · {startLabel}</p>
        <SharedTable density="compact" containerProps={{"className":"canping-table-scroll"}} aria-label="参评大运表"><thead><tr>
          <th>年龄</th>{result.baziSourced && <th>公历年</th>}<th>{result.baziSourced ? "干支" : "支"}</th><th>顺 · 歲運</th><th>逆 · 歲運</th>
        </tr></thead><tbody>{result.dayun.map((row: RecordValue, i: number) => <tr key={row.index ?? i}>
          <td>{show(row.ageStart)}–{show(row.ageEnd)}</td>
          {result.baziSourced && <td>{row.startYear && row.endYear ? `${row.startYear}–${row.endYear}` : "—"}</td>}
          <td>{show(result.baziSourced && row.ganzi ? row.ganzi : row.branch)}</td>
          <td><b>{show(row.numShun)}</b> {row.verses?.textShun}</td><td><b>{show(row.numNi)}</b> {row.verses?.textNi}</td>
        </tr>)}</tbody></SharedTable>
      </SharedCard>
      <SharedCard as="section" size="sm" id={sectionId + "-annual"} tabIndex={-1} className={`${INFO_CARD} nanji-info-card shusuan-reading-section`} aria-busy={state.loading}>
        <SharedSectionHeader title="流年（歲運）· 全表 1–120 岁" titleAs="h3" />
        <p className="shusuan-result-subtitle">太岁替日、大运替时</p>
        {!validInput && <p className="nanji-empty">需要完整出生日期和时间才能列出流年。</p>}
        {state.loading && <p role="status" className="nanji-empty">正在加载流年…</p>}
        {state.error && <div role="alert" className="canping-error">{state.error} <Button size="sm" onClick={() => setRetry((n) => n + 1)} variant="outline" type="button">重试</Button></div>}
        {state.rows.length > 0 && <SharedTable density="compact" containerProps={{"className":"canping-table-scroll"}} aria-label="参评流年表"><thead><tr>
          <th>岁</th><th>干支</th><th>大运</th><th>顺 · 歲運</th><th>逆 · 歲運</th>
        </tr></thead><tbody>{state.rows.map((row) => <tr key={row.age}>
          <td>{row.age}</td><td>{show(row.ganzhi)}</td><td>{show(row.dayunBranch)}</td>
          <td><b>{row.verses.numShun}</b> {row.verses.textShun}</td><td><b>{row.verses.numNi}</b> {row.verses.textNi}</td>
        </tr>)}</tbody></SharedTable>}
      </SharedCard>
    </main>
    <ShuSuanInspector className="shusuan-inspector-container nanji-inspector" aria-label="数算信息"><header><h2>数算信息</h2></header>
      <XQTabs aria-label="参评信息页签" size="small" activeKey="info" onChange={() => {}} items={[{ key: "info", label: "命盘信息", children:
        <div className="nanji-overview">{cards.map(([title, rows]) => <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`} key={title}><SharedSectionHeader title={<>{title}</>} titleAs="h3" /><dl>
          {rows.map(([label, value]) => <SharedKeyValueRow as="div" key={label} label={<>{label}</>} value={<>{show(value)}</>} />)}
        </dl></SharedCard>)}</div> }]} />
    </ShuSuanInspector>
  </>;
}
