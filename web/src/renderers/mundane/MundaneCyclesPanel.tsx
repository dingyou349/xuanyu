import { Card as SharedCard } from "@/components/ui/card";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { INFO_CARD } from "@/components/shared/surfaces";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { FieldSelect } from "../../components/shared";
import {
  BARBAULT_SETS, CONJUNCTION_LAYERS, CYCLE_ASPECTS, CYCLE_PAIRS, ELEMENT_BG, ELEMENT_CN, ELEMENT_COLOR,
  GREAT_CONJ_TABLE, GREAT_YEAR_CONST, AGE_BOUNDARY_METHODS, AGE_CLAIMS, AGE_CLAIMS_RANGE,
  AGE_SEQUENCE_NOTE, PARALLEL_TRIADS, SIGN_KEYS, SIGNS, TIDAL_NOTE,
  clampYear, computeAges, computeConjunctionEras, computeCurrentAge, currentYear,
  detectMarsSaturnCancer, dignityText, nativeRequest, rulesetConfig, triadPhase, yearLabel,
} from "../../platform/mundane/index";
import { astroSymbol } from "../astroClassical/AstroExtraCommon";

type CycleRow = { year: number; month: number; day: number; hour: number; sign: number; lon: number };
type Point = { year: number; month: number; index: number };
type Series = { points: Point[]; maxIndex: number; harm?: number };
type CycleResult = { rows: CycleRow[]; mode: "ages" | "flat" };
type CyclePairItem = { key: string; cn: string };
type CycleAspectItem = { v: number; cn: string };
type BarbaultSetItem = { key: string; cn: string; planets: string[] };
type CycleAgeItem = { epochY: number; element: string; leadingSignKey: string; leadingCn: string; dignities: unknown; conjs: CycleRow[] };
type GreatConjStaticRow = { year: number; deg: number; sign: string; note?: string };
type EraSegment = { element: string; elementCn: string; from: number; to: number };
type EraMark = { year: number; element: string; elementCn: string; kind: string };
type ConjunctionLayerItem = { key: string; cn: string; nominalYears: number; observedYears: string | number; meaning: string };
type ParallelTriadItem = { key: string; cn: string; note: string };
type AgeBoundaryMethodItem = { key: string; cn: string; boundary: string; how: string };
type AgeClaimItem = { key: string; year: string | number; basis: string };

function isCycleRow(raw: unknown): raw is CycleRow {
  if (!raw || typeof raw !== "object") return false;
  const row = raw as Record<string, unknown>;
  return Number.isInteger(row.year) && Number.isInteger(row.month) && Number.isInteger(row.day)
    && typeof row.hour === "number" && Number.isFinite(row.hour)
    && typeof row.lon === "number" && Number.isFinite(row.lon) && Number.isInteger(row.sign);
}

