import { Table } from "@/components/ui/table";
import { useMemo } from "react";
import {
  CHALDEAN_TERMS_DAY,
  CHALDEAN_TERMS_NIGHT,
  EGYPTIAN_DAYS,
  EGYPTIAN_TERMS,
  FACES,
  FIXED_STARS,
  LUNAR_MANSIONS,
  PLANETS,
  PTOLEMAIC_TERMS,
  SIGN_EN,
  SIGN_ORDER,
  SIGNS,
  TETRABIBLOS_TERMS,
  THEMA_MUNDI,
  THEMA_MUNDI_ASPECT_LESSONS,
  THEMA_MUNDI_NOTES,
  accidentalTable,
  essentialMatrix,
} from "../../platform/election";
import {
  cellStyle,
  hourRuler,
  noteStyle,
  paneStyle,
  type ElectionJudgment,
  type ElectionSignInfo,
} from "./electionTypes";
import { ElectionTabs } from "./ElectionTabs";

interface EssentialRow {
  key: string;
  cn: string;
  signCn: string;
  signlon?: number;
  domicile?: boolean;
  exaltation?: boolean;
  triplicity?: boolean;
  triplicityPart?: boolean;
  term?: boolean;
  face?: boolean;
  detriment?: boolean;
  fall?: boolean;
  peregrine?: boolean;
  score: number;
}

interface AccidentalRow {
  key: string;
  cn: string;
  total: number;
  items?: Array<{ score: number; text_zh: string }>;
}

interface ThemaMundiRow {
  pos: string | number;
  signCn: string;
  cn: string;
  note: string;
}

type TermSegment = [string, number, number];
type TermTable = Record<string, TermSegment[]>;

interface LunarMansionRow {
  n: number;
  name: string;
  alt: string;
  nature: string;
  use: string;
  good?: boolean;
}

interface FixedStarRow {
  name_en: string;
  name_cn: string;
  royal?: { watcher: string } | null;
  behenian?: { gem?: string; herb?: string; use: string } | null;
}

