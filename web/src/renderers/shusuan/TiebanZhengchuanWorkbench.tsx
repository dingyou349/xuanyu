import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ShuSuanInspectorPane } from "./ShuSuanInspectorPane";
import { ShuSuanCorpusNote, ShuSuanVerseCard } from "./ShuSuanVerseCard";
import { ShuSuanEditorialMasthead } from "./ShuSuanEditorialMasthead";
import { ShuSuanDerivationChain } from "./ShuSuanDerivationChain";
import type { ShuSuanLivePlainSummary } from "./shusuanPlainInsights";
import { useEffect, useMemo, useState } from "react";
import { useZhengchuanSnapshot } from "./shusuanDisplayHelpers";
import { sourceSignature } from "../../ai/sourceIdentity";
import {
  attachTiebanVerseText,
  buildTiebanZhengchuanModel,
  buildTiebanZhengchuanSnapshot,
  isTiebanGanzhi,
  loadTiebanVerses,
  tiebanBenmingRows,
} from "../../platform/shusuan/tiebanZhengchuanModel.js";
import type { ShuSuanLocalCalendar } from "./shusuanLocalCalendar";
import type { TiebanBenmingRow, TiebanLiunianRow, TiebanStep, TiebanZhengchuanResult } from "./zhengchuanTypes";
import "./nanji-workbench.css";