function useTask<T>() {
  const [data, setData] = useState<T | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sequence = useRef(0);
  const invalidate = useCallback(() => { sequence.current++; setData(null); setBusy(false); setError(""); }, []);
  const run = useCallback(async (work: () => Promise<T>) => {
    const token = ++sequence.current;
    setData(null); setBusy(true); setError("");
    try { const value = await work(); if (token === sequence.current) setData(value); }
    catch (err) { if (token === sequence.current) setError(err instanceof Error ? err.message : String(err)); }
    finally { if (token === sequence.current) setBusy(false); }
  }, []);
  useEffect(() => () => { sequence.current++; }, []);
  return { data, busy, error, run, invalidate };
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return <SharedCard as="section" size="sm" className={`${INFO_CARD} mundane-cycle-card`}><SectionHeader title={title} titleAs="h3" />{children}</SharedCard>;
}
function Range({ start, end, onStart, onEnd, prefix }: { start: string; end: string; onStart: (v: string) => void; onEnd: (v: string) => void; prefix: string }) {
  return <div className="mundane-cycle-controls">
    <ShadcnInput unstyled type="number" min={-3000} max={3000} aria-label={`${prefix}起始年`} value={start} onChange={e => onStart(e.target.value)} />
    <span>至</span>
    <ShadcnInput unstyled type="number" min={-3000} max={3000} aria-label={`${prefix}结束年`} value={end} onChange={e => onEnd(e.target.value)} />
  </div>;
}
function range(start: string, end: string): [number, number] {
  if (!start.trim() || !end.trim() || !Number.isInteger(Number(start)) || !Number.isInteger(Number(end))) throw new Error("请输入有效的起始年和结束年。");
  const a = clampYear(Number(start), 1300), b = clampYear(Number(end), 2200);
  if (b < a) throw new Error("结束年须不小于起始年。");
  return [a, b];
}
function rowsOf(raw: unknown): CycleRow[] {
  if (!Array.isArray(raw)) throw new Error("周期计算未返回事件列表。");
  if (!raw.every(isCycleRow)) throw new Error("周期事件缺少精确时刻或星位。");
  return raw;
}
function CycleEvent({ row, onCast, ageElement }: { row: CycleRow; onCast: (row: CycleRow) => void; ageElement?: string }) {
  const sign = SIGNS[SIGN_KEYS[row.sign]] || {};
  const transit = ageElement && sign.element !== ageElement;
  return <ShadcnButton unstyled type="button" className="mundane-cycle-event" title="点击按此会合精确时刻起事件盘"
    aria-label={`${yearLabel(row.year)}-${String(row.month).padStart(2, "0")} ${sign.cn || ""} 会合盘`} onClick={() => onCast(row)}>
    <span>{yearLabel(row.year)}-{String(row.month).padStart(2, "0")}</span><span><span style={{ color: ELEMENT_COLOR[sign.element] }}>{sign.en && astroSymbol(sign.en)}</span> {sign.cn || ""}{transit && <small> 过渡</small>}</span><span>{(row.lon % 30).toFixed(1)}° ›</span>
  </ShadcnButton>;
}
function BarbaultGraph({ series }: { series: Series }) {
  const points = series.points, max = series.maxIndex;
  const t = (p: Point) => p.year + (p.month - 1) / 12;
  const first = t(points[0]), last = t(points[points.length - 1]);
  const x = (p: Point) => 46 + (last > first ? (t(p) - first) / (last - first) : 0) * 580;
  const y = (n: number) => 14 + (1 - n / max) * 184;
  const min = points.reduce((a, b) => b.index < a.index ? b : a);
  const maxPoint = points.reduce((a, b) => b.index > a.index ? b : a);
  const polyline = points.map(p => `${x(p).toFixed(1)},${y(p.index).toFixed(1)}`).join(" ");
  return <><svg viewBox="0 0 640 226" role="img" aria-label="Barbault 行星周期指数曲线" className="mundane-cycle-graph">
    {[0, max / 2, max].map(v => <g key={v}><line x1="46" x2="626" y1={y(v)} y2={y(v)} stroke="currentColor" opacity=".2" strokeDasharray="3 3" />
      <text x="40" y={y(v) + 4} textAnchor="end" fill="currentColor" fontSize="10">{Math.round(v)}</text></g>)}
    <polygon points={`46,198 ${polyline} 626,198`} fill="var(--horosa-hue-purple)" opacity=".12" />
    <polyline points={polyline} fill="none" stroke="var(--horosa-hue-purple)" strokeWidth="1.6" />
    <circle cx={x(min)} cy={y(min.index)} r="3.6" fill="#c0392b" /><circle cx={x(maxPoint)} cy={y(maxPoint.index)} r="3.6" fill="#27ae60" />
    <text x="46" y="216" fill="currentColor" fontSize="10">{yearLabel(points[0].year)}</text><text x="626" y="216" fill="currentColor" textAnchor="end" fontSize="10">{yearLabel(points[points.length - 1].year)}</text>
  </svg><div className="mundane-cycle-extrema"><span>最深谷 {yearLabel(min.year)}-{String(min.month).padStart(2, "0")}（{Math.round(min.index)}°）· 聚集</span>
    <span>最高峰 {yearLabel(maxPoint.year)}-{String(maxPoint.month).padStart(2, "0")}（{Math.round(maxPoint.index)}°）· 四散</span></div>
    <small>{series.harm&&series.harm>1?`${series.harm} 次谐波 · `:''}{points.length} 点 · 满刻度 {Math.round(max)}°（地心黄经）</small></>;
}

