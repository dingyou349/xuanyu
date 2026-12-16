import { Badge } from "@/components/ui/badge";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { Table as SharedTable } from "@/components/ui/table";
import { useEffect, useMemo, useState } from "react";
import {
  buildTiebanFramework,
  buildTiebanFrameworkSnapshot,
  TIEBAN_SCHOOLS,
  TIEBAN_KE_SYSTEMS,
} from "../../platform/shusuan/tiebanFramework.js";
import {
  attachTiebanVerseText,
  buildTiebanZhengchuanModel,
  buildTiebanZhengchuanSnapshot,
  loadTiebanVerses,
  tiebanBenmingRows,
} from "../../platform/shusuan/tiebanZhengchuanModel.js";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveShusuanSnapshot } from "../../ai/original/shusuan/index";
import type {
  TiebanBenmingRow,
  TiebanFrameworkModel,
  TiebanLiunianRow,
  TiebanStep,
  TiebanZhengchuanResult,
} from "./zhengchuanTypes";

/**
 * 铁板神数面板：正传完整起数/条文 + 可复原框架层（独立视图）。
 *
 * 正传链：原版 `utils/zhengchuanTiebanLocal.js` 逐函数移植（platform/shusuan/zhengchuanTieban.js），
 * 数表与 12000 条条文库逐字节随包（src/data/zhengchuanTieban*.json）。
 * 框架链：原版 `utils/tiebanFrameworkLocal.js` 逐字随包（太玄配数/八刻/六亲/八卦滚/九十六局/南北派）。
 *
 * 秘传层（乾坤甲流度全表/斗宫十二刻/太玄起数调整数）仍未实现；缺农历或四柱时显式未取数。
 */
export interface TiebanFrameworkPanelProps {
  frameworkOnly?: boolean;
  twinFen?: string;
  adopted?: boolean;
  pillars?: { year?: string; month?: string; day?: string; hour?: string } | null;
  opts?: {
    school?: "south" | "north";
    keSystem?: string;
    ke?: number;
    gender?: number | string;
    birthYear?: number;
    /** 农历月/日/闰：由历法层显式传入时优先，不传则按四柱+出生年反推。 */
    lunar?: { month: number; day: number; leap?: boolean } | null;
    lunarMonth?: number;
    lunarDay?: number;
    isLeapMonth?: boolean;
    /** 求测时辰干支；缺省回落本人时柱（原版口径）。 */
    askGz?: string;
    fromAge?: number;
    toAge?: number;
  };
  /** UI 选择的刻制名（用于如实提示「该刻制未在框架层登记，按清八刻呈现」） */
  requestedKeSystemLabel?: string;
  /** 四柱来源（手动覆写/原生结果/本地历法），用于右栏「四柱来源」如实回显 */
  pillarSourceLabel?: string;
}

const UNWIRED_KE_SYSTEMS = ["明初刻", "宋九刻"];
/** 框架层真实登记的三制（UI 名）；框架内部显示名可能带朝代前缀，不能直接做字符串全等比较。 */
const WIRED_KE_SYSTEMS = ["清八刻", "明百刻", "十二刻斗宫"];

const MUTED: React.CSSProperties = { color: "var(--xy-text-muted)", fontSize: 12 };

const TH: React.CSSProperties = { textAlign: "left", fontWeight: 600, padding: "3px 4px", borderBottom: "1px solid var(--xy-border)" };
const TD: React.CSSProperties = { padding: "3px 4px", verticalAlign: "top", borderBottom: "1px solid var(--xy-border)" };
const SCROLL: React.CSSProperties = { minWidth: 0, maxWidth: "100%", maxHeight: 340, overflow: "auto", marginTop: 6 };

