import { Table as SharedTable } from "@/components/ui/table";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Input as ShadcnInput } from "@/components/ui/input";
import {
  EGYPT_CALENDAR_ANCHORS,
  EGYPT_EPAGOMENAL,
  EGYPT_STAR_CLOCKS,
  GREEK_ISOPSEPHY,
  PARAN_KINDS,
  PARAN_NOTE,
  SOTHIC_CYCLE_YEARS,
  egyptCivilMonths,
  egyptParanRows,
  isopsephy,
  petosirisRemainder,
  petosirisVerdict,
  pythmen,
  starClockStar,
  type EgyptDecan,
  type EgyptSchoolConfig,
  type EgyptView,
} from "./EgyptViewSource";
import { EGYPT_POINT_CN, EGYPT_POINT_SHORT, EgyptPlanetGlyph } from "./EgyptPrimaryTabs";

const PARAN_KIND_CN: Record<string, string> = PARAN_KINDS.reduce<Record<string, string>>(
  (acc, k) => { acc[k.key] = k.label; return acc; },
  {},
);

export function EgyptStarClockTab({
  view, ascDecan, school0, referenceLayout, setAxis,
}: {
  view: EgyptView;
  ascDecan: EgyptDecan | null;
  school0: EgyptSchoolConfig;
  referenceLayout: boolean;
  setAxis: (key: string, value: unknown) => void;
}) {
  const clock = EGYPT_STAR_CLOCKS[school0.starClock] || EGYPT_STAR_CLOCKS.diagonal;
  const ascAncient = ascDecan ? ascDecan.ancient : null;
  if (referenceLayout) {
    const hereCol = view.civil?.decade != null ? view.civil.decade + 1 : null;
    const columns = Array.from({ length: 36 }, (_, i) => i + 1);
    const hours = Array.from({ length: 12 }, (_, i) => i + 1);
    return (
      <section className="egypt-reference-card">
        <h4>星钟 · {clock.label}</h4>
        <SharedTable density="compact" aria-label="36旬夜12时星钟表" className="egypt-star-clock">
          <thead><tr>
            <th className="clock-sticky" scope="col">夜时\旬列</th>
            {columns.map((col) => (
              <th key={col} scope="col" className={col === hereCol ? "is-birth-decade" : undefined}
                title={col === hereCol ? "本盘生日所在旬列" : undefined}>{col}</th>
            ))}
          </tr></thead>
          <tbody>{hours.map((hour) => (
            <tr key={hour}>
              <th className="clock-sticky" scope="row">{hour} 时</th>
              {columns.map((col) => {
                const star = starClockStar(school0.starClock, col, hour);
                const isAsc = star === ascAncient;
                const isBirth = col === hereCol;
                return (
                  <td key={col} className={[isBirth && "is-birth-decade", isAsc && "is-asc-star"].filter(Boolean).join(" ")}
                    title={[isBirth && "本盘生日所在旬列", isAsc && "本盘上升旬"].filter(Boolean).join(" · ") || undefined}>{star}</td>
                );
              })}
            </tr>
          ))}</tbody>
        </SharedTable>
        <p style={{ fontSize: 11, opacity: 0.62 }}>
          格内数=该旬列该夜时「{clock.column}」的旬星古代恒星序号。
          {hereCol ? `橙列=本盘出生日所在旬列(第 ${hereCol} 列,按${view.anchor.label}锚点)。` : ""}
          {ascAncient ? `蓝格=本盘上升旬(古代序第 ${ascAncient})出现之处。` : ""}
          <br />{clock.note}
        </p>
      </section>
    );
  }
  return (
    <>
      <h4>星钟 · {clock.label}</h4>
      <p>依理想对角星钟算法展示对角升起与上中天两套授时格局；具体墓本逐星表仍待核，不作实测天象。</p>
      <label>星钟法 <ShadcnNativeSelect aria-label="埃及星钟法" value={school0.starClock}
        onChange={(e) => setAxis("starClock", e.target.value)}>
        {Object.entries(EGYPT_STAR_CLOCKS).map(([key, c]) => <option key={key} value={key}>{c.label}</option>)}
      </ShadcnNativeSelect></label>
      <SharedTable density="compact" aria-label="36旬夜12时星钟表" containerProps={{ style: { maxHeight: 320 } }}>
        <thead><tr><th>旬序</th>{Array.from({ length: 12 }, (_, i) => <th key={i}>夜{i + 1}时</th>)}</tr></thead>
        <tbody>{Array.from({ length: 36 }, (_, i) => i + 1).map((col) => (
          <tr key={col}>
            <th>{col}</th>
            {Array.from({ length: 12 }, (_, i) => {
              const star = starClockStar(school0.starClock, col, i + 1);
              const hot = star === ascAncient;
              return <td key={i} style={hot ? { background: "var(--xy-accent-soft)", fontWeight: 700 } : undefined}>{star}</td>;
            })}
          </tr>
        ))}</tbody>
      </SharedTable>
      <p style={{ fontSize: 11, opacity: 0.62 }}>
        格内数=该旬列该夜时「{clock.column}」的旬星古代恒星序号。蓝格=本盘上升旬（古代序第 {ascAncient ?? "—"}）出现之处。
        <br />{clock.note}
      </p>
    </>
  );
}