export function TiebanZhengchuanWorkbench({
  calendar,
  gender,
  askGz,
  activeTab,
  setActiveTab,
  chart,
  onLiveSummary,
}: {
  calendar: ShuSuanLocalCalendar;
  gender: "male" | "female";
  askGz: string;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  chart: unknown;
  onLiveSummary?: (summary: ShuSuanLivePlainSummary | null) => void;
}) {
  const result = useMemo<TiebanZhengchuanResult>(
    () =>
      calendar.complete && calendar.lunar
        ? (buildTiebanZhengchuanModel({ pillars: calendar.pillars, opts: { gender, lunar: calendar.lunar, askGz } }) as TiebanZhengchuanResult)
        : { ok: false, reason: calendar.error || "缺少农历月日" },
    [calendar, gender, askGz],
  );
  const [verses, setVerses] = useState<Record<string, string> | null>(null);
  const [verseError, setVerseError] = useState("");
  const [retry, setRetry] = useState(0);
  const [yearSearch, setYearSearch] = useState("");
  useEffect(() => {
    let alive = true;
    setVerseError("");
    loadTiebanVerses()
      .then((data: Record<string, string>) => {
        if (alive) setVerses(data);
      })
      .catch((error: unknown) => {
        if (alive) setVerseError(error instanceof Error ? error.message : "条文库载入失败");
      });
    return () => {
      alive = false;
    };
  }, [retry]);
  const snapshot = useMemo(() => (result.ok && verses ? (buildTiebanZhengchuanSnapshot(result, verses) as string) : ""), [result, verses]);
  useZhengchuanSnapshot("tieban", snapshot, sourceSignature(chart));

  const model = result.ok ? result.model : null;
  const benming = model?.benming;
  const years = model?.liunian;
  const rows = useMemo<TiebanBenmingRow[]>(
    () => (result.ok ? (attachTiebanVerseText(tiebanBenmingRows(result), verses) as TiebanBenmingRow[]) : []),
    [result, verses],
  );

  useEffect(() => {
    if (!onLiveSummary) return;
    if (!benming) {
      onLiveSummary(null);
      return;
    }
    const firstVerse = rows.find((r) => !r.skipped && r.text);
    onLiveSummary({
      school: "zhengchuan",
      subschool: "tieban",
      headline: `本命数 ${benming.benMingShu} · ${benming.biGua || "—"}卦（${benming.ke}）`,
      metrics: [
        { label: "本命数", value: String(benming.benMingShu), tone: "accent" },
        { label: "十二辟卦", value: String(benming.biGua || "—") },
        { label: "考刻", value: String(benming.ke) },
        { label: "流年覆盖", value: years ? `1–${years.rows.length} 岁` : "—" },
      ],
      highlights: [
        {
          id: "zc-tieban-core",
          label: `正传十步推演：${benming.ke} · 本命数 ${benming.benMingShu}（${benming.biGua || "—"}卦）`,
          badge: "典籍实算",
          tone: "accent",
          detail: `由四柱与求测时辰 ${result.askGz} 依古籍十步查表求得本命数，配辟卦基数与序数展开本命及 ${years?.rows.length ?? 0} 年流年条文。`,
        },
        ...(firstVerse
          ? [
              {
                id: "zc-tieban-verse",
                label: `本命条文示例 · ${firstVerse.item} ${firstVerse.num ?? ""}`.trim(),
                badge: "原典条文",
                tone: "auspicious" as const,
                detail: `首条提示：「${String(firstVerse.text)}」（详见左侧本命条文与流年明细）`,
              },
            ]
          : []),
      ],
      aiFocus: `铁板正传本命数 ${benming.benMingShu}，考刻 ${benming.ke}，十二辟卦 ${benming.biGua || "—"}`,
    });
  }, [benming, years, rows, result.askGz, onLiveSummary]);

  const tabs = [
    {
      key: "benming",
      label: "本命",
      children: (
        <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}>
          <SharedSectionHeader title={<>本命条文</>} titleAs="h3" />
          {verseError && (
            <p role="alert">
              条文库载入失败：{verseError}{" "}
              <Button size="sm" onClick={() => setRetry((n) => n + 1)} variant="outline" type="button">
                重试
              </Button>
            </p>
          )}
          {!verses && !verseError && <p role="status">条文载入中…</p>}
          <div className="shusuan-result-verses">
            {rows.map((row, i) => (
              <ShuSuanVerseCard
                key={`${row.item}-${row.num}-${i}`}
                schoolLabel="神数正传 · 铁板"
                title={String(row.item)}
                code={row.num ?? undefined}
                verse={row.skipped ? String(row.reason) : row.text || (verses ? "条文库未载此号" : "载入中…")}
                disableAsk={Boolean(row.skipped || !row.text)}
              />
            ))}
          </div>
        </SharedCard>
      ),
    },
    ...(years
      ? [
          {
            key: "liunian",
            label: `流年 ${years.rows.length}`,
            children: (
              <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}>
                <SharedSectionHeader title={<>流年条文（{years.rows.length} 年）</>} titleAs="h3" />
                <p>
                  天四声：{years.seq.join(" ")} · 后天命数：{years.houTian}
                </p>
                <div className="mb-2">
                  <Input
                    unstyled
                    type="search"
                    className="shusuan-search-input"
                    value={yearSearch}
                    onChange={(event) => setYearSearch(event.target.value)}
                    placeholder="按岁数、干支或条文关键词筛选流年…"
                    aria-label="筛选铁板正传流年"
                  />
                </div>
                <ul className="zhengchuan-year-list" aria-label="铁板流年条文">
                  {years.rows
                    .filter((row: TiebanLiunianRow) => {
                      const q = yearSearch.trim().toLowerCase();
                      if (!q) return true;
                      const verseText = verses?.[String(row.num)] || "";
                      return `${row.age}岁 ${row.gz} ${row.num ?? ""} ${verseText}`.toLowerCase().includes(q);
                    })
                    .map((row: TiebanLiunianRow) => (
                      <li key={row.age}>
                        <span>
                          {row.age}岁 {row.gz}
                        </span>
                        <span>
                          {row.missing
                            ? "古籍原缺此格"
                            : `${row.num} ${verses?.[String(row.num)] || (verses ? "条文库未载此号" : "载入中…")}`}
                        </span>
                      </li>
                    ))}
                </ul>
              </SharedCard>
            ),
          },
        ]
      : []),
    ...(benming?.notes?.length
      ? [
          {
            key: "notes",
            label: "说明",
            children: (
              <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}>
                <SharedSectionHeader title={<>说明</>} titleAs="h3" />
                {benming.notes.map((note: string, i: number) => (
                  <p key={i}>{note}</p>
                ))}
              </SharedCard>
            ),
          },
        ]
      : []),
  ];
  const selected = tabs.some((item) => item.key === activeTab) ? activeTab : "benming";

  return (
    <>
      <main className="xuanyu-kinastro-board nanji-board zhengchuan-board" aria-label="神数正传盘面">
        <ShuSuanEditorialMasthead
          title="神数正传 · 铁板正传"
          badge={gender === "male" ? "乾造" : "坤造"}
          pillars={
            result.ok
              ? [
                  { label: "年柱", value: result.input.yearGz },
                  { label: "月柱", value: result.input.monthGz },
                  { label: "日柱", value: result.input.dayGz },
                  { label: "时柱", value: result.input.hourGz },
                ]
              : undefined
          }
          metrics={
            result.ok
              ? [
                  { label: "考刻", value: String(benming!.ke), accent: true },
                  { label: "本命数", value: String(benming!.benMingShu), accent: true },
                  { label: "十二辟卦", value: benming!.biGua || "—" },
                  { label: "辟卦基数＋序数", value: benming!.base != null ? `${benming!.base} ＋ ${benming!.xuShu}` : "—" },
                ]
              : undefined
          }
          footnote={
            result.ok
              ? `${gender === "male" ? "乾造" : "坤造"} · 求测时辰 ${result.askGz}${askGz.trim() && !isTiebanGanzhi(askGz) ? "（输入不合干支，按本人时柱）" : ""}`
              : undefined
          }
        />
        {!result.ok ? (
          <p role="status" className="nanji-empty">
            暂无数据：{result.reason}
          </p>
        ) : (
          <>
            <ShuSuanDerivationChain
              title="本命推算流程"
              ariaLabel="本命推算流程"
              subtitle="按古籍铁板正传十步依次查表起数"
              steps={benming!.steps.map((step: TiebanStep, i: number) => ({
                key: step.key || i,
                label: step.label,
                input: step.input,
                formula: step.table,
                result: String(step.output),
              }))}
            />
            {years && (
              <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}>
                <SharedSectionHeader title={<>流年</>} titleAs="h3" />
                <dl>
                  <SharedKeyValueRow as="div" label={<>天四声（12 年一循环）</>} value={<>{years.seq.join(" ")}</>} />
                  <SharedKeyValueRow as="div" label={<>后天命数</>} value={<>{years.houTian}</>} />
                  <SharedKeyValueRow as="div" label={<>覆盖</>} value={<>{years.rows.length} 年（1~{years.rows.length}）</>} />
                </dl>
              </SharedCard>
            )}
            <ShuSuanCorpusNote extra="切至「专业研盘」右栏可逐年检索 108 岁流年条文" />
          </>
        )}
      </main>
      <ShuSuanInspectorPane
        subtitle="神数正传 · 铁板正传"
        tabsAriaLabel="正传信息页签"
        activeKey={selected}
        onChange={setActiveTab}
        items={model ? tabs : []}
        emptyMessage="当前盘没有可展示的条文。"
      />
    </>
  );
}
