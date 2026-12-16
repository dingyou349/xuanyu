import type { CSSProperties } from "react";
import { asArray, asNullableRecord, asRecord } from "../astro/astroTypes";
import { formatDegMin } from "./astroDeckConstants";
import {
  almutemLeadStyle,
  cubitTextStyle,
  dimSmallStyle,
  dimSmallTightStyle,
  egyptBodyStyle,
  fmtNum,
  Glyph,
  hourIndexStyle,
  hourIntroStyle,
  hourStartStyle,
  hourSubHeaderStyle,
  LOT_CN,
  lotDegree,
  MiniTable,
  signCn,
  SignGlyph,
  smallNoteSpacedStyle,
  smallNoteStyle,
  smallNoteWideStyle,
  subtleTagStyle,
} from "./DeckPatternsShared";

interface AccidentalDignityRow extends Record<string, unknown> {
  planet?: string;
  score?: number;
  factors?: string[];
}

export function AccidentalDignitySection({ rows }: { rows: unknown }) {
  const list = asArray<AccidentalDignityRow>(rows);
  return (
    <div className="pattern-eval-card">
      <h5>✦ 偶然尊贵 Accidental Dignity</h5>
      {list.length ? (
        <MiniTable
          rows={list}
          columns={[
            { key: "planet", title: "星体", render: (v) => <Glyph id={v} /> },
            { key: "score", title: "得分", render: (v) => `${Number(v) > 0 ? "+" : ""}${String(v ?? "")}` },
            { key: "factors", title: "因子", render: (v) => (Array.isArray(v) ? v : []).join("  ") },
          ]}
        />
      ) : <p>暂无</p>}
    </div>
  );
}

export function DistributionSection({ dist }: { dist: unknown }) {
  const d = asNullableRecord(dist);
  if (!d) return null;
  const rows: Array<{ group: string; key: string; value: unknown }> = [];
  const elements = asRecord(d.elements);
  const modes = asRecord(d.modes);
  const hemispheres = asRecord(d.hemispheres);
  Object.keys(elements).forEach((k) => rows.push({ group: "元素", key: k, value: elements[k] }));
  Object.keys(modes).forEach((k) => rows.push({ group: "模式", key: k, value: modes[k] }));
  Object.keys(hemispheres).forEach((k) => rows.push({ group: "半球", key: k, value: hemispheres[k] }));
  return (
    <div className="pattern-eval-card">
      <h5>✦ 分布权重</h5>
      <MiniTable
        rows={rows}
        columns={[
          { key: "group", title: "分类" },
          { key: "key", title: "项目" },
          { key: "value", title: "数量" },
        ]}
      />
    </div>
  );
}

export function AlmutemSection({ almutem }: { almutem: unknown }) {
  const a = asNullableRecord(almutem);
  if (!a) return null;
  const totalsObj = asRecord(a.totals);
  const totals = Object.keys(totalsObj)
    .map((k) => ({ planet: k, score: Number(totalsObj[k]) }))
    .sort((x, y) => y.score - x.score);
  return (
    <div className="pattern-eval-card">
      <h5>✦ Almuten 与古典得分</h5>
      <div style={almutemLeadStyle}>总主：<Glyph id={a.winner} /></div>
      <MiniTable
        rows={totals}
        columns={[
          { key: "planet", title: "星体", render: (v) => <Glyph id={v} /> },
          { key: "score", title: "分数" },
        ]}
      />
    </div>
  );
}

interface TopicAlmutenRow extends Record<string, unknown> {
  topic?: string;
  house?: number | string;
  significator?: string;
  almuten?: string;
}

export function TopicAlmutenSection({ rows }: { rows: unknown }) {
  const list = asArray<TopicAlmutenRow>(rows);
  return (
    <div className="pattern-eval-card">
      <h5>✦ 逐题主星 Topical Almuten</h5>
      {list.length ? (
        <MiniTable
          rows={list}
          columns={[
            { key: "topic", title: "题" },
            { key: "house", title: "宫", render: (v) => `${String(v ?? "")}宫` },
            { key: "significator", title: "自然象征", render: (v) => <Glyph id={v} /> },
            { key: "almuten", title: "主星", render: (v) => (v ? <Glyph id={v} /> : "—") },
          ]}
        />
      ) : <p>暂无</p>}
    </div>
  );
}