export function EgyptParansTab({
  chartData, view, paranOrb, onParanOrbChange, referenceLayout,
}: {
  chartData: unknown;
  view: EgyptView;
  paranOrb: number;
  onParanOrbChange: (orb: number) => void;
  referenceLayout: boolean;
}) {
  const result = egyptParanRows(chartData, view, paranOrb);
  if (!result.available) {
    return (
      <section className={referenceLayout ? "egypt-reference-card" : undefined}>
        <h4>共升星</h4>
        <p role="status">需已起本命盘（取地理纬度与年份）方可实算共升星。</p>
      </section>
    );
  }
  const { rows, split, lat, year } = result;
  return (
    <section className={referenceLayout ? "egypt-reference-card" : undefined}>
      <h4>共升星</h4>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12 }}>
        <span style={{ opacity: 0.75 }}>纬度 {lat.toFixed(2)}° · 年份 {year} · 容许度</span>
        <ShadcnNativeSelect aria-label="埃及共升星容许度" value={paranOrb}
          className={referenceLayout ? "m-0 h-9 w-24" : undefined}
          onChange={(e) => onParanOrbChange(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2, 3].map((o) => <option key={o} value={o}>{o}°</option>)}
        </ShadcnNativeSelect>
        <span>命中 {rows.length} 条</span>
      </div>
      {rows.length ? (
        <SharedTable density="compact" containerProps={{ style: { overflowX: "auto" } }} aria-label="埃及共升星结果">
          <thead><tr><th>点</th><th>所落旬</th><th>关系</th><th>恒星</th><th>星等</th><th>差</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.key}>
              <td><span className="inline-flex items-center gap-1"><EgyptPlanetGlyph id={r.point} reference={referenceLayout} />{(referenceLayout ? EGYPT_POINT_SHORT[r.point] : EGYPT_POINT_CN[r.point]) || r.point}</span></td>
              <td>{r.decan ? `第${r.decan.number}旬` : "—"}</td>
              <td>{PARAN_KIND_CN[r.kind] || r.kind}</td>
              <td>{r.star.name_cn}{r.star.isRoyal ? " ★" : ""} <span style={{ opacity: 0.6 }}>{r.star.name_en}</span></td>
              <td>{r.star.magnitude != null ? r.star.magnitude.toFixed(1) : "—"}</td>
              <td>{r.delta >= 0 ? "+" : ""}{r.delta.toFixed(2)}°</td>
            </tr>
          ))}</tbody>
        </SharedTable>
      ) : <p role="status">此容许度下本盘各点无共升星命中；可放宽容许度再看。</p>}
      {split.always.length || split.never.length ? (
        <p style={{ fontSize: 11, opacity: 0.7 }}>
          此纬度下无升落之星（不进上表）：
          {split.always.length ? <span>常显不落 —— {split.always.map((s) => s.name_cn).join("、")}；</span> : null}
          {split.never.length ? <span>永不升起 —— {split.never.map((s) => s.name_cn).join("、")}。</span> : null}
        </p>
      ) : null}
      <p style={{ fontSize: 11, opacity: 0.62 }}>{PARAN_NOTE}</p>
    </section>
  );
}