export function DignityTable({ j }: { j: ElectionJudgment }) {
  const ess = useMemo(() => essentialMatrix(j.facts, j.calibre.eff) as EssentialRow[], [j]);
  const acc = useMemo(() => accidentalTable(j.facts, j.calibre.eff) as AccidentalRow[], [j]);
  const dot = (v: unknown) => (v ? "●" : "");
  return (
    <>
      <div style={{ overflowX: "auto" }}>
        <Table density="compact" stickyHeader stickyFirstColumn containerProps={{ role: "region", tabIndex: 0, "aria-label": "择日资料表，可滚动" }} style={{ width: "100%", fontSize: 12, borderCollapse: "collapse", textAlign: "center" }}>
          <thead><tr style={{ opacity: 0.65 }}>
            <th style={{ textAlign: "left", ...cellStyle }}>星</th><th style={cellStyle}>落座</th><th style={cellStyle}>庙</th><th style={cellStyle}>旺</th>
            <th style={cellStyle}>三分</th><th style={cellStyle}>界</th><th style={cellStyle}>面</th><th style={cellStyle}>陷</th><th style={cellStyle}>弱</th><th style={cellStyle}>外来</th><th style={cellStyle}>小计</th>
          </tr></thead>
          <tbody>
            {ess.map((r) => (
              <tr key={r.key}>
                <td style={{ textAlign: "left", ...cellStyle }}>{r.cn}</td>
                <td style={cellStyle}>{r.signCn} {r.signlon !== undefined ? `${Math.floor(r.signlon)}°` : ""}</td>
                <td style={cellStyle}>{dot(r.domicile)}</td><td style={cellStyle}>{dot(r.exaltation)}</td>
                <td style={cellStyle}>{r.triplicity ? "●" : r.triplicityPart ? "共" : ""}</td>
                <td style={cellStyle}>{dot(r.term)}</td><td style={cellStyle}>{dot(r.face)}</td>
                <td style={cellStyle}>{dot(r.detriment)}</td><td style={cellStyle}>{dot(r.fall)}</td><td style={cellStyle}>{dot(r.peregrine)}</td>
                <td style={{ ...cellStyle, fontWeight: 600 }}>{r.score > 0 ? "+" : ""}{r.score}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
      <div style={{ display: "grid", gap: 2 }}>
        {acc.map((r) => (
          <details key={r.key}>
            <summary style={{ fontSize: 12.5, cursor: "pointer" }}>
              <b>{r.cn}</b> 偶然合计 <span style={{ fontWeight: 700, color: r.total > 0 ? "var(--xy-success)" : r.total < 0 ? "var(--xy-danger)" : "inherit" }}>{r.total > 0 ? "+" : ""}{r.total}</span>
            </summary>
            {(r.items || []).map((it, i) => (
              <div key={i} style={{ fontSize: 11.5, color: it.score > 0 ? "var(--xy-success)" : "var(--xy-danger)" }}>{it.text_zh}</div>
            ))}
          </details>
        ))}
      </div>
    </>
  );
}

const SHORT_PLANET: Record<string, string> = { sun: "日", moon: "月", mercury: "水", venus: "金", mars: "火", jupiter: "木", saturn: "土" };

export function ReferenceTables({ tab, setTab, compact = false }: { tab: string; setTab: (t: string) => void; compact?: boolean }) {
  const short = (k: string) => SHORT_PLANET[k] || k;
  const cellB = { padding: "3px 5px", borderTop: "1px dashed rgba(148,163,184,.2)" } as const;
  const tableStyle = { width: "100%", fontSize: 12, borderCollapse: "collapse", textAlign: "center" } as const;
  const tabs = [["thema", "世界盘"], ["terms", "三系界表"], ["faces", "36 面"], ["hours", "行星时"], ["mansions", "28 宿"], ["behenian", "Behenian 15"], ["egyptian", "埃及凶日"]] as const;
  const signsMap = SIGNS as Record<string, ElectionSignInfo>;
  const signOrder = SIGN_ORDER as string[];
  const signEn = SIGN_EN as string[];
  const planetsMap = PLANETS as Record<string, { cn: string }>;
  const facesMap = FACES as Record<string, string[]>;
  const egyptianDays = EGYPTIAN_DAYS as Record<number, Array<string | number>>;

  const termSets: ReadonlyArray<readonly [string, TermTable]> = [
    ["埃及界（实务主流）", EGYPTIAN_TERMS as TermTable],
    ["托勒密界·经典传本", PTOLEMAIC_TERMS as TermTable],
    ["托勒密界·校勘本", TETRABIBLOS_TERMS as TermTable],
  ];
  const chaldeanSets: ReadonlyArray<readonly [string, TermTable]> = [
    ["迦勒底界（重构·昼）", CHALDEAN_TERMS_DAY as TermTable],
    ["迦勒底界（重构·夜=土水互换）", CHALDEAN_TERMS_NIGHT as TermTable],
  ];

  return (
    <section style={paneStyle} aria-label="择日表格速查">
      <ElectionTabs value={tab} onChange={setTab} label="择日表格速查页签" noWrap={compact} items={tabs}>
        {tab === "thema" ? (
          <div style={{ overflowX: "auto" }}>
            <Table density="compact" stickyHeader stickyFirstColumn containerProps={{ role: "region", tabIndex: 0, "aria-label": "择日资料表，可滚动" }} style={tableStyle}>
              <thead><tr style={{ opacity: 0.65 }}><th style={cellB}>位</th><th style={cellB}>座</th><th style={cellB}>星</th><th style={cellB}>说明</th></tr></thead>
              <tbody>{(THEMA_MUNDI as ThemaMundiRow[]).map((r) => (
                <tr key={r.pos}><td style={cellB}>{r.pos}</td><td style={cellB}>{r.signCn} 15°</td><td style={{ ...cellB, fontWeight: 600 }}>{r.cn}</td><td style={{ ...cellB, textAlign: "left" }}>{r.note}</td></tr>
              ))}</tbody>
            </Table>
            <div style={{ marginTop: 6 }}>{(THEMA_MUNDI_ASPECT_LESSONS as string[]).map((t, i) => <div key={i} style={noteStyle}>· {t}</div>)}</div>
            {(THEMA_MUNDI_NOTES as string[]).map((t, i) => <div key={`n${i}`} style={noteStyle}>{t}</div>)}
          </div>
        ) : null}
        {tab === "terms" ? (
          <div style={{ overflowX: "auto" }}>
            {termSets.map(([title, table]) => (
              <div key={title}>
                <div style={{ fontSize: 12.5, fontWeight: 600 }}>{title}</div>
                <Table density="compact" stickyHeader stickyFirstColumn containerProps={{ role: "region", tabIndex: 0, "aria-label": "择日资料表，可滚动" }} style={tableStyle}>
                  <thead><tr style={{ opacity: 0.65 }}><th style={cellB}>座</th>{[1, 2, 3, 4, 5].map((i) => <th key={i} style={cellB}>界{i}</th>)}</tr></thead>
                  <tbody>{signOrder.map((sg) => (
                    <tr key={sg}><td style={{ ...cellB, fontWeight: 600 }}>{signsMap[sg].cn}</td>
                      {(table[sg] || []).map((seg, i) => <td key={i} style={cellB}>{short(seg[0])} {seg[1]}–{seg[2]}</td>)}
                    </tr>
                  ))}</tbody>
                </Table>
                <div style={{ height: 8 }} />
              </div>
            ))}
            {chaldeanSets.map(([title, table]) => (
              <div key={title}>
                <div style={{ fontSize: 12.5, fontWeight: 600 }}>{title}</div>
                <Table density="compact" stickyHeader stickyFirstColumn containerProps={{ role: "region", tabIndex: 0, "aria-label": "择日资料表，可滚动" }} style={tableStyle}>
                  <thead><tr style={{ opacity: 0.65 }}><th style={cellB}>座</th><th style={cellB}>0–8</th><th style={cellB}>8–15</th><th style={cellB}>15–21</th><th style={cellB}>21–26</th><th style={cellB}>26–30</th></tr></thead>
                  <tbody>{signOrder.map((sg, i) => (
                    <tr key={sg}><td style={{ ...cellB, fontWeight: 600 }}>{signsMap[sg].cn}</td>
                      {(table[signEn[i]] || []).map((seg, k) => <td key={k} style={cellB}>{short(String(seg[0]).toLowerCase())}</td>)}
                    </tr>
                  ))}</tbody>
                </Table>
                <div style={{ height: 8 }} />
              </div>
            ))}
            <div style={noteStyle}>迦勒底界无传世古表，为「口述规则＋三分逻辑」之忠实重构；界不跨座连续。</div>
          </div>
        ) : null}
        {tab === "faces" ? (
          <Table density="compact" stickyHeader stickyFirstColumn containerProps={{ role: "region", tabIndex: 0, "aria-label": "择日资料表，可滚动" }} style={tableStyle}>
            <thead><tr style={{ opacity: 0.65 }}><th style={cellB}>座</th><th style={cellB}>0–10°</th><th style={cellB}>10–20°</th><th style={cellB}>20–30°</th></tr></thead>
            <tbody>{signOrder.map((sg) => (
              <tr key={sg}><td style={{ ...cellB, fontWeight: 600 }}>{signsMap[sg].cn}</td>
                {(facesMap[sg] || []).map((p, i) => <td key={i} style={cellB}>{planetsMap[p] ? planetsMap[p].cn : p}</td>)}
              </tr>
            ))}</tbody>
          </Table>
        ) : null}
        {tab === "hours" ? (
          <div style={{ overflowX: "auto" }}>
            <Table density="compact" stickyHeader stickyFirstColumn containerProps={{ role: "region", tabIndex: 0, "aria-label": "择日资料表，可滚动" }} style={tableStyle}>
              <thead><tr style={{ opacity: 0.65 }}><th style={cellB}>时</th>{["周日", "周一", "周二", "周三", "周四", "周五", "周六"].map((d) => <th key={d} style={cellB}>{d}</th>)}</tr></thead>
              <tbody>
                {Array.from({ length: 24 }, (_, h) => h + 1).map((h) => (
                  <tr key={h} style={h === 1 || h === 13 ? { fontWeight: 700 } : undefined}>
                    <td style={cellB}>{h}{h === 1 ? " " : h === 13 ? " ☾" : ""}</td>
                    {[0, 1, 2, 3, 4, 5, 6].map((wd) => <td key={wd} style={cellB}>{short(hourRuler(wd, h))}</td>)}
                  </tr>
                ))}
              </tbody>
            </Table>
            <div style={noteStyle}>第 1 时始于日出、第 13 时始于日落；昼夜各 12 等分为不等时。任一日第 1 时＝值日星，逐时循迦勒底序。</div>
          </div>
        ) : null}
        {tab === "mansions" ? (
          <div style={{ overflowX: "auto" }}>
            <Table density="compact" stickyHeader stickyFirstColumn containerProps={{ role: "region", tabIndex: 0, "aria-label": "择日资料表，可滚动" }} style={{ ...tableStyle, textAlign: "left" }}>
              <thead><tr style={{ opacity: 0.65 }}><th style={cellB}>#</th><th style={cellB}>名</th><th style={cellB}>性质</th><th style={cellB}>用途</th></tr></thead>
              <tbody>{(LUNAR_MANSIONS as LunarMansionRow[]).map((m) => (
                <tr key={m.n} style={m.good === false ? { opacity: 0.75 } : undefined}>
                  <td style={cellB}>{m.n}</td><td style={cellB}>{m.name}（{m.alt}）</td><td style={cellB}>{m.nature}</td><td style={cellB}>{m.use}</td>
                </tr>
              ))}</tbody>
            </Table>
          </div>
        ) : null}
        {tab === "behenian" ? (
          <div style={{ overflowX: "auto" }}>
            <Table density="compact" stickyHeader stickyFirstColumn containerProps={{ role: "region", tabIndex: 0, "aria-label": "择日资料表，可滚动" }} style={{ ...tableStyle, textAlign: "left" }}>
              <thead><tr style={{ opacity: 0.65 }}><th style={cellB}>星</th><th style={cellB}>宝石</th><th style={cellB}>草药</th><th style={cellB}>护符用途</th></tr></thead>
              <tbody>{(FIXED_STARS as FixedStarRow[]).filter((s) => Boolean(s.behenian)).map((s) => (
                <tr key={s.name_en}>
                  <td style={{ ...cellB, fontWeight: 600 }}>{s.name_cn}{s.royal ? `（四王者·${s.royal.watcher}）` : ""}</td>
                  <td style={cellB}>{s.behenian?.gem || "待核"}</td><td style={cellB}>{s.behenian?.herb || "待核"}</td><td style={cellB}>{s.behenian?.use}</td>
                </tr>
              ))}</tbody>
            </Table>
          </div>
        ) : null}
        {tab === "egyptian" ? (
          <div style={{ overflowX: "auto" }}>
            <Table density="compact" stickyHeader stickyFirstColumn containerProps={{ role: "region", tabIndex: 0, "aria-label": "择日资料表，可滚动" }} style={tableStyle}>
              <thead><tr style={{ opacity: 0.65 }}><th style={cellB}>月</th><th style={cellB}>凶日</th></tr></thead>
              <tbody>{Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <tr key={m}><td style={cellB}>{m} 月</td><td style={cellB}>{(egyptianDays[m] || []).join("、") || "—"}</td></tr>
              ))}</tbody>
            </Table>
            <div style={noteStyle}>中世纪历书固定年历日（与天象无关），忌开新事、尤忌医疗放血；仅作低权重提醒。</div>
          </div>
        ) : null}
      </ElectionTabs>
    </section>
  );
}
