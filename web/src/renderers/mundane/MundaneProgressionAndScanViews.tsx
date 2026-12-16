import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import type { ElectionGeo } from "../../platform/election/electionNative";
import { DivinationTimeField } from "../shared/DivinationTimeField";
import {
  COMET_OMEN,
  ECLIPSE_COLOR_NOTE,
  ECLIPSE_COLOR_OMEN,
  MUNDANE_HOUSE_MEANINGS,
  OMEN_STRUCTURE_NOTE,
  QUADRANT_NATIONS,
  SAROS_LIFECYCLE,
  SAROS_READING_STEPS,
  SAROS_TABLE_TODO,
  WEATHER_OMENS,
  describeEclipse,
  describeEclipseAfflictions,
  describeQuadrantNations,
  describeSarosFamily,
  mundaneFirdaria,
  mundaneProfection,
} from "../../platform/mundane/index";
import {
  pcn,
  signCnOf,
  type MundaneBackendTask,
  type MundaneEclipseDetail,
  type MundaneFacts,
  type MundaneGeo,
  type MundaneRulesetConfig,
  type MundaneScanRow,
  type MundaneSecondaryResult,
  type MundaneSolarReturnRow,
} from "./mundaneTypes";
import {
  BORDER,
  Block,
  DANGER,
  Missing,
  noteStyle,
  rowStyle,
} from "./MundaneSharedBlocks";

const houseMeanings = MUNDANE_HOUSE_MEANINGS as Record<number, string | undefined>;