interface PlanetaryHourEntry {
  index: number;
  diurnal?: boolean;
  current?: boolean;
  ruler?: string;
  start?: string;
}

const HOUR_ROW_BASE: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1px 6px", borderRadius: 4 };
const HOUR_ROW_CURRENT: CSSProperties = { ...HOUR_ROW_BASE, background: "var(--xy-accent-soft)", fontWeight: 600 };
const HOUR_ROW_NORMAL: CSSProperties = { ...HOUR_ROW_BASE, background: "transparent", fontWeight: 400 };

export function PlanetaryHoursSection({ ph }: { ph: unknown }) {
  const p = asNullableRecord(ph);
  const rows = asArray<PlanetaryHourEntry>(p?.hours);
  if (!p || !rows.length) {
    return (
      <div className="pattern-eval-card">
        <h5>✦ 行星时 Planetary Hours</h5>
        <p>该地无升降(极区)或星历不可用。</p>
      </div>
    );
  }
  const hourMode = typeof p.hourMode === "string" ? p.hourMode : "";
  const hourModeLabel = ({ sunrise: "日出起等长", unequal: "昼夜不等时", equal24: "廿四时等分" } as Record<string, string>)[hourMode] || "";
  const dayRows = rows.filter((h) => h.diurnal);
  const nightRows = rows.filter((h) => !h.diurnal);
  const single = hourMode === "equal24";
  const col = (arc: PlanetaryHourEntry[], title: string) => (
    <div>
      <div style={hourSubHeaderStyle}>{title}</div>
      {arc.map((h, i) => (
        <div key={h.index} style={h.current ? HOUR_ROW_CURRENT : HOUR_ROW_NORMAL}>
          <span><span style={hourIndexStyle}>{single ? h.index - 1 : i + 1}</span><Glyph id={h.ruler} /></span>
          <span style={hourStartStyle}>{`${h.start ?? ""}`.slice(0, 5)}</span>
        </div>
      ))}
    </div>
  );
  return (
    <div className="pattern-eval-card">
      <h5>✦ 行星时 Planetary Hours{hourModeLabel ? `（${hourModeLabel}）` : ""}</h5>
      <div style={hourIntroStyle}>
        值日星 <Glyph id={p.dayRuler} />　日出 {p.sunrise ? `${String(p.sunrise)}`.slice(0, 5) : ""}　日落 {p.sunset ? `${String(p.sunset)}`.slice(0, 5) : ""}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 16px" }}>
        {single ? (
          <>{col(rows.slice(0, 12), "0-11 时")}{col(rows.slice(12, 24), "12-23 时")}</>
        ) : (
          <>{col(dayRows, "昼时")}{col(nightRows, "夜时")}</>
        )}
      </div>
    </div>
  );
}