export function EgyptNumerologyTab({
  greekName, lunarDay, modulo, referenceLayout,
  onGreekNameChange, onLunarDayChange, setAxis,
}: {
  greekName: string;
  lunarDay: string;
  modulo: number;
  referenceLayout: boolean;
  onGreekNameChange: (value: string) => void;
  onLunarDayChange: (value: string) => void;
  setAxis: (key: string, value: unknown) => void;
}) {
  const nameValue = isopsephy(greekName);
  const dayNumber = Number(lunarDay) || 0;
  const remainder = petosirisRemainder(nameValue, dayNumber, modulo);
  const verdict = petosirisVerdict(remainder, modulo);
  const root = pythmen(nameValue + dayNumber);

  if (referenceLayout) {
    return (
      <section className="egypt-reference-card">
        <h4>数字占</h4>
        <div className="egypt-numerology-inputs" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
          <span>希腊字母名：</span>
          <ShadcnInput aria-label="希腊名字" value={greekName} onChange={(e) => onGreekNameChange(e.target.value)}
            placeholder="输入希腊字母(如 αλεξανδρος)" style={{ width: 180 }} />
          <span>太阴月日：</span>
          <ShadcnInput aria-label="Petosiris月日" type="number" value={lunarDay}
            onChange={(e) => onLunarDayChange(e.target.value)} style={{ width: 70 }} />
          <span style={{ opacity: 0.7 }}>模:mod {modulo}(改档见本页最末「设置」页 · Petosiris 模数)</span>
        </div>
        <div aria-label="埃及数字占结果" style={{ fontSize: 13, lineHeight: 1.9 }}>
          <div>名字数值 N(isopsephy)= <b>{nameValue}</b></div>
          <div>Petosiris:R =(N+D)mod {modulo} = <b>{remainder}</b> → <b>{verdict.label}</b></div>
          <div>Democritus 位根 pythmen(N+D)= <b>{root}</b></div>
          <div style={{ fontSize: 11, opacity: 0.62 }}>{verdict.note}</div>
        </div>
        <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>希腊字母数值表(isopsephy)</div>
          <div aria-label="希腊字母数值表" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(max(48px, calc((100% - 16px) / 9 - 1px)), 1fr))", gap: 2 }}>
            {GREEK_ISOPSEPHY.map((g) => (
              <div key={g.letter} title={g.name}
                style={{ border: "1px solid var(--xy-border)", borderRadius: 4, padding: "2px 4px", textAlign: "center", fontSize: 11 }}>
                <span style={{ fontSize: 14 }}>{g.letter}</span> {g.value}
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }
  return (
    <>
      <h4>数字占</h4>
      <p>仅依已收录的希腊字母求和；Petosiris 的抄本分区边界存争议，以下判读只展示标明的理念分档。</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <label>希腊名 <ShadcnInput aria-label="希腊名字" value={greekName} onChange={(e) => onGreekNameChange(e.target.value)} placeholder="如 ΑΛΕΞΑΝΔΡΟΣ" /></label>
        <label>月日 <ShadcnInput aria-label="Petosiris月日" type="number" min={1} max={30} value={lunarDay}
          onChange={(e) => onLunarDayChange(String(Math.max(1, Math.min(30, Number(e.target.value) || 1))))} /></label>
        <label>模数 <ShadcnNativeSelect aria-label="Petosiris模数" value={modulo}
          onChange={(e) => setAxis("petosirisMod", Number(e.target.value) === 30 ? 30 : 29)}>
          <option value={29}>29 分区</option><option value={30}>30 分区</option>
        </ShadcnNativeSelect></label>
      </div>
      <p aria-label="埃及数字占结果">希腊字母和 {nameValue} · 位根 {root} · Petosiris 余数 {remainder} · {verdict.label}</p>
      <p style={{ fontSize: 11, opacity: 0.6 }}>{verdict.note}</p>
      <SharedTable density="compact" aria-label="希腊字母数值表">
        <thead><tr>{GREEK_ISOPSEPHY.slice(0, 9).map((g) => <th key={g.letter}>{g.letter}</th>)}</tr></thead>
        <tbody>
          <tr>{GREEK_ISOPSEPHY.slice(0, 9).map((g) => <td key={g.letter} title={g.name}>{g.value}</td>)}</tr>
          <tr>{GREEK_ISOPSEPHY.slice(9, 18).map((g) => <td key={g.letter} title={g.name}>{g.letter}={g.value}</td>)}</tr>
          <tr>{GREEK_ISOPSEPHY.slice(18).map((g) => <td key={g.letter} title={g.name}>{g.letter}={g.value}</td>)}</tr>
        </tbody>
      </SharedTable>
    </>
  );
}

export function EgyptCivilTab({
  view, school0, referenceLayout, setAxis,
}: {
  view: EgyptView;
  school0: EgyptSchoolConfig;
  referenceLayout: boolean;
  setAxis: (key: string, value: unknown) => void;
}) {
  const { civil, sothic } = view;
  return (
    <>
      <section className={referenceLayout ? "egypt-reference-card" : undefined}>
        <h4>本盘埃及历</h4>
        {civil ? (
          <div aria-label="埃及民用历结果" style={{ fontSize: 12, lineHeight: 1.95 }}>
            <div>
              埃及民用日：<b>{civil.text}</b>
              {civil.isEpagomenal ? "（闰余日不属任何旬列）" : ` · 第 ${(civil.decade ?? 0) + 1} 旬列 · 年内第 ${civil.dayOfYear} 日`}
            </div>
            <div>纪元锚点：<b>{view.anchor.label}</b>（{view.anchor.civilYearLabel} {civil.year} 年）</div>
            {sothic ? (
              <div>
                {`Sothic 定位：周期内 `}<b>{sothic.position.toFixed(1)}</b>
                {` / ${SOTHIC_CYCLE_YEARS} 年（${sothic.percent.toFixed(1)}%，第 ${sothic.cycleIndex + 1} 轮）· 民用历较锚点已漂 `}
                <b>{sothic.driftDays.toFixed(1)}</b>{` 日`}
              </div>
            ) : null}
            {view.sirius && view.sirius.date ? (
              <div>天狼偕日升：<b>{view.sirius.date}</b>
                {view.sirius.deltaDays == null ? "" : referenceLayout
                  ? `（本盘生日${view.sirius.deltaDays === 0 ? "恰为该日" : view.sirius.deltaDays > 0 ? `在其后 ${view.sirius.deltaDays} 日` : `在其前 ${-view.sirius.deltaDays} 日`}）`
                  : `（本盘生日距其 ${view.sirius.deltaDays} 日）`}
              </div>
            ) : (
              <div style={{ fontSize: 11, opacity: 0.62 }}>天狼偕日升：暂无数据。</div>
            )}
            <div style={{ fontSize: 11, opacity: 0.62, marginTop: 4 }}>
              {view.anchor.note}<br />
              游移年无闰日，绝对日期完全取决于所选锚点；换锚点只改年号不改月日（三纪元本属同一部连续历）。
              {referenceLayout && "引用本页日期时务必连锚点一并注明，否则不可复现。"}
            </div>
          </div>
        ) : <p role="status">本盘无可用出生日期，无法换算埃及民用日。</p>}
      </section>

      <section className={referenceLayout ? "egypt-reference-card" : undefined}>
        <h4 style={{ marginTop: 10 }}>民用历与天狼周期</h4>
        {referenceLayout && <p>一年 = 3 季 × 4 月 × 30 天 + 5 闰余日 = 365(无闰日);逐年漂移 ≈ 1 天 / 4 年(游移年)。 Sothic 周期 ≈ {SOTHIC_CYCLE_YEARS} 年(民用新年与天狼偕日升重合周期)。</p>}
        {!referenceLayout && (
          <label>历法锚点 <ShadcnNativeSelect aria-label="埃及民用历锚点" value={school0.calendarAnchor}
            onChange={(e) => setAxis("calendarAnchor", e.target.value)}>
            {Object.entries(EGYPT_CALENDAR_ANCHORS).map(([key, anchor]) => (
              <option key={key} value={key} title={anchor.note}>{anchor.label}</option>
            ))}
          </ShadcnNativeSelect></label>
        )}
        <SharedTable density="compact" containerProps={{ style: { overflowX: "auto" } }} aria-label="埃及民用历月份表">
          <thead><tr><th>#</th><th>季</th><th>月名</th></tr></thead>
          <tbody>{egyptCivilMonths().map((m) => (
            <tr key={m.index}><td>{m.index}</td><td>{m.season}({m.seasonTranslit})</td><td>{m.name}</td></tr>
          ))}</tbody>
        </SharedTable>
        <p style={{ fontSize: 11, opacity: 0.6 }}>
          {!referenceLayout && <>一年 = 3 季 × 4 月 × 30 天 + 5 闰余日 = 365（无闰日）；逐年漂移 ≈ 1 天 / 4 年。Sothic 周期 ≈ {SOTHIC_CYCLE_YEARS} 年。</>}
          序号日 dayOfYear = 季×120 + 月×30 + 日(1..360)；+5 闰余日（
          {referenceLayout ? "各系一神诞" : EGYPT_EPAGOMENAL.map((e) => e.deity).join("/")}），见「吉凶日」页签。
          {referenceLayout && "绝对公历换算须选历史锚点(锚点不同绝对日期不同),本页只列结构与月名。"}
        </p>
      </section>
    </>
  );
}
