import { Table } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { buildScanRecommendation } from "../../platform/election";
import type { MundaneSetResult, PdHit, ReturnSetResult } from "../../platform/election/electionNative";
import {
  GRADE_DESC,
  GRADE_TONE,
  SEV_CN,
  VERD_CN,
  VERD_COLOR,
  cellStyle,
  noteColor,
  noteMark,
  noteStyle,
  paneStyle,
  type ElectionChartResult,
  type ElectionConsiderationItem,
  type ElectionJudgment,
  type ElectionNote,
  type ElectionScanState,
} from "./electionTypes";
import { ElectionTabs } from "./ElectionTabs";
import { DignityTable } from "./ElectionReferenceTables";

export interface ElectionJudgmentViewProps {
  j: ElectionJudgment;
  tab: string;
  setTab: (next: string) => void;
  referenceLayout: boolean;
  topicFallbackId?: string;
  sameAsNatal: boolean;
  judgedMoment: string | null;
  natalResult: ElectionChartResult | null;
  natalParams: Record<string, unknown> | null;
  activeMoment: string;
  effectiveMoment: string | null;
  hasGeo: boolean;
  transitNotes: ElectionNote[];
  timelordNotes: ElectionNote[];
  returns: ReturnSetResult | null;
  returnsBusy: boolean;
  returnsError: string;
  returnNotes: ElectionNote[];
  onFetchReturns: () => void;
  pdHits: PdHit[] | null;
  pdBusy: boolean;
  pdError: string;
  onFetchPd: () => void;
  mundaneData: MundaneSetResult | null;
  mundaneBusy: boolean;
  mundaneError: string;
  onFetchMundane: () => void;
  scanState: ElectionScanState;
  onRunScan: (mode: "hours" | "days") => void;
  onCancelScan: () => void;
  onApplyScanCandidate: (moment: string) => void;
}

const JUDGMENT_TABS: ReadonlyArray<readonly [string, string]> = [
  ["overall", "总评"], ["flags", "红线"], ["sections", "分项"], ["dignity", "尊贵强弱"],
  ["lots", "阿拉伯点"], ["considerations", "择前考量"], ["timing", "应期"], ["heshen", "合参"], ["advice", "建议"],
];