export function EgyptianSection({ eg }: { eg: unknown }) {
  const e = asRecord(eg);
  if (!e.siriusRising && !e.decanIndex) return null;
  return (
    <div className="pattern-eval-card">
      <h5>✦ 埃及历法 Egyptian Calendar</h5>
      <div style={egyptBodyStyle}>
        <div>
          天狼偕日升 <span style={smallNoteStyle}>埃及岁首</span>：{String(e.siriusRising || "—")}
          {e.siriusYear ? <span style={smallNoteSpacedStyle}>（{String(e.siriusYear)}）</span> : null}
        </div>
        {e.decanIndex ? (
          <div>
            上升十分宫：第 {String(e.decanIndex)} 旬 · <SignGlyph sign={String(e.decanSign || "")} /> · 主 <Glyph id={e.decanRuler} />
            <span style={smallNoteWideStyle}>夜时主十分宫</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function TemperamentSection({ temp }: { temp: unknown }) {
  const t = asNullableRecord(temp);
  if (!t) return null;
  const rows: Array<{ group: string; key: string; value: unknown }> = [];
  const temperaments = asRecord(t.temperaments);
  const qualities = asRecord(t.qualities);
  Object.keys(temperaments).forEach((k) => rows.push({ group: "气质", key: k, value: temperaments[k] }));
  Object.keys(qualities).forEach((k) => rows.push({ group: "性质", key: k, value: qualities[k] }));
  return (
    <div className="pattern-eval-card">
      <h5>✦ 气质评估</h5>
      <MiniTable
        rows={rows}
        columns={[
          { key: "group", title: "分类" },
          { key: "key", title: "项目" },
          { key: "value", title: "分数" },
        ]}
      />
    </div>
  );
}

interface ExtraLotRow extends Record<string, unknown> {
  label?: string;
  category?: string;
  sign?: string;
  signlon?: number | null;
  lon?: number;
}

export function LotsSection({ lots }: { lots: unknown }) {
  const list = asArray<ExtraLotRow>(lots);
  return (
    <div className="pattern-eval-card">
      <h5>✦ 阿拉伯点 Arabic Lots（{list.length}）</h5>
      <MiniTable
        rows={list.slice(0, 120)}
        columns={[
          {
            key: "label",
            title: "点",
            render: (v) => {
              const s = String(v ?? "");
              return <span>{LOT_CN[s] || s}<span style={subtleTagStyle}>{s.replace("Pars ", "")}</span></span>;
            },
          },
          { key: "category", title: "题", render: (v) => String(v || "其它") },
          { key: "sign", title: "位置", render: (_v, row) => lotDegree(row) },
        ]}
      />
    </div>
  );
}

interface FixedStarHitRow extends Record<string, unknown> {
  star?: string;
  cn?: string;
  royal?: string;
  behenian?: boolean;
  nature?: string;
  point?: string;
  sign?: string;
  signlon?: number | null;
  orb?: number | null;
}

export function FixedStarsSection({ hits }: { hits: unknown }) {
  const list = asArray<FixedStarHitRow>(hits);
  const posOf = (row: FixedStarHitRow) =>
    (row.sign && row.signlon != null ? `${signCn(row.sign)} ${formatDegMin(row.signlon)}` : row.sign ? signCn(row.sign) : "—");
  return (
    <div className="pattern-eval-card">
      <h5>✦ 恒星触发</h5>
      <MiniTable
        rows={list.slice(0, 80)}
        columns={[
          { key: "star", title: "恒星", render: (v, row) => <span>{row.cn || String(v ?? "")}<span style={dimSmallStyle}>{String(v ?? "")}</span></span> },
          {
            key: "nature",
            title: "属性",
            render: (_v, row) => {
              if (row.royal) return <span style={{ color: "var(--xy-gold)" }}>{`王·${row.royal} ${row.nature ?? ""}`}</span>;
              if (row.behenian) return <span style={{ color: "var(--xy-success)" }}>{`比尼 ${row.nature ?? ""}`}</span>;
              return "—";
            },
          },
          { key: "point", title: "触发点", render: (v) => <Glyph id={v} /> },
          { key: "sign", title: "位置", render: (_v, row) => posOf(row) },
          { key: "orb", title: "容许度", render: (v) => (v != null ? `${fmtNum(v)}°` : "—") },
        ]}
      />
    </div>
  );
}

interface BabylonianStarRow extends Record<string, unknown> {
  planet?: string;
  cn?: string;
  star?: string;
  dist?: number;
  conj?: boolean;
  cubits?: number | string;
  latDir?: string;
  lonDir?: string;
  fingers?: number | string;
}

export function BabylonianSection({ rows }: { rows: unknown }) {
  const list = asArray<BabylonianStarRow>(rows);
  if (!list.length) return null;
  return (
    <div className="pattern-eval-card">
      <h5>✦ 参照星定位 Reference Stars</h5>
      <MiniTable
        rows={list}
        columns={[
          { key: "planet", title: "行星", render: (v) => <Glyph id={v} /> },
          { key: "cn", title: "参照星", render: (v, row) => <span>{String(v || row.star || "")}<span style={dimSmallTightStyle}>{row.star}</span></span> },
          { key: "dist", title: "黄经距", render: (v, row) => <span>{fmtNum(v)}°{row.conj ? <span style={{ color: "var(--xy-gold)", marginLeft: 4 }}>合</span> : null}</span> },
          { key: "cubits", title: "楔文读法", render: (v, row) => (row.latDir === undefined ? null : <span style={cubitTextStyle}>{row.latDir}{row.lonDir} {String(v ?? "")} 肘 {String(row.fingers ?? "")} 指</span>) },
        ]}
      />
    </div>
  );
}