export function MundaneProgressionBlock({
  facts,
  referenceLayout,
  type,
  yearNow,
  foundingYear,
  regionTargetYear,
  solarReturn,
  secondary,
  onFoundingYearChange,
  onRegionTargetYearChange,
  onRunSolarReturn,
  onRunSecondary,
}: {
  facts: MundaneFacts | null;
  referenceLayout: boolean;
  type: string;
  yearNow: number;
  foundingYear: number | null;
  regionTargetYear: number;
  solarReturn: MundaneBackendTask<MundaneSolarReturnRow>;
  secondary: MundaneBackendTask<MundaneSecondaryResult>;
  onFoundingYearChange: (year: number | null) => void;
  onRegionTargetYearChange: (year: number) => void;
  onRunSolarReturn: (target: number) => void;
  onRunSecondary: (target: number) => void;
}) {
  if (!facts || !facts.meta || !facts.meta.ascSign) {
    return <Block title="地区盘推运"><Missing what="请先起建置盘以查看上升星座" /></Block>;
  }
  const target = referenceLayout && type === "region" ? regionTargetYear : yearNow;
  const age = foundingYear != null ? Math.max(0, target - foundingYear) : null;
  const prof = age != null ? mundaneProfection(facts.meta.ascSign, age) : null;
  const fird = age != null ? mundaneFirdaria(facts.meta.sect, age) : null;
  return (
    <>
      <Block title="地区盘推运">
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
          <span style={noteStyle}>建置年</span>
          <ShadcnInput
            aria-label="建置年" type="number" className="h-7 w-[90px] px-1.5 text-xs"
            value={foundingYear == null ? "" : foundingYear}
            onChange={e => onFoundingYearChange(e.target.value === "" ? null : Number(e.target.value))}
          />
          {referenceLayout && type === "region" ? (
            <label style={noteStyle}>目标年 <ShadcnInput aria-label="推运目标年" type="number" className="h-7 w-[90px] px-1.5 text-xs" value={regionTargetYear} onChange={e => onRegionTargetYearChange(Number(e.target.value))} /></label>
          ) : <span style={noteStyle}>{`目标年 ${target}`}</span>}
          {age != null ? <span style={noteStyle}>{`盘龄 ${age} 年`}</span> : null}
        </div>
        {age == null ? <Missing what="建置年（决定盘龄）" /> : (
          <>
            {prof ? (
              <>
                <div style={rowStyle}>{`年小限 ${prof.profectedSignCn} · 激活第 ${prof.activatedHouse} 宫（${prof.houseTheme}）`}</div>
                <div style={rowStyle}>{`年主 ${prof.lordCn}（其命盘状态定全年基调）`}</div>
                <div style={noteStyle}>{`逐月小限：${(prof.months as Array<{ month: number; signCn: string }>).map(m => `${m.month}月${m.signCn}`).join("、")}`}</div>
              </>
            ) : <Missing what="小限（上升座无效）" />}
            {fird ? (
              <>
                <div style={{ ...rowStyle, marginTop: 4 }}>{`法达（${fird.sectCn}时主）大期 ${fird.major.planetCn}（盘龄 ${fird.major.start}–${fird.major.end}）${fird.sub ? ` · 子期 ${fird.sub.planetCn}` : " · 交点期不分子期"}`}</div>
                <div style={noteStyle}>{`序：${(fird.sequence as Array<{ planetCn: string; years: number }>).map(x => `${x.planetCn}${x.years}`).join(" · ")}（七政 70+南北交 5 = 75 年一轮）`}</div>
              </>
            ) : <Missing what="法达（盘龄无效）" />}
          </>
        )}
      </Block>

      <Block
        title={`太阳返照 · 次限 · ${target}`}
        extra={(
          <span style={{ display: "flex", gap: 6 }}>
            <ShadcnButton variant="outline" size="compact" type="button" disabled={solarReturn.busy} onClick={() => onRunSolarReturn(target)}>{solarReturn.busy ? "计算中…" : "排太阳返照"}</ShadcnButton>
            <ShadcnButton variant="outline" size="compact" type="button" disabled={secondary.busy} onClick={() => onRunSecondary(target)}>{secondary.busy ? "计算中…" : "排次限"}</ShadcnButton>
          </span>
        )}
      >
        {solarReturn.err ? <div style={{ ...noteStyle, color: DANGER }}>{solarReturn.err}</div> : null}
        {solarReturn.data ? (
          <div style={rowStyle}>
            <div>{`返照时刻 ${solarReturn.data.solarReturn ? solarReturn.data.solarReturn.datetime : "暂无数据"}`}</div>
            <div>{`返照上升 ${solarReturn.data.solarAsc ? `${signCnOf(String(solarReturn.data.solarAsc.sign).toLowerCase())} ${Number(solarReturn.data.solarAsc.signlon).toFixed(2)}°` : "暂无数据"}`}</div>
            <div style={noteStyle}>{`首个月返照 ${solarReturn.data.lunarReturn ? solarReturn.data.lunarReturn.datetime : "暂无数据"}`}</div>
          </div>
        ) : <Missing what={`${target} 年太阳返照，点击上方按钮计算`} />}
        {secondary.err ? <div style={{ ...noteStyle, color: DANGER }}>{secondary.err}</div> : null}
        {secondary.data ? (
          <div style={{ ...rowStyle, marginTop: 4 }}>
            {(() => {
              const pos = secondary.data.positions || [];
              const pSun = pos.find(p => p.id === "Sun");
              const pMoon = pos.find(p => p.id === "Moon");
              const natalSun = facts.planets && facts.planets.sun ? facts.planets.sun.lon : null;
              const arc = (pSun && typeof pSun.lon === "number" && natalSun != null) ? (((pSun.lon - natalSun) % 360 + 360) % 360) : null;
              const aspCn: Record<number, string> = { 0: "合", 60: "六合", 90: "刑", 120: "三合", 180: "冲" };
              return (
                <>
                  {pSun ? <div>{`次限太阳 ${signCnOf(String(pSun.sign || "").toLowerCase())} ${pSun.signlon != null ? `${Number(pSun.signlon).toFixed(1)}°` : ""}`}</div> : null}
                  {pMoon ? <div>{`次限月亮 ${signCnOf(String(pMoon.sign || "").toLowerCase())} ${pMoon.signlon != null ? `${Number(pMoon.signlon).toFixed(1)}°` : ""}`}</div> : null}
                  {arc != null ? <div>{`太阳弧 ${arc.toFixed(1)}°`}</div> : null}
                  {secondary.data.aspectsToNatal && secondary.data.aspectsToNatal.length ? (
                    <div style={noteStyle}>{`应期（次限击本命）：${secondary.data.aspectsToNatal.slice(0, 6).map(a => `次限${pcn(String(a.a))}${aspCn[a.aspect] || `${a.aspect}°`}本命${pcn(String(a.b))}(${a.orb != null ? Number(a.orb).toFixed(1) : "?"}°)`).join("、")}`}</div>
                  ) : null}
                </>
              );
            })()}
          </div>
        ) : <Missing what={`${target} 年次限与太阳弧，点击上方按钮计算`} />}
      </Block>

      <Block title="主限四轴向运">
        <div style={noteStyle}>
          把本盘上升/天顶按主限弧推向各行星，标记国运重大转折年。此法走专用主限推运引擎（独立成页以保精度）：
          于「占星 → 主限」载入本盘建置日期·时刻·坐标即得逐年向运表。
        </div>
      </Block>
    </>
  );
}