const LUNAR_MONTH_NAMES = ["正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];

function lunarLabel(lunar: { month: number; day: number; leap?: boolean }): string {
  return `${lunar.leap ? "闰" : ""}${LUNAR_MONTH_NAMES[lunar.month - 1] || `${lunar.month}月`}${lunar.day}日`;
}

export function TiebanFrameworkPanel({ pillars, opts, requestedKeSystemLabel, pillarSourceLabel, frameworkOnly = false, twinFen, adopted }: TiebanFrameworkPanelProps) {
  const fw = useMemo<TiebanFrameworkModel | null>(() => (pillars ? (buildTiebanFramework(pillars, opts || {}) as TiebanFrameworkModel) : null), [pillars, opts]);
  const snapshot = useMemo(() => (fw ? buildTiebanFrameworkSnapshot(fw) : ""), [fw]);

  // 正传完整链（原版逐函数移植）：四柱 → 农历 → 本命数 → 十二辟卦 → 条文号；流年逐岁。
  const zhengchuan = useMemo<TiebanZhengchuanResult>(
    () => (!frameworkOnly && pillars ? (buildTiebanZhengchuanModel({ pillars, opts: opts || {} }) as TiebanZhengchuanResult) : { ok: false, reason: "暂无数据：需要完整四柱" }),
    [pillars, opts, frameworkOnly],
  );

  // 条文正文库体积大，独立 chunk 按需载入；未到达时先显示条文号。
  const [verses, setVerses] = useState<Record<string, string> | null>(null);
  const [verseError, setVerseError] = useState("");
  useEffect(() => {
    if (frameworkOnly) return;
    let alive = true;
    loadTiebanVerses()
      .then((v: Record<string, string>) => { if (alive) setVerses(v); })
      .catch((e: unknown) => { if (alive) setVerseError(e instanceof Error ? e.message : String(e || "条文库载入失败")); });
    return () => { alive = false; };
  }, [frameworkOnly]);

  const benmingRows = useMemo<TiebanBenmingRow[]>(
    () => (zhengchuan.ok ? (attachTiebanVerseText(tiebanBenmingRows(zhengchuan), verses) as TiebanBenmingRow[]) : []),
    [zhengchuan, verses],
  );
  const zcSnapshot = useMemo(
    () => (zhengchuan.ok ? buildTiebanZhengchuanSnapshot(zhengchuan, verses) : ""),
    [zhengchuan, verses],
  );

  // 原版键 tieban：完整正传可用（条文库已到位）时落完整快照，否则退回框架层快照。
  const fullSnapshot = zhengchuan.ok && verses ? zcSnapshot : "";

  useEffect(() => {
    if (frameworkOnly || !fw || !snapshot) return;
    saveShusuanSnapshot("tieban", () => fullSnapshot || snapshot);
    return registerAiSnapshot("tieban.framework", () => ({
      id: "tieban.framework",
      title: "铁板神数框架层（原版可复原框架实算）",
      text: snapshot,
    }));
  }, [fw, snapshot, fullSnapshot, frameworkOnly]);

  useEffect(() => {
    if (!zcSnapshot) return;
    return registerAiSnapshot("tieban.zhengchuan", () => ({
      id: "tieban.zhengchuan",
      title: "铁板神数正传（完整起数与条文）",
      text: zcSnapshot,
    }));
  }, [zcSnapshot]);

  if (!fw) {
    return (
      <section className="technique-sub-panel" aria-label="铁板神数框架层">
        <div style={MUTED}>暂无数据：需要完整四柱（年/月/日/时）才能起框架。
          {pillarSourceLabel ? `（${pillarSourceLabel}）` : ""}
        </div>
      </section>
    );
  }

  const b = zhengchuan.ok ? zhengchuan.model.benming : null;
  const ln = zhengchuan.ok ? zhengchuan.model.liunian : null;

  return (
    <section className="technique-sub-panel" aria-label="铁板神数框架层" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {!frameworkOnly && <>
      <div className="sub-panel-banner">
        <h3>铁板神数 · 正传完整起数与框架层</h3>
        <p>
          支持月命数、时命数、先天命数、五音、日命数、时运数、考刻、本命数、十二辟卦至条文号及逐岁流年推算，内置 12,000 条传统条文库。
          框架层（太玄配数、八刻、六亲、八卦滚、九十六局、南北派）为独立视图。
        </p>
      </div>

      <SectionHeader title="正传起数 · 输入" className="mt-2.5 mb-1" />
      <SharedCard size="sm" className={`${INFO_CARD} max-w-full overflow-x-auto gap-0 text-(length:--xy-text-sm)`}>
        <div>四柱来源：{pillarSourceLabel || "自动换算"}</div>
        {zhengchuan.ok ? (
          <>
            <div>四柱：{zhengchuan.input.yearGz} {zhengchuan.input.monthGz} {zhengchuan.input.dayGz} {zhengchuan.input.hourGz} · 性别：{zhengchuan.input.gender}</div>
            <div>
              农历：{lunarLabel(zhengchuan.lunar)}
              （{zhengchuan.lunarSource === "derived" ? "由四柱＋出生年反推" : "历法层显式输入"}）
              {zhengchuan.lunar.solar ? ` · 对应公历 ${zhengchuan.lunar.solar}` : ""}
              {" "}· 求测时辰：{zhengchuan.askGz}
            </div>
          </>
        ) : (
          <div style={MUTED}>正传完整起数暂无数据：{zhengchuan.reason}</div>
        )}
      </SharedCard>

      {zhengchuan.ok && b && (
        <>
          <SectionHeader title="正传起数 · 本命推算" className="mt-2.5 mb-1" />
          <SharedCard size="sm" className={`${INFO_CARD} max-w-full overflow-x-auto gap-0 text-(length:--xy-text-sm)`}>
            <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} >
              <thead>
                <tr><th style={TH}>#</th><th style={TH}>步骤</th><th style={TH}>输入</th><th style={TH}>查表/公式</th><th style={TH}>得数</th></tr>
              </thead>
              <tbody>
                {b.steps.map((s: TiebanStep, i: number) => (
                  <tr key={s.key}>
                    <td style={TD}>{i + 1}</td>
                    <td style={TD}>{s.label}</td>
                    <td style={TD}>{s.input}</td>
                    <td style={TD}>{s.table}</td>
                    <td style={TD}>{String(s.output)}</td>
                  </tr>
                ))}
              </tbody>
            </SharedTable>
          </SharedCard>

          <SectionHeader title="正传结论" className="mt-2.5 mb-1" />
          <SharedCard size="sm" className={`${INFO_CARD} max-w-full overflow-x-auto gap-0 text-(length:--xy-text-sm)`}>
            <div>考刻：{b.ke} · 本命数：{b.benMingShu} · 十二辟卦：{b.biGua || "—"}</div>
            <div>辟卦基数＋序数：{b.base != null ? `${b.base} ＋ ${b.xuShu}` : "—"}</div>
          </SharedCard>

          <SectionHeader title="本命条文" className="mt-2.5 mb-1" />
          <SharedCard size="sm" className={`${INFO_CARD} max-w-full overflow-x-auto gap-0 text-(length:--xy-text-sm)`}>
            {verseError ? <div style={MUTED}>条文库载入失败：{verseError}（条文号仍为实算结果）</div> : null}
            {!verses && !verseError ? <div style={MUTED}>条文库载入中：条文号已出，正文稍候。</div> : null}
            {benmingRows.length ? (
              <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} >
                <thead>
                  <tr><th style={TH}>项目</th><th style={TH}>条文号</th><th style={TH}>号段</th><th style={TH}>条文</th></tr>
                </thead>
                <tbody>
                  {benmingRows.map((r: TiebanBenmingRow, i: number) => (
                    <tr key={`${r.item}-${r.num}-${i}`}>
                      <td style={TD}>{r.item}</td>
                      <td style={TD}>{r.skipped ? "—" : r.num}</td>
                      <td style={TD}>{r.skipped ? "—" : r.segment}</td>
                      <td style={TD}>{r.skipped ? r.reason : (r.text || (verses ? "条文库未载此号正文" : "…"))}</td>
                    </tr>
                  ))}
                </tbody>
              </SharedTable>
            ) : (
              <div style={MUTED}>无本命条文数据。</div>
            )}
            <div style={{ ...MUTED, marginTop: 6 }}>
              条文库只载编号与正文，未载「宫部」元数据；上表「号段」按编号千位给出，可复核、不冒称宫名。
            </div>
          </SharedCard>

          {ln ? (
            <div>
              <SectionHeader title={<>流年条文（{ln.rows.length} 年全）</>} className="mt-2.5 mb-1" />
              <SharedCard size="sm" className={`${INFO_CARD} max-w-full overflow-x-auto gap-0 text-(length:--xy-text-sm)`}>
                <div>天四声（12 年一循环）：{ln.seq.join(" ")}</div>
                <div>后天命数：{ln.houTian} · 覆盖：{ln.rows.length} 年</div>
                
                  <SharedTable density="compact" containerProps={{"style":SCROLL}} >
                    <thead>
                      <tr><th style={TH}>虚岁</th><th style={TH}>干支</th><th style={TH}>天四声</th><th style={TH}>标记</th><th style={TH}>字母</th><th style={TH}>条文号</th><th style={TH}>条文</th></tr>
                    </thead>
                    <tbody>
                      {ln.rows.map((r: TiebanLiunianRow) => (
                        <tr key={r.age}>
                          <td style={TD}>{r.age}</td>
                          <td style={TD}>{r.gz}</td>
                          <td style={TD}>{r.tianSiSheng}</td>
                          <td style={TD}>{r.mark}</td>
                          <td style={TD}>{r.letter}</td>
                          <td style={TD}>{r.missing ? "原缺" : r.num}</td>
                          <td style={TD}>{r.missing ? "古籍原缺此格，不外推" : (verses ? (verses[String(r.num)] || "条文库未载此号正文") : "…")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </SharedTable>
                
              </SharedCard>
            </div>
          ) : null}

          {b.notes && b.notes.length ? (
            <div>
              <SectionHeader title="说明" className="mt-2.5 mb-1" />
              <SharedCard size="sm" className={`${INFO_CARD} max-w-full overflow-x-auto gap-0 text-(length:--xy-text-sm)`}>{b.notes.map((n: string, i: number) => <div key={i}>· {n}</div>)}</SharedCard>
            </div>
          ) : null}
        </>
      )}

      </>}
      {frameworkOnly && <SectionHeader title="铁板神数 · 可复原框架层" titleAs="h3" />}
      <div>四柱来源：{pillarSourceLabel || "自动换算"}{twinFen && twinFen !== "不分" ? ` · ${twinFen}` : ""}{adopted ? " · 过房对条" : ""}</div>
      <SectionHeader title="框架层（独立视图）" className="mt-2.5 mb-1" />
      <SharedCard size="sm" className={`${INFO_CARD} max-w-full overflow-x-auto gap-0 text-(length:--xy-text-sm)`}>
        <div>流派：{fw.schoolInfo.label}（主算柱 {fw.schoolInfo.zhuGan} · 卦数偏好 {fw.schoolInfo.guaPref} · 条文 {fw.schoolInfo.tiaowen}）</div>
        <div>刻制：{fw.keSystemInfo.label}（{fw.keSystemInfo.note}）· 三元：{fw.sanyuanLabel}</div>
        {requestedKeSystemLabel && !WIRED_KE_SYSTEMS.includes(requestedKeSystemLabel) && (
          <div style={MUTED}>
            {UNWIRED_KE_SYSTEMS.includes(requestedKeSystemLabel)
              ? `当前暂不支持「${requestedKeSystemLabel}」，仅提供清八刻、明百刻、十二刻斗宫三制，`
              : `「${requestedKeSystemLabel}」暂未收录（仅设清八刻、明百刻、十二刻斗宫三制），`}
            按{fw.keSystemInfo.label}体系排盘。
          </div>
        )}
        <div>九十六局：{fw.ju ? `${fw.ju.label} · ${fw.keSystemInfo.juStruct}` : "暂无数据"}</div>
      </SharedCard>

      <SectionHeader title="考刻六亲" className="mt-2.5 mb-1" />
      <SharedCard size="sm" className={`${INFO_CARD} max-w-full overflow-x-auto gap-0 text-(length:--xy-text-sm)`}>
        <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} style={{width: "100%"}}>
          <thead>
            <tr><th>柱位</th><th>干支</th><th>六亲</th><th>太玄</th><th>备注</th></tr>
          </thead>
          <tbody>
            {fw.liuQin.map((q) => (
              <tr key={q.label}>
                <td>{q.label}</td>
                <td>{q.ganzhi}{q.shengxiao ? `（属${q.shengxiao}）` : ""}</td>
                <td>{q.liuqin}</td>
                <td>干{q.taixuanGan}/支{q.taixuanZhi}</td>
                <td style={MUTED}>{q.note}</td>
              </tr>
            ))}
          </tbody>
        </SharedTable>
        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          <span>八刻天干：</span>
          {fw.eightKe.map((k) => (
            <Badge
              key={k.ke}
              variant={k.active ? "secondary" : "outline"}
              className="font-normal"
            >
              {["初", "二", "三", "四", "五", "六", "七", "八"][k.ke - 1]}刻{k.gan}{k.active ? "（考刻）" : ""}
            </Badge>
          ))}
        </div>
      </SharedCard>

      <SectionHeader title="八卦滚" className="mt-2.5 mb-1" />
      <SharedCard size="sm" className={`${INFO_CARD} max-w-full overflow-x-auto gap-0 text-(length:--xy-text-sm)`}>
        <div>框架起卦（太玄配数）：{fw.baseGua.name} · 框架数序：{fw.frameworkNum}</div>
        <div>
          三元取数（{fw.sanyuanLabel}）：权重 {fw.roll.weight}；变爻余（÷9）{fw.roll.bianYao9.remainder}→{fw.roll.bianYao9.pos}·{fw.roll.bianYao9.ying}爻；
          （÷6）{fw.roll.bianYao6.remainder}→{fw.roll.bianYao6.pos}爻
        </div>
        <div>八卦滚八卦：{fw.roll.seq.map((g) => g.name).join("、")}</div>
        <div style={MUTED}>每卦滚 6 条、8 卦共 48 条为结构总量；具体条文号由坤集密码表定，本框架层仅示结构推演。</div>
      </SharedCard>

      <SectionHeader title="批断顺序" className="mt-2.5 mb-1" />
      <SharedCard size="sm" className={`${INFO_CARD} max-w-full overflow-x-auto gap-0 text-(length:--xy-text-sm)`}>{fw.piduan.map((p, i: number) => `${i + 1}.${p.name}（${p.pillar}）`).join(" → ")}</SharedCard>

      <SectionHeader title="借用子系统" className="mt-2.5 mb-1" />
      <SharedCard size="sm" className={`${INFO_CARD} max-w-full overflow-x-auto gap-0 text-(length:--xy-text-sm)`}>
        {fw.subsystems.map((s) => (
          <div key={s.name}>{s.name}：{s.struct}（源 {s.source}）</div>
        ))}
      </SharedCard>

      <p className="shusuan-corpus-note">
        框架边界：当前呈现可复原框架实算（太玄配数 / 八刻 / 八卦滚 / 九十六局）；古籍秘传未公开部分不作臆推，原缺之格显式标示「原缺」。
      </p>
    </section>
  );
}

