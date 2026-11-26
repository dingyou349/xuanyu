import { Table as SharedTable } from "@/components/ui/table";
import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Button } from "@/components/ui/button";
import { ShuSuanInspector } from "./ShuSuanInspector";
import { useEffect, useMemo, useState } from "react";
import { XQTabs } from "../../components/xq-ui";
import { saveShusuanBSnapshot } from "../../ai/original/shusuan/adapters-b";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { sourceSignature } from "../../ai/sourceIdentity";
import {
  attachTiebanVerseText, buildTiebanZhengchuanModel, buildTiebanZhengchuanSnapshot,
  isTiebanGanzhi, loadTiebanVerses, tiebanBenmingRows,
} from "../../platform/shusuan/tiebanZhengchuanModel.js";
import type { ShuSuanLocalCalendar } from "./shusuanLocalCalendar";
import "./NanjiWorkbench.css";
import "./CanpingWorkbench.css";
import "./ZhengchuanWorkbench.css";

export function TiebanZhengchuanWorkbench({ calendar, gender, askGz, activeTab, setActiveTab, chart }: {
  calendar: ShuSuanLocalCalendar;
  gender: "male" | "female";
  askGz: string;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  chart: unknown;
}) {
  const result = useMemo<any>(() => calendar.complete && calendar.lunar
    ? buildTiebanZhengchuanModel({ pillars: calendar.pillars, opts: { gender, lunar: calendar.lunar, askGz } })
    : { ok: false, reason: calendar.error || "缺少农历月日" }, [calendar, gender, askGz]);
  const [verses, setVerses] = useState<Record<string, string> | null>(null);
  const [verseError, setVerseError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    setVerseError("");
    loadTiebanVerses().then((data: Record<string, string>) => { if (alive) setVerses(data); })
      .catch((error: unknown) => { if (alive) setVerseError(error instanceof Error ? error.message : "条文库载入失败"); });
    return () => { alive = false; };
  }, [retry]);
  const snapshot = useMemo(() => result.ok && verses ? buildTiebanZhengchuanSnapshot(result, verses) as string : "", [result, verses]);
  const signature = sourceSignature(chart);
  useEffect(() => {
    if (snapshot) saveShusuanBSnapshot("zhengchuan", snapshot, { school: "tieban", sourceSignature: signature });
    else invalidateTechniqueSnapshot("zhengchuan");
  }, [snapshot, signature]);

  const model = result.ok ? result.model : null;
  const benming = model?.benming;
  const years = model?.liunian;
  const rows: any[] = useMemo(() => result.ok ? attachTiebanVerseText(tiebanBenmingRows(result), verses) : [], [result, verses]);
  const tabs = [
    { key: "benming", label: "本命", children: <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>本命条文</>} titleAs="h3" />
      {verseError && <p role="alert">条文库载入失败：{verseError} <Button size="sm" onClick={() => setRetry((n) => n + 1)} variant="outline" type="button">重试</Button></p>}
      {!verses && !verseError && <p role="status">条文载入中…</p>}
      <dl>{rows.map((row, i) => <SharedKeyValueRow as="div" key={`${row.item}-${row.num}-${i}`} label={<>{row.item} {row.num ?? ""}</>} value={<>{row.skipped ? row.reason : row.text || (verses ? "条文库未载此号" : "载入中…")}</>} />)}</dl>
    </SharedCard> },
    ...(years ? [{ key: "liunian", label: `流年 ${years.rows.length}`, children: <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}>
      <SharedSectionHeader title={<>流年条文（{years.rows.length} 年）</>} titleAs="h3" /><p>天四声：{years.seq.join(" ")} · 后天命数：{years.houTian}</p>
      <ul className="zhengchuan-year-list" aria-label="铁板流年条文">{years.rows.map((row: any) => <li key={row.age}>
        <span>{row.age}岁 {row.gz}</span><span>{row.missing ? "古籍原缺此格" : `${row.num} ${verses?.[String(row.num)] || (verses ? "条文库未载此号" : "载入中…")}`}</span>
      </li>)}</ul>
    </SharedCard> }] : []),
    ...(benming?.notes?.length ? [{ key: "notes", label: "说明", children: <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>说明</>} titleAs="h3" />
      {benming.notes.map((note: string, i: number) => <p key={i}>{note}</p>)}</SharedCard> }] : []),
  ];
  const selected = tabs.some((item) => item.key === activeTab) ? activeTab : "benming";
  return <>
    <main className="horosa-kinastro-board nanji-board zhengchuan-board" aria-label="神数正传盘面">
      <header className="nanji-board-heading"><h2>铁板神数</h2></header>
      {!result.ok ? <p role="status" className="nanji-empty">未取数：{result.reason}</p> : <>
        <div className="nanji-pillars" aria-label="四柱">{(["年", "月", "日", "时"] as const).map((label, i) => <div key={label}>
          <span>{label}柱</span><strong>{[result.input.yearGz, result.input.monthGz, result.input.dayGz, result.input.hourGz][i]}</strong>
        </div>)}</div>
        <p className="nanji-note">{gender === "male" ? "乾造" : "坤造"} · 求测时辰 {result.askGz}
          {askGz.trim() && !isTiebanGanzhi(askGz) ? "（输入不合干支，按本人时柱）" : ""}</p>
        <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>本命推算流程</>} titleAs="h3" />
          <SharedTable density="compact" containerProps={{"className":"canping-table-scroll"}} aria-label="本命推算流程"><thead><tr><th>步骤</th><th>输入</th><th>查表 / 公式</th><th>得数</th></tr></thead>
            <tbody>{benming.steps.map((step: any, i: number) => <tr key={step.key || i}>
              <td>{i + 1} {step.label}</td><td>{step.input}</td><td>{step.table}</td><td>{String(step.output)}</td>
            </tr>)}</tbody></SharedTable></SharedCard>
        <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>本命结论</>} titleAs="h3" /><dl>
          {[["考刻", benming.ke], ["本命数", benming.benMingShu], ["十二辟卦", benming.biGua || "—"],
            ["辟卦基数＋序数", benming.base != null ? `${benming.base} ＋ ${benming.xuShu}` : "—"]].map(([label, value]) =>
            <SharedKeyValueRow as="div" key={String(label)} label={<>{label}</>} value={<>{String(value)}</>} />)}
        </dl></SharedCard>
        {years && <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>流年</>} titleAs="h3" /><dl>
          <SharedKeyValueRow as="div" label={<>天四声（12 年一循环）</>} value={<>{years.seq.join(" ")}</>} />
          <SharedKeyValueRow as="div" label={<>后天命数</>} value={<>{years.houTian}</>} /><SharedKeyValueRow as="div" label={<>覆盖</>} value={<>{years.rows.length} 年（1~{years.rows.length}）</>} />
        </dl></SharedCard>}
      </>}
    </main>
    <ShuSuanInspector className="shusuan-inspector-container nanji-inspector" aria-label="数算信息">
      <header><h2>数算信息</h2><p>铁板神数</p></header>
      {model ? <XQTabs aria-label="正传信息页签" size="small" activeKey={selected} onChange={setActiveTab} items={tabs} />
        : <p className="nanji-empty">当前盘没有可展示的条文。</p>}
    </ShuSuanInspector>
  </>;
}