export function MundaneSarosBlock({
  facts,
  referenceLayout,
  sarosFirstDate,
  sarosError,
  eventDate,
  eventZone,
  eventBusy,
  geo,
  onSarosFirstDateChange,
  onSarosError,
  onSelectSarosMoment,
}: {
  facts: MundaneFacts;
  referenceLayout: boolean;
  sarosFirstDate: string;
  sarosError: string;
  eventDate: string;
  eventZone: string;
  eventBusy: boolean;
  geo: MundaneGeo;
  onSarosFirstDateChange: (date: string) => void;
  onSarosError: (message: string) => void;
  onSelectSarosMoment: (moment: string, geo: ElectionGeo) => void;
}) {
  const r = describeSarosFamily(facts);
  if (!r) return null;
  const phases = SAROS_LIFECYCLE.phases as Array<{ key: string; cn: string; note: string }>;
  const steps = SAROS_READING_STEPS as string[];
  return (
    <Block title="食族 Saros">
      <div style={rowStyle}>{`${r.node.cn}（月距交点 ${r.node.distToNode.toFixed(1)}°）`}</div>
      <div style={noteStyle}>{r.numberingNote}</div>
      <div style={rowStyle}>{`Saros：${r.constTable.sarosSynodicMonths} 朔望月 = ${r.constTable.sarosDays} 日 = ${r.constTable.sarosLabel}`}</div>
      <div style={rowStyle}>{`Metonic：${r.constTable.metonicYears} 年 = ${r.constTable.metonicSynodicMonths} 朔望月（${r.constTable.metonicNote}）`}</div>
      <div style={rowStyle}>{`Inex：${r.constTable.inexSynodicMonths} 朔望月 ≈ ${r.constTable.inexDays} 日（${r.constTable.inexNote}）`}</div>
      <div style={{ ...rowStyle, marginTop: 4 }}>族生命周期</div>
      {phases.map(p => <div key={p.key} style={rowStyle}><b>{p.cn}</b>：{p.note}</div>)}
      <div style={{ ...rowStyle, marginTop: 4 }}>判读四步</div>
      {steps.map((stepText, i) => <div key={i} style={rowStyle}>{stepText}</div>)}
      {referenceLayout && <div style={{ marginTop: 8, paddingTop: 6, borderTop: `1px dashed ${BORDER}` }}>
        <div style={rowStyle}>首食盘入口</div>
        <div className="election-reference-row">
          <DivinationTimeField label="首食" displayText={sarosFirstDate || "点选首食日期"} value={{ date: sarosFirstDate || eventDate, time: "12:00:00", zone: eventZone }}
            onCommit={next => { onSarosFirstDateChange(next.date); onSarosError(""); }} />
          <ShadcnButton variant="outline" size="compact" type="button" disabled={eventBusy} onClick={() => {
            if (!parseCivilInputDate(sarosFirstDate)) { onSarosError("请选择首食日期。"); return; }
            onSarosError("");
            onSelectSarosMoment(`${sarosFirstDate} 12:00:00`, geo as ElectionGeo);
          }}>按该日起盘</ShadcnButton>
        </div>
        {sarosError && <div role="alert" style={{ ...noteStyle, color: DANGER }}>{sarosError}</div>}
      </div>}
      <div style={{ ...noteStyle, marginTop: 4 }}>{SAROS_TABLE_TODO}</div>
    </Block>
  );
}