export function ElectionJudgmentView(props: ElectionJudgmentViewProps) {
  const {
    j, tab, setTab, referenceLayout, topicFallbackId, sameAsNatal, judgedMoment,
    natalResult, natalParams, activeMoment, effectiveMoment, hasGeo,
    transitNotes, timelordNotes, returns, returnsBusy, returnsError, returnNotes,
    pdHits, pdBusy, pdError, mundaneData, mundaneBusy, mundaneError, scanState,
  } = props;

  const considerationGroups: ReadonlyArray<readonly [string, ElectionConsiderationItem[]]> = [
    ["判断前的考量（1647 印本十条）", j.considerations.lilly],
    ["月之十损（1653 复原本）", j.considerations.ramesey],
    ["考量书要点（13 世纪）", j.considerations.bonatti],
  ];

  return (
    <>
      <ElectionTabs value={tab} onChange={setTab} label="择日判定页签" noWrap={referenceLayout} items={JUDGMENT_TABS}>
        {(!referenceLayout || tab === "overall") && (
          <section style={paneStyle} aria-label="择日盘判定">
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span style={{ fontSize: 26, fontWeight: 700, color: GRADE_TONE[j.overall.gradeCn] || "var(--xy-text-secondary)" }}>
                {j.overall.score}<small style={{ fontSize: 12 }}> /100</small>
              </span>
              <span style={{
                padding: "2px 10px", borderRadius: 999,
                background: `color-mix(in srgb, ${GRADE_TONE[j.overall.gradeCn] || "var(--xy-text-secondary)"} 15%, transparent)`,
                border: `1px solid color-mix(in srgb, ${GRADE_TONE[j.overall.gradeCn] || "var(--xy-text-secondary)"} 38%, transparent)`,
                color: GRADE_TONE[j.overall.gradeCn] || "var(--xy-text)", fontSize: 12, fontWeight: 600,
              }}>
                {j.overall.gradeCn}
              </span>
              <span style={noteStyle}>{GRADE_DESC[j.overall.grade] || ""}</span>
            </div>
            <div style={{ fontSize: 13 }}>{j.overall.headline}</div>
            <div style={noteStyle}>{j.overall.no_perfect_chart_note}</div>
            <div style={noteStyle}>起盘时刻：{j.castMoment}</div>
          </section>
        )}

        {tab === "overall" ? (
          <section style={paneStyle} aria-label="择日总评">
            <div style={{ display: "grid", gap: 6 }}>
              {j.sections.map((s) => (
                <div key={s.key} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5 }}>
                  <span style={{ width: 110 }}>{s.title}</span>
                  <span style={{ flex: 1, height: 6, borderRadius: 3, background: "rgba(148,163,184,.22)", overflow: "hidden" }}>
                    <i style={{ display: "block", width: `${s.score}%`, height: "100%", background: VERD_COLOR[s.verdict] || "var(--xy-info)" }} />
                  </span>
                  <span style={{ width: 28, textAlign: "right" }}>{s.score}</span>
                </div>
              ))}
            </div>
            <div style={noteStyle}>加权得分 {j.base}，红线扣分 {j.penalty}，总评 {j.overall.score}。触发本事项的严重红线时，判为不宜。</div>
          </section>
        ) : null}

        {tab === "flags" ? (
          <section style={paneStyle} aria-label="择日红线">
            {j.hard_flags.length === 0
              ? <div style={{ fontSize: 13 }}>✓ 未命中任何红线，无明显硬伤。</div>
              : j.hard_flags.map((f, i) => (
                <div key={i} style={{ fontSize: 12.5 }}>
                  <span style={{ padding: "1px 8px", borderRadius: 999, background: "rgba(148,163,184,.25)", marginRight: 6 }}>{SEV_CN[f.severity] || f.severity}</span>
                  {f.message}
                </div>
              ))}
          </section>
        ) : null}

        {tab === "sections" ? (
          <section style={paneStyle} aria-label="择日分项">
            {j.sections.map((s) => (
              <div key={s.key} style={{ display: "grid", gap: 3 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>
                  {s.title} <span style={{ color: VERD_COLOR[s.verdict] || "var(--xy-info)", fontWeight: 400 }}>{VERD_CN[s.verdict] || s.verdict}</span>
                  <span style={{ opacity: 0.6, fontWeight: 400 }}> {s.score}/100</span>
                </div>
                {(s.findings || []).length
                  ? (s.findings || []).map((f, i) => (
                    <div key={i} style={{ fontSize: 12.5, color: f.polarity === "positive" ? "var(--xy-success)" : f.polarity === "negative" ? "var(--xy-danger)" : "inherit" }}>
                      {f.polarity === "positive" ? "▲" : f.polarity === "negative" ? "▼" : "·"} {String(f.text_zh || f.message || "").replace("光线/体,后端判定", "光线或本体")}
                    </div>
                  ))
                  : <div style={noteStyle}>无特别证词，状态平平。</div>}
              </div>
            ))}
            <div style={{ display: "grid", gap: 4, marginTop: 6 }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>用事专属条件（{j.topic.cn}）满足 {j.topicPack.passed}/{j.topicPack.total}</div>
              {j.topicPack.items.map((it, i) => (
                <div key={i} style={{ fontSize: 12.5, color: it.pass ? "var(--xy-success)" : "var(--xy-danger)" }}>
                  {it.pass ? "✓" : "✗"} <b>{it.kind === "avoid" ? "忌" : "宜"}</b>：{it.label}
                </div>
              ))}
              {j.topicPack.notes ? <div style={noteStyle}>{j.topicPack.notes}</div> : null}
            </div>
          </section>
        ) : null}

        {tab === "dignity" ? (
          <section style={paneStyle} aria-label="择日尊贵强弱"><DignityTable j={j} /></section>
        ) : null}

        {tab === "lots" ? (
          <section style={paneStyle} aria-label="择日阿拉伯点">
            <div style={noteStyle}>各点以「上升＋X−Y」计算，折算为 0° 至 360° 的黄经。夜生按各点规则决定是否交换 X、Y。精神点是福点关于上升点的镜像。</div>
            <div style={{ overflowX: "auto" }}>
              <Table density="compact" stickyHeader stickyFirstColumn containerProps={{ role: "region", tabIndex: 0, "aria-label": "择日资料表，可滚动" }} style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
                <thead><tr style={{ opacity: 0.65, textAlign: "left" }}>
                  <th style={cellStyle}>点</th><th style={cellStyle}>位置</th><th style={cellStyle}>宫</th><th style={cellStyle}>定位星</th><th style={cellStyle}>司掌</th>
                </tr></thead>
                <tbody>
                  {j.facts.lots.hermetic.concat(j.facts.lots.topical).map((r) => (
                    <tr key={r.id} style={{ fontWeight: (j.facts.topicLotIds || []).indexOf(r.id) >= 0 ? 600 : 400 }}>
                      <td style={cellStyle}>{r.cn}{(j.facts.topicLotIds || []).indexOf(r.id) >= 0 ? "（本用事）" : ""}</td>
                      <td style={cellStyle}>{r.signCn} {r.signlon}°</td>
                      <td style={cellStyle}>{r.house ? `${r.house} 宫` : "—"}</td>
                      <td style={cellStyle}>{r.dispositorCn}</td>
                      <td style={cellStyle}><span style={{ opacity: 0.75 }}>{r.use}</span></td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          </section>
        ) : null}

        {tab === "considerations" ? (
          <section style={paneStyle} aria-label="择日择前考量">
            <div style={{ fontSize: 13 }}>本盘可判性：<b>{j.considerations.verdictCn}</b>（命中 {j.considerations.hitCount} 条）</div>
            {j.considerations.astrologer7th.length ? (
              <div style={{ fontSize: 12.5, color: "var(--xy-danger)" }}>第 7 宫＝占星师：{j.considerations.astrologer7th.map((x) => x.title).join("；")}——判读可靠性受扰（提示，不计入择吉分）。</div>
            ) : null}
            {considerationGroups.map(([title, rows]) => (
              <div key={title} style={{ display: "grid", gap: 3 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{title}</div>
                {rows.map((it, i) => (
                  <details key={it.key + i}>
                    <summary style={{ fontSize: 12.5, cursor: "pointer", color: it.severity === "info" ? "inherit" : it.hit ? "var(--xy-danger)" : "var(--xy-success)" }}>
                      {it.severity === "info" ? "·" : it.hit ? "✗" : "✓"} {it.title}{it.detail ? `（${it.detail}）` : ""}
                    </summary>
                    <div style={noteStyle}>{it.meaning}{!it.hit && it.severity !== "info" ? "（本盘未命中）" : ""}</div>
                  </details>
                ))}
              </div>
            ))}
          </section>
        ) : null}

        {tab === "timing" ? (
          <section style={paneStyle} aria-label="择日应期">
            <div style={{ fontSize: 13, fontWeight: 600 }}>月亮入相位（应期：约 1°≈1 时间单位）</div>
            {j.timing.length
              ? j.timing.map((t, i) => <div key={i} style={{ fontSize: 12.5 }}>· 月亮 → {t.otherCn} {t.angle}°（尚差 {t.orb != null ? Number(t.orb).toFixed(1) : "—"}°）</div>)
              : <div style={noteStyle}>月亮无紧密入相位（或已空亡）。</div>}
            {j.crisis ? <div style={{ fontSize: 12.5 }}>{j.crisis.text}</div> : null}
            <div style={noteStyle}>把择日盘当事件本命盘：宫内星＝初期，宫主星＝后期；多个相位在同一时段成正相位 → 该期影响显著。</div>
          </section>
        ) : null}

        {tab === "heshen" ? (
          <section style={paneStyle} aria-label="择日合参">
            <div style={noteStyle}>合参结合本命过运、时主吉运期、回归盘与主限，以及时势盘。</div>
            <div style={{ ...paneStyle, gap: 6 }} aria-label="合参一·本命过运">
              <div style={{ fontSize: 13, fontWeight: 600 }}>一 · 本命过运（择日盘行星 → 本命敏感点）</div>
              {sameAsNatal ? <div style={{ ...noteStyle, color: "var(--xy-warning)" }}>○ 本命与择日同刻（{judgedMoment}）：不做自相对过运算。请在上方设另一个择日时刻并重排。</div>
                : !natalResult ? <div style={{ ...noteStyle, color: "var(--xy-warning)" }}>请选择要合参的本命盘。</div>
                : !j.natal || !j.natal.available ? <div style={{ ...noteStyle, color: "var(--xy-warning)" }}>未能生成本命合参，请核对本命盘与择日盘。</div>
                : transitNotes.length ? transitNotes.map((n, i) => <div key={`n${i}`} style={{ fontSize: 12.5, color: noteColor(n.pol) }}>{noteMark(n.pol)} {n.text}</div>)
                : <div style={noteStyle}>未见明显过运合参要点。</div>}
            </div>
            <div style={{ ...paneStyle, gap: 6 }} aria-label="合参二·时主吉运期">
              <div style={{ fontSize: 13, fontWeight: 600 }}>二 · 时主吉运期（年/月/日限 · 法达大运子运 · ZR L1/L2）</div>
              {sameAsNatal ? <div style={{ ...noteStyle, color: "var(--xy-warning)" }}>○ 本命与择日同刻：时主段不适用。</div>
                : !natalResult ? <div style={{ ...noteStyle, color: "var(--xy-warning)" }}>○ 请先选择本命盘。</div>
                : !j.natal || !j.natal.available ? <div style={{ ...noteStyle, color: "var(--xy-warning)" }}>○ 暂无数据：时主段未解（缺本命出生数据）。</div>
                : timelordNotes.length ? timelordNotes.map((n, i) => <div key={`t${i}`} style={{ fontSize: 12.5, color: noteColor(n.pol) }}>{noteMark(n.pol)} {n.text}</div>)
                : <div style={noteStyle}>本命出生数据不足，时主段未解。</div>}
              <div style={noteStyle}>法达夜序与 ZR 释放点可在下方「流派口径」切换。</div>
            </div>
            <div style={{ ...paneStyle, gap: 8 }} aria-label="合参三·回归盘与主限">
              <div style={{ fontSize: 13, fontWeight: 600 }}>三 · 回归盘与主限（按需拉取）</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Button size="sm" disabled={returnsBusy || !natalResult || !natalParams || !activeMoment || !hasGeo} onClick={props.onFetchReturns} variant="outline" type="button">
                  {returnsBusy ? "求日/月返中…" : returns ? "重拉日/月返盘" : "拉日/月返盘"}
                </Button>
                <Button size="sm" disabled={pdBusy || !natalParams || !activeMoment} onClick={props.onFetchPd} variant="outline" type="button">
                  {pdBusy ? "求主限命中…" : pdHits ? "重拉主限命中" : "拉主限命中"}
                </Button>
              </div>
              {!natalResult || !natalParams ? (
                <div style={{ ...noteStyle, color: "var(--xy-warning)" }}>○ 暂无数据：{!natalResult ? "请先选择本命盘" : "请补齐本命出生日期、时刻、时区和经纬度"}</div>
              ) : !hasGeo ? <div style={{ ...noteStyle, color: "var(--xy-warning)" }}>○ 暂无数据：缺择日时区/经纬度。</div> : null}
              {returnsError ? <p role="alert" style={{ ...noteStyle, color: "var(--xy-danger)" }}>{returnsError}</p> : null}
              {returns ? (
                returnNotes.length ? returnNotes.map((n, i) => <div key={`r${i}`} style={{ fontSize: 12.5, color: noteColor(n.pol) }}>{noteMark(n.pol)} {n.text}</div>)
                  : <div style={noteStyle}>回归盘已取数，但未见明显利钝要点。</div>
              ) : <div style={noteStyle}>尚未拉取：日返 365.25 日、月返 27.3 恒星月（还度），按择日时刻回推最近一次精确回归。</div>}
              {pdError ? <p role="alert" style={{ ...noteStyle, color: "var(--xy-danger)" }}>{pdError}</p> : null}
              {pdHits ? (
                pdHits.length ? (
                  <div style={{ display: "grid", gap: 3 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600 }}>择日日期前后主限命中（±240 日内最近 {pdHits.length} 条）</div>
                    {pdHits.map((h, i) => (
                      <div key={`pd${i}`} style={{ fontSize: 12, fontFamily: "ui-monospace,monospace" }}>
                        · {h.date}（{h.deltaDays >= 0 ? "+" : ""}{h.deltaDays} 日）：{h.significator} ← {h.promissor}{h.method ? `（${h.method}）` : ""}
                      </div>
                    ))}
                  </div>
                ) : <div style={noteStyle}>择日前后 240 日内无主限命中。</div>
              ) : <div style={noteStyle}>查询使用「流派口径」中的时间钥匙。</div>}
            </div>
            <div style={{ ...paneStyle, gap: 8 }} aria-label="合参四·时势合参">
              <div style={{ fontSize: 13, fontWeight: 600 }}>四 · 时势合参（入宫/朔望/食盘）</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Button size="sm" disabled={mundaneBusy || !activeMoment || !hasGeo} onClick={props.onFetchMundane} variant="outline" type="button">
                  {mundaneBusy ? "拉时势盘中…" : mundaneData ? "重拉时势盘" : "拉时势盘合参"}
                </Button>
              </div>
              {mundaneError ? <p role="alert" style={{ ...noteStyle, color: "var(--xy-danger)" }}>{mundaneError}</p> : null}
              {mundaneData ? (
                <>
                  {j.mundane && j.mundane.available ? (
                    j.mundane.notes.length ? j.mundane.notes.map((n, i) => <div key={`m${i}`} style={{ fontSize: 12.5, color: noteColor(n.pol) }}>{noteMark(n.pol)} {n.text}</div>)
                      : <div style={noteStyle}>未见明显时势合参要点。</div>
                  ) : <div style={noteStyle}>时势盘已取数，但无可用事件盘参与合参。</div>}
                  {mundaneData.missing.length ? <div style={{ ...noteStyle, color: "var(--xy-warning)" }}>○ 暂无数据：{mundaneData.missing.join("；")}</div> : null}
                  <div style={{ ...noteStyle, opacity: 0.8 }}>
                    事件时刻：新月 {mundaneData.events.newMoon || "—"} · 满月 {mundaneData.events.fullMoon || "—"} · 食 {mundaneData.events.eclipse || "—"} · 春分 {mundaneData.events.ingress || "—"}
                  </div>
                </>
              ) : <div style={noteStyle}>尚未拉取：近 45 日新月/满月、近 220 日日/月食与当年春分入宫盘，均为真实星历 + 逐事件排盘。</div>}
            </div>
          </section>
        ) : null}

        {tab === "advice" ? (
          <section style={paneStyle} aria-label="择日建议">
            {j.recommendations.map((r, i) => <div key={i} style={{ fontSize: 12.5 }}>· {r}</div>)}
          </section>
        ) : null}
      </ElectionTabs>

      {(!referenceLayout || scanState.busy || scanState.result || scanState.error) && (
        <section style={paneStyle} aria-label="择日择优扫描">
          <h3 style={{ margin: 0, fontSize: 14 }}>择优扫描</h3>
          <div style={noteStyle}>比较本日 6:00–22:00 的整点时刻，或未来 14 天的同一时刻。</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Button size="sm" aria-label="本日逐时择优" disabled={scanState.busy || !effectiveMoment || !hasGeo} onClick={() => props.onRunScan("hours")} variant="outline" type="button">
              {scanState.busy && scanState.mode === "hours" ? "扫描中…" : "本日逐时择优（6:00–22:00）"}
            </Button>
            <Button size="sm" aria-label="未来14日择优" disabled={scanState.busy || !effectiveMoment || !hasGeo} onClick={() => props.onRunScan("days")} variant="outline" type="button">
              {scanState.busy && scanState.mode === "days" ? "扫描中…" : "未来 14 日择优"}
            </Button>
            {scanState.busy ? <Button size="sm" aria-label="取消择优扫描" onClick={props.onCancelScan} variant="outline" type="button">取消</Button> : null}
          </div>
          {!effectiveMoment || !hasGeo ? <div style={{ ...noteStyle, color: "var(--xy-warning)" }}>○ 暂无数据：扫描需要择日日期/时刻与时区/经纬度。</div> : null}
          {scanState.busy ? <div role="status" aria-label="择优扫描进度">已排盘 {scanState.done}/{scanState.total || "…"} 个候选…</div> : null}
          {scanState.error ? <p role="alert" style={{ ...noteStyle, color: "var(--xy-danger)" }}>{scanState.error}</p> : null}
          {scanState.result ? (
            <div style={{ display: "grid", gap: 6 }}>
              <div style={{ fontSize: 12.5 }}>
                {buildScanRecommendation(scanState.result.rows)}
                {scanState.result.cancelled ? ` 已取消：完成 ${scanState.result.done}/${scanState.result.total} 个候选。` : ""}
                {scanState.result.errors.length ? ` 失败 ${scanState.result.errors.length} 个候选（见下）。` : ""}
              </div>
              {scanState.result.rows.length ? (
                <div style={{ overflowX: "auto" }}>
                  <Table density="compact" stickyHeader stickyFirstColumn containerProps={{ role: "region", tabIndex: 0, "aria-label": "择日资料表，可滚动" }} style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
                    <thead><tr style={{ opacity: 0.65, textAlign: "left" }}>
                      <th style={cellStyle}>#</th><th style={cellStyle}>时刻</th><th style={cellStyle}>分</th>
                      <th style={cellStyle}>等级</th><th style={cellStyle}>严重/较重</th><th style={cellStyle}>操作</th>
                    </tr></thead>
                    <tbody>
                      {scanState.result.rows.map((row, i) => (
                        <tr key={`${row.moment}-${row.idx}`}>
                          <td style={cellStyle}>{i + 1}</td><td style={cellStyle}>{row.label}</td>
                          <td style={{ ...cellStyle, fontWeight: 600 }}>{row.score}</td><td style={cellStyle}>{row.grade}</td>
                          <td style={cellStyle}>{row.crit}/{row.high}</td>
                          <td style={cellStyle}>
                            <Button size="sm" aria-label={`用此刻 ${row.moment}`} onClick={() => props.onApplyScanCandidate(row.moment)} variant="outline" type="button">用此刻</Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </div>
              ) : <div style={noteStyle}>窗口内无成功候选（不生成示意分数）。</div>}
              {scanState.result.errors.length ? (
                <div style={{ display: "grid", gap: 2 }}>
                  {scanState.result.errors.map((e, i) => (
                    <div key={`${e.moment}-${i}`} style={{ ...noteStyle, color: "var(--xy-warning)" }}>○ {e.label}：暂无数据（{e.message}）</div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      )}

      {!referenceLayout && (
        <section style={paneStyle} aria-label="择日流派口径">
          <h3 style={{ margin: 0, fontSize: 14 }}>流派口径（{j.westSchool.cn}）</h3>
          {j.calibre.summary.map((s, i) => <div key={i} style={noteStyle}>· {s}</div>)}
          <div style={noteStyle}>用事：{j.topic.cn}（{j.topic.topic_id || topicFallbackId}）；起盘象征：{j.castMoment}</div>
        </section>
      )}
    </>
  );
}