export function MundaneCyclesPanel({ active, activeTab, rulesetKey, onCast }: { active: boolean; activeTab: string; rulesetKey: string; onCast: (row: CycleRow) => void }) {
  const [pair, setPair] = useState("jupiter-saturn"), [aspect, setAspect] = useState(0), [center, setCenter] = useState("geo");
  const [start, setStart] = useState("1300"), [end, setEnd] = useState("2200");
  const [bbSet, setBbSet] = useState("slow5"), [bbStart, setBbStart] = useState("1900"), [bbEnd, setBbEnd] = useState("2050");
  const [bbHarm,setBbHarm]=useState(1);
  const [ageModel, setAgeModel] = useState("fagan");
  const cycles = useTask<CycleResult>(), mars = useTask<CycleRow[]>(), barbault = useTask<Series>();
  const cfg = rulesetConfig(rulesetKey);
  const cyclePairs = CYCLE_PAIRS as CyclePairItem[];
  const cycleAspects = CYCLE_ASPECTS as CycleAspectItem[];
  const barbaultSets = BARBAULT_SETS as BarbaultSetItem[];
  const allowedPairs = cfg.showOuterCycles === false ? cyclePairs.filter(p => ["jupiter-saturn", "mars-saturn"].includes(p.key)) : cyclePairs;
  useEffect(() => {
    if (!allowedPairs.some(item => item.key === pair)) { setPair("jupiter-saturn"); cycles.invalidate(); }
  }, [rulesetKey, pair, cycles.invalidate]);
  const runCycles = useCallback(() => {
    void cycles.run(async () => {
      const [startYear, endYear] = range(start, end);
      const rich = pair === "jupiter-saturn" && aspect === 0;
      const names = pair.split("-").map(name => name[0].toUpperCase() + name.slice(1));
      const params = rich ? { startYear, endYear } : { startYear, endYear, p1: names[0], p2: names[1], aspect, ...(center === "helio" ? { center } : {}) };
      const response = await nativeRequest(rich ? "/astroextra/greatconj" : "/astroextra/planetcycles", { body: JSON.stringify(params), timeoutMs: 90000 });
      const result = response?.Result ?? response;
      return { rows: rowsOf(rich ? result?.conjunctions ?? (Array.isArray(result) ? result : null) : result?.events), mode: rich ? "ages" : "flat" };
    });
  }, [cycles.run, start, end, pair, aspect, center]);
  const initialized = useRef(false);
  useEffect(() => { if (active && activeTab==='cycles' && !initialized.current) { initialized.current = true; runCycles(); } }, [active,activeTab,runCycles]);
  const changeCycle = (setter: (value: string) => void, value: string, affectsMars = false) => { setter(value); cycles.invalidate(); if (affectsMars) mars.invalidate(); };
  const runMars = () => void mars.run(async () => {
    const [startYear, endYear] = range(start, end);
    const response = await nativeRequest("/astroextra/planetcycles", { body: JSON.stringify({ startYear, endYear, p1: "Mars", p2: "Saturn", aspect: 0 }), timeoutMs: 90000 });
    return detectMarsSaturnCancer(rowsOf((response?.Result ?? response)?.events));
  });
  const runBarbault = () => void barbault.run(async () => {
    const [startYear, endYear] = range(bbStart, bbEnd);
    const selected = barbaultSets.find(item => item.key === bbSet) || barbaultSets[0];
    const span = endYear - startYear, stepMonths = span > 160 ? 12 : span > 80 ? 6 : 3;
    const response = await nativeRequest("/astroextra/barbault", { body: JSON.stringify({ startYear, endYear, stepMonths, planets: selected.planets,...(bbHarm>1?{harm:bbHarm}:{}) }), timeoutMs: 90000 });
    const result = response?.Result ?? response;
    if (!Array.isArray(result?.points) || !result.points.length || result.points.some((p: Point) => !Number.isFinite(p.index) || !Number.isInteger(p.year) || !Number.isInteger(p.month))) throw new Error("未取得有效的行星周期指数。");
    const maxIndex = Number(result.maxIndex) || selected.planets.length * (selected.planets.length - 1) / 2 * 180;
    return { points: result.points, maxIndex,harm:result.harm??bbHarm };
  });
  const eras = cycles.data?.mode === "ages" ? computeConjunctionEras(cycles.data.rows) : null;
  const ages = cycles.data?.mode === "ages" ? computeAges(cycles.data.rows) : [];
  const eraSpan = eras?.segments.length ? eras.segments[eras.segments.length - 1].to - eras.segments[0].from || 1 : 1;
  const kindLabels: Record<string, string> = { stable_shift: "变迁", precursor: "变迁前奏", oscillation: "过渡振荡", greatest: "大变迁·回火" };
  const age = computeCurrentAge(currentYear(), ageModel);
  return <div hidden={!active}>
    {activeTab === "cycles" && <>
      <Card title="行星周期 · 木土大合相·时代纪元">
        <p>慢星周期标记时代脉动。木土合每约 20 年一会、约 200 年轮转一象；其余慢星对的合/冲亦为重大历史节点。</p>
        <div className="mundane-cycle-controls"><FieldSelect ariaLabel="行星周期星对" value={pair} onChange={value => changeCycle(setPair, value)} options={allowedPairs.map(p => ({ value: p.key, label: p.cn }))} />
          <FieldSelect ariaLabel="行星周期相位" value={aspect} onChange={value => { setAspect(value); cycles.invalidate(); }} options={cycleAspects.map(a => ({ value: a.v, label: a.cn }))} />
          <FieldSelect ariaLabel="行星周期中心" value={center} onChange={value => changeCycle(setCenter, value)} options={[{ value: "geo", label: "地心" }, { value: "helio", label: "日心" }]} /></div>
        <div className="mundane-cycle-controls"><Range prefix="周期" start={start} end={end} onStart={v => changeCycle(setStart, v, true)} onEnd={v => changeCycle(setEnd, v, true)} />
          <ShadcnButton variant="outline" size="sm" type="button" disabled={cycles.busy} onClick={runCycles}>{cycles.busy ? "计算中…" : "计算"}</ShadcnButton><small>前3000–3000</small></div>
        {cycles.error && <p role="alert">{cycles.error}</p>}
        {cycles.data && <div className="mundane-cycle-list">{cycles.data.mode === "ages" ? (ages as CycleAgeItem[]).map(a => <div key={a.epochY} className="mundane-cycle-age" style={{ borderLeftColor: ELEMENT_COLOR[a.element] }}>
          <div className="mundane-cycle-age-head" style={{ background: ELEMENT_BG[a.element] }}><strong>{astroSymbol(SIGNS[a.leadingSignKey]?.en)} {a.leadingCn}时代</strong><span style={{ color: ELEMENT_COLOR[a.element] }}>{ELEMENT_CN[a.element]}象 · {dignityText(a.dignities)}</span></div>
          <div className="mundane-cycle-age-body">{a.conjs.map((row: CycleRow, index: number) => <div key={`${row.year}-${row.month}-${row.day}-${index}`}>
            {index % 3 === 0 && <small style={{ color: ELEMENT_COLOR[triadPhase(a.conjs.slice(index, index + 3), a.element).el] }}>{triadPhase(a.conjs.slice(index, index + 3), a.element).label}</small>}<CycleEvent row={row} ageElement={a.element} onCast={onCast} /></div>)}</div>
        </div>) : cycles.data.rows.map((row, index) => <CycleEvent key={`${row.year}-${row.month}-${row.day}-${index}`} row={row} onCast={onCast} />)}</div>}
        {cycles.data && <small>{cycles.data.rows.length ? `共 ${cycles.data.rows.length} 次；点击会合行按精确时刻起事件盘。` : "该年段内无符合条件的事件。"}</small>}
        <details><summary>参考纪年表（1603–2100 · 静态对照）</summary>{(GREAT_CONJ_TABLE as GreatConjStaticRow[]).map(r => <div key={r.year}>{r.year} · {r.deg}° {SIGNS[r.sign]?.cn || r.sign} · {r.note}</div>)}</details>
      </Card>
      <Card title="历史会合分期"><p>木土会合按约 20 年、240 年、960 年三层周期分期。</p>
        {eras?.segments.length ? <><div className="mundane-era-timeline" aria-label="历史会合分期时间轴">{(eras.segments as EraSegment[]).map((s, index: number) => <div key={index} title={`${s.elementCn}象 ${yearLabel(s.from)}–${yearLabel(s.to)}`}
          style={{ flex: `${Math.max(s.to - s.from, eraSpan * .02)} 0 0`, background: ELEMENT_COLOR[s.element] }}>{(s.to - s.from) / eraSpan > .12 ? `${s.elementCn} ${yearLabel(s.from)}–` : ""}</div>)}</div>
          <div aria-label="历史会合变迁点">{(eras.marks as EraMark[]).map((m, index: number) => <div className="mundane-era-mark" key={`${m.year}-${index}`}><span>{yearLabel(m.year)}</span>{" "}<span style={{ color: ELEMENT_COLOR[m.element] }}>→ {m.elementCn}象</span>{" "}<span>{kindLabels[m.kind] || m.kind}</span></div>)}</div></> : <p>先计算木土会合，再按元素分期。</p>}
        <strong>三层周期</strong>{(CONJUNCTION_LAYERS as ConjunctionLayerItem[]).map(l => <div key={l.key}>{l.cn} · 名义 {l.nominalYears} 年 / 实 {l.observedYears} · {l.meaning}</div>)}
        <strong>平行三元</strong>{(PARALLEL_TRIADS as ParallelTriadItem[]).map(t => <div key={t.key}>{t.cn} · {t.note}</div>)}
        <div>土火合于巨蟹 <ShadcnButton variant="outline" size="sm" type="button" disabled={mars.busy} onClick={runMars}>{mars.busy ? "计算中…" : "计算命中年"}</ShadcnButton></div>
        {mars.error && <p role="alert">{mars.error}</p>}{mars.data && <div aria-label="土火合巨蟹结果">{mars.data.length ? mars.data.map(row => `${yearLabel(row.year)}-${String(row.month).padStart(2, "0")}`).join("、") : "该年段内无土火合于巨蟹。"}</div>}
      </Card>
    </>}
    {activeTab === "barbault" && <Card title="Barbault 行星周期指数">
      {!cfg.showBarbault ? <p>当前规则集不包含外行星；切换至现代或 Barbault 周期规则集即可启用。</p> : <>
        <p>取慢星两两黄经角距之和成聚散曲线，低谷为聚集，高峰为四散。</p>
        <div className="mundane-cycle-controls"><FieldSelect ariaLabel="Barbault 星体组合" value={bbSet} onChange={value => { setBbSet(value); barbault.invalidate(); }} options={barbaultSets.map(item => ({ value: item.key, label: item.cn }))} />
          <FieldSelect ariaLabel="Barbault 谐波" value={bbHarm} onChange={value=>{setBbHarm(value);barbault.invalidate();}} options={[{value:1,label:'原指数'},...[2,3,4].map(value=>({value,label:`${value} 次谐波`}))]}/>
          <Range prefix="Barbault " start={bbStart} end={bbEnd} onStart={v => { setBbStart(v); barbault.invalidate(); }} onEnd={v => { setBbEnd(v); barbault.invalidate(); }} />
          <ShadcnButton variant="outline" size="sm" type="button" disabled={barbault.busy} onClick={runBarbault}>{barbault.busy ? "计算中…" : "绘制"}</ShadcnButton></div>
        {barbault.error && <p role="alert">{barbault.error}</p>}{barbault.data ? <BarbaultGraph series={barbault.data} /> : <p>设定慢星组合与年段后点「绘制」。</p>}
      </>}
    </Card>}
    {activeTab === "greatyear" && <Card title="大年与时代"><p>岁差周期约 {GREAT_YEAR_CONST.precessionYears.toLocaleString()} 年；柏拉图月约 {GREAT_YEAR_CONST.platonicMonthYears.join("–")} 年。{AGE_SEQUENCE_NOTE}</p>
      <div>差值体系 <FieldSelect ariaLabel="大年差值体系" value={ageModel} onChange={setAgeModel} options={[{ value: "fagan", label: "Fagan/Bradley" }, { value: "lahiri", label: "Lahiri" }]} /></div>
      <p aria-label="当前大年时代">{currentYear()} 年春分点 · 恒星{age.signCn} {age.degInSign.toFixed(2)}° → 当前为{age.currentAgeCn}；差值 {age.ayanamsa.toFixed(3)}°</p>
      {(AGE_BOUNDARY_METHODS as AgeBoundaryMethodItem[]).map(m => <div key={m.key}>{m.cn} · {m.boundary} · {m.how}</div>)}
      <details><summary>宝瓶座时代各家定年（{AGE_CLAIMS_RANGE}）</summary>{(AGE_CLAIMS as AgeClaimItem[]).map(c => <div key={c.key}>{c.year}：{c.basis}</div>)}</details><p>{TIDAL_NOTE}</p>
    </Card>}
  </div>;
}