export function MundaneOmenologyBlock({ facts }: { facts: MundaneFacts }) {
  const quad = describeQuadrantNations(facts);
  const quadNations = QUADRANT_NATIONS as Array<{ cn: string; span: string }>;
  const colorOmens = ECLIPSE_COLOR_OMEN as Array<{ color: string; cn: string; effect: string }>;
  const cometRules = COMET_OMEN.rules as string[];
  const weatherOmens = WEATHER_OMENS as Array<{ key: string; cn: string; text: string }>;
  return (
    <Block title="天象占参考">
      {quad ? (
        <>
          <div style={rowStyle}>{`食落象限 → ${quad.cn}（${quad.span}）`}</div>
          <div style={noteStyle}>{quad.note}</div>
          <div style={noteStyle}>{`四象限框架：${quadNations.map(n => `${n.cn}(${n.span})`).join(" · ")}`}</div>
        </>
      ) : <Missing what="四轴（本盘缺 ASC/MC）" />}
      <div style={{ ...rowStyle, marginTop: 4 }}>食/光体之色 → 行星效应</div>
      {colorOmens.map(c => <div key={c.color} style={rowStyle}>{`${c.color} → ${c.cn}：${c.effect}`}</div>)}
      <div style={noteStyle}>{ECLIPSE_COLOR_NOTE}</div>
      <div style={{ ...rowStyle, marginTop: 4 }}>彗星</div>
      <div style={rowStyle}>{COMET_OMEN.nature}</div>
      {cometRules.map((r, i) => <div key={i} style={rowStyle}>· {r}</div>)}
      <div style={{ ...rowStyle, marginTop: 4 }}>大气天象</div>
      {weatherOmens.map(w => <div key={w.key} style={rowStyle}><b>{w.cn}</b>：{w.text}</div>)}
      <div style={{ ...noteStyle, marginTop: 4 }}>{OMEN_STRUCTURE_NOTE}</div>
    </Block>
  );
}

export function MundaneScanBlocks({
  type,
  yearNow,
  referenceLayout,
  selectedMoment,
  facts,
  orbScheme,
  cfg,
  scan,
  eclipseDetail,
  sarosFirstDate,
  sarosError,
  eventDate,
  eventZone,
  eventBusy,
  geo,
  onRunScan,
  onSelectScanRow,
  onSarosFirstDateChange,
  onSarosError,
  onSelectSarosMoment,
}: {
  type: string;
  yearNow: number;
  referenceLayout: boolean;
  selectedMoment: string;
  facts: MundaneFacts | null;
  orbScheme: string;
  cfg: MundaneRulesetConfig;
  scan: MundaneBackendTask<MundaneScanRow[]>;
  eclipseDetail: MundaneBackendTask<MundaneEclipseDetail>;
  sarosFirstDate: string;
  sarosError: string;
  eventDate: string;
  eventZone: string;
  eventBusy: boolean;
  geo: MundaneGeo;
  onRunScan: () => void;
  onSelectScanRow: (row: MundaneScanRow) => void;
  onSarosFirstDateChange: (date: string) => void;
  onSarosError: (message: string) => void;
  onSelectSarosMoment: (moment: string, geo: ElectionGeo) => void;
}) {
  const rows = scan.data;
  const evName = type === "newmoon" ? "新月" : (type === "fullmoon" ? "满月" : "食相");
  const title = type === "newmoon" ? "新月图" : (type === "fullmoon" ? "满月图" : (type === "lunecl" ? "月食图" : "日食图"));
  return (
    <>
      {!referenceLayout && <Block
        title={title}
        extra={<ShadcnButton variant="outline" size="compact" type="button" onClick={onRunScan} disabled={scan.busy}>{scan.busy ? "扫描中…" : `扫描当年${evName}`}</ShadcnButton>}
      >
        {scan.err ? <div style={{ ...noteStyle, color: DANGER }}>{scan.err}</div> : null}
        {rows ? (rows.length ? (
          <SharedTable density="compact" aria-label={`${yearNow} 年${evName}事件表`} style={{ width: "100%" }}>
            <thead><tr><th style={{ textAlign: "left" }}>时刻</th><th style={{ textAlign: "left" }}>座</th><th /></tr></thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={`${row.localTime}-${i}`}>
                  <td>{row.localTime}</td>
                  <td>{`${row.sign ? signCnOf(row.sign) : "—"}${row.eclipseType ? ` · ${row.eclipseType}` : ""}`}</td>
                  <td>
                    <ShadcnButton variant="outline" size="compact" type="button" onClick={() => onSelectScanRow(row)}>按此时刻起盘</ShadcnButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
        ) : <div style={rowStyle}>{`该年无${evName}。`}</div>) : <Missing what={`当年${evName}事件（请点击「扫描」推算）`} />}
      </Block>}
      {referenceLayout && !selectedMoment && <Block title={title}>左栏扫描并选取一个{type === "newmoon" ? "新月" : type === "fullmoon" ? "满月" : title}时刻起盘。</Block>}

      {selectedMoment && (type === "newmoon" || type === "fullmoon") ? (
        <Block title={referenceLayout ? title : type === "newmoon" ? "新月图判读" : "满月图判读"}>
          <div style={rowStyle}>{`时刻 ${selectedMoment}`}</div>
          {!facts ? <Missing what="请先起盘" /> : (() => {
            const moon = facts.planets ? facts.planets.moon : null;
            if (!moon || !moon.sign) return <Missing what="盘中月亮（当前盘未含月亮）" />;
            return <div style={rowStyle}>{`月亮 ${signCnOf(moon.sign)}${moon.house ? ` · 第${moon.house}宫（${houseMeanings[moon.house] || "—"}）` : ""}`}</div>;
          })()}
        </Block>
      ) : null}

      {selectedMoment && (type === "solecl" || type === "lunecl") ? (
        <Block title={referenceLayout ? title : type === "lunecl" ? "月食图判读" : "日食图判读"}>
          <div style={rowStyle}>{`时刻 ${selectedMoment}`}</div>
          {!facts ? <Missing what="请先起盘" /> : (() => {
            const kind = type === "lunecl" ? "lunar" : "solar";
            const effOrb = orbScheme !== "auto" ? orbScheme : cfg.orbScheme;
            const ec = describeEclipse(facts, kind);
            const aff = describeEclipseAfflictions(facts, kind, effOrb);
            const afflictors = (aff && Array.isArray(aff.afflictors) ? aff.afflictors : []) as Array<{ cn: string; aspect: string; orb: number; malefic?: boolean }>;
            return (
              <>
                {ec ? (
                  <>
                    <div style={rowStyle}>{`${ec.luminaryCn} ${ec.signCn} · ${ec.decanLabel}${ec.house ? ` · 第${ec.house}宫` : ""}`}</div>
                    <div style={noteStyle}>{`元素：${ec.elementText}`}</div>
                    <div style={noteStyle}>{`分度：${ec.decanText}`}</div>
                  </>
                ) : <Missing what="食点（本盘缺发光体）" />}
                {aff && afflictors.length ? (
                  <div style={noteStyle}>{`受冲行星：${afflictors.map(a => `${a.cn}${a.aspect}(${a.orb}°)${a.malefic ? "⚠" : ""}`).join("、")}（定受影响主题，容许 ${aff.maxOrb}°）`}</div>
                ) : <Missing what="受冲行星（本盘无硬相位受冲星）" />}
              </>
            );
          })()}
          {eclipseDetail.err ? <div style={{ ...noteStyle, color: DANGER }}>{eclipseDetail.err}</div> : null}
          {eclipseDetail.data && eclipseDetail.data.durationHours != null ? (
            <div style={noteStyle}>{`时长：约 ${eclipseDetail.data.durationHours} 小时 → 影响约 ${eclipseDetail.data.influence} ${eclipseDetail.data.influenceUnit}（食时长定则）。`}</div>
          ) : <Missing what="食时长，选择事件后点击「按此时刻起盘」计算" />}
        </Block>
      ) : null}

      {facts ? (
        <MundaneSarosBlock
          facts={facts} referenceLayout={referenceLayout} sarosFirstDate={sarosFirstDate} sarosError={sarosError}
          eventDate={eventDate} eventZone={eventZone} eventBusy={eventBusy} geo={geo}
          onSarosFirstDateChange={onSarosFirstDateChange} onSarosError={onSarosError} onSelectSarosMoment={onSelectSarosMoment}
        />
      ) : null}
      {facts ? <MundaneOmenologyBlock facts={facts} /> : null}
    </>
  );
}
