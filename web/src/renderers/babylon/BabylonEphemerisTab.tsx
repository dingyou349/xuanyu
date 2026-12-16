import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useMemo, useState, type ReactNode } from "react";
import {
  DATE_CONSTANTS,
  LUNAR_PHI,
  PERIOD_RELATIONS,
  SYSTEM_A,
  SYSTEM_B,
  TRAPEZOID,
  cPrime,
  dayLengthC,
  jupiterSeriesA,
  jupiterSeriesB,
  lunarBSeq,
  lunarFSeqA,
  lunarPhiSeq,
  marsSeriesA,
  mercurySeriesA,
  sarosPattern,
  saturnSeriesA,
  sexFormat,
  sexParse,
  venusSeriesA,
  verifyPeriods,
} from "../../platform/babylon";
import { FieldSelect } from "../../components/shared/FieldSelect";
import {
  CONTROL_STYLE,
  cellStyle,
  noteStyle,
  paneStyle,
  signDeg,
  type BabylonResolvedOptions,
  type BabylonSeriesPoint,
  type BabylonStepZone,
  type BabylonZigzagParams,
} from "./babylonTypes";
import { BabylonDetails, Block, Caveat } from "./BabylonSharedParts";

interface PeriodRelationItem {
  planet: string;
  Pi: number | string;
  Z: number | string;
  Y: number | string;
  arc: string;
  arcDec: number | string;
  note?: string;
}

interface DateConstantItem {
  planet: string;
  c: string | number;
  baseMonths: number | string;
  variants?: string;
}

interface MercuryPhaseConfig {
  period: string;
  dLam: string;
  c: string;
  zones: BabylonStepZone[];
}

interface PeriodCheckRow {
  name: string;
  ok: boolean;
  val?: number;
}

function BabylonStepGraph({ zones }: { zones: BabylonStepZone[] }) {
  const W = 520, H = 130, pad = 26;
  const values = zones.map(z => sexParse(z.w) as number);
  const max = Math.max(...values) * 1.12, min = Math.min(...values) * 0.85;
  const x = (lon: number) => pad + lon / 360 * (W - pad * 2);
  const y = (value: number) => H - pad / 2 - (value - min) / (max - min) * (H - pad * 1.4);
  return (
    <svg role="img" aria-label="会合弧阶梯函数" viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", maxWidth: 640 }}>
      <line x1={pad} y1={H - pad / 2} x2={W - pad} y2={H - pad / 2} stroke="var(--xy-chart-stroke-subtle)" />
      {[0, 90, 180, 270, 360].map(d => <text key={d} x={x(d)} y={H - 2} fontSize="11" textAnchor="middle" fill="currentColor">{d}°</text>)}
      {zones.map((z, i) => {
        const to = z.to < z.from ? z.to + 360 : z.to, value = sexParse(z.w) as number;
        return (
          <g key={i}>
            <line x1={x(z.from)} y1={y(value)} x2={x(Math.min(to, 360))} y2={y(value)} stroke="var(--xy-gold)" strokeWidth="2.2" />
            {to > 360 && <line x1={x(0)} y1={y(value)} x2={x(to - 360)} y2={y(value)} stroke="var(--xy-gold)" strokeWidth="2.2" />}
            <text x={x((z.from + (to - z.from) / 2) % 360)} y={y(value) - 5} fontSize="11" textAnchor="middle" fill="currentColor">{z.w}</text>
          </g>
        );
      })}
    </svg>
  );
}

function BabylonZigzagGraph({ params, count, label }: { params: BabylonZigzagParams; count: number; label: string }) {
  const W = 520, H = 130, pad = 26;
  const min = sexParse(params.m) as number, max = sexParse(params.M) as number, step = sexParse(params.d) as number;
  let value = sexParse(params.mu) as number, dir = 1;
  const values = Array.from({ length: count }, () => {
    const out = value; value += dir * step;
    if (value > max) { value = 2 * max - value; dir = -1; }
    else if (value < min) { value = 2 * min - value; dir = 1; }
    return out;
  });
  const x = (i: number) => pad + i / (count - 1) * (W - pad * 2);
  const y = (v: number) => H - pad / 2 - (v - min * 0.98) / (max * 1.02 - min * 0.98) * (H - pad * 1.4);
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", maxWidth: 640 }}>
      <line x1={pad} y1={y(max)} x2={W - pad} y2={y(max)} stroke="var(--xy-chart-danger)" strokeDasharray="3,3" />
      <line x1={pad} y1={y(min)} x2={W - pad} y2={y(min)} stroke="var(--xy-success)" strokeDasharray="3,3" />
      <text x={W - pad + 2} y={y(max) + 3} fontSize="11" fill="var(--xy-chart-danger)">M</text>
      <text x={W - pad + 2} y={y(min) + 3} fontSize="11" fill="var(--xy-success)">m</text>
      <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke="var(--xy-gold)" strokeWidth="1.6" />
    </svg>
  );
}

export function EphemerisTab({
  lons, opts, sidereal, referenceLayout, schemePanel,
}: {
  lons: Record<string, number | undefined>;
  opts: BabylonResolvedOptions;
  sidereal: boolean;
  referenceLayout: boolean;
  schemePanel: ReactNode;
}) {
  const [planet, setPlanet] = useState<string>("jupiter");
  const [mercuryPhase, setMercuryPhase] = useState<string>("mf");
  const [venusPhase, setVenusPhase] = useState<string>("el");
  const useB = opts.ephemerisSource === "systemB";
  const anchor = lons[planet] !== undefined ? lons[planet]! : 0;

  const series = useMemo<BabylonSeriesPoint[] | null>(() => {
    try {
      if (planet === "jupiter") return (useB ? jupiterSeriesB(anchor, 24) : jupiterSeriesA(anchor, 24)) as BabylonSeriesPoint[];
      if (planet === "saturn") return saturnSeriesA(anchor, 24) as BabylonSeriesPoint[];
      if (planet === "mars") return marsSeriesA(anchor, 24) as BabylonSeriesPoint[];
      if (planet === "venus") return venusSeriesA(anchor, venusPhase, 24) as BabylonSeriesPoint[];
      if (planet === "mercury") return mercurySeriesA(anchor, mercuryPhase, 24) as BabylonSeriesPoint[];
    } catch {
      return null;
    }
    return null;
  }, [planet, anchor, useB, venusPhase, mercuryPhase]);

  const moonRows = useMemo(() => {
    const n = 24;
    const phi = lunarPhiSeq(n) as number[];
    const lonsSun = lunarBSeq(lons.sun || 0, n) as Array<{ lon: number; w: number }>;
    const f = lunarFSeqA(n) as number[];
    let prevC: number | null = null;
    return Array.from({ length: n }, (_, i) => {
      const c = dayLengthC(lonsSun[i].lon, opts.solstice === "B8" ? 8 : 10) as number;
      const cp = prevC === null ? null : (cPrime(prevC, c) as number);
      prevC = c;
      return { i: i + 1, phi: phi[i], b: lonsSun[i].lon, bw: lonsSun[i].w, c, cp, f: f[i] };
    });
  }, [lons.sun, opts.solstice]);

  const period = (PERIOD_RELATIONS as PeriodRelationItem[]).find((p) => p.planet === planet);
  const dc = (DATE_CONSTANTS as DateConstantItem[]).find((p) => p.planet === planet);
  const mercurySystemA = SYSTEM_A.mercury as Record<string, MercuryPhaseConfig>;
  const venusSystemA = SYSTEM_A.venus as Record<string, BabylonStepZone[]>;
  const zones: BabylonStepZone[] | null = planet === "jupiter" ? (SYSTEM_A.jupiter.zones as BabylonStepZone[])
    : planet === "saturn" ? (SYSTEM_A.saturn.zones as BabylonStepZone[])
    : planet === "mars" ? (SYSTEM_A.mars.zones as BabylonStepZone[])
    : planet === "mercury" ? mercurySystemA[mercuryPhase].zones
    : planet === "venus" && venusPhase !== "el" ? venusSystemA[venusPhase] : null;

  const content = (
    <section className={referenceLayout ? "babylon-ephemeris-content" : undefined} style={referenceLayout ? { ...paneStyle, padding: 10, gap: 8, borderRadius: 10 } : paneStyle} aria-label="巴比伦数理星历">
      <div className={referenceLayout ? "babylon-ephemeris-toolbar" : undefined} style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <div className={referenceLayout ? "babylon-planet-segment" : undefined} style={referenceLayout ? undefined : { display: "flex", gap: 6, flexWrap: "wrap" }}>
          {[["jupiter", "木星"], ["saturn", "土星"], ["mars", "火星"], ["venus", "金星"], ["mercury", "水星"], ["moon", "月亮"]].map(([k, label]) => (
            <ShadcnButton unstyled key={k} type="button" onClick={() => setPlanet(k)} aria-pressed={planet === k}
              style={referenceLayout ? undefined : { ...CONTROL_STYLE, background: planet === k ? "var(--xy-accent-soft)" : "transparent" }}>{label}</ShadcnButton>
          ))}
        </div>
        {planet === "mercury" ? (
          <div className="babylon-phase-control"><FieldSelect ariaLabel="水星相位" value={mercuryPhase} onChange={setMercuryPhase}
            options={[["mf", "晨初见 Γ"], ["ef", "昏初见 Ξ"], ["ml", "晨末见 Σ"], ["el", "昏末见 Ω"]].map(([value, label]) => ({ value, label }))} /></div>
        ) : null}
        {planet === "venus" ? (
          <div className="babylon-phase-control"><FieldSelect ariaLabel="金星相位" value={venusPhase} onChange={setVenusPhase}
            options={[["el", "昏末见 Ω(恒 215;30)"], ["mf", "晨初见 Γ"], ["ml", "晨末见 Σ"], ["ef", "昏初见 Ξ"]].map(([value, label]) => ({ value, label }))} /></div>
        ) : null}
      </div>
      {zones && <div className={referenceLayout ? "babylon-ephemeris-card" : undefined}><Block title="阶梯函数（会合弧随黄经分带）"><BabylonStepGraph zones={zones} /></Block></div>}
      {planet === "jupiter" && useB && <div className={referenceLayout ? "babylon-ephemeris-card" : undefined}><Block title="锯齿函数（会合弧随序号）"><BabylonZigzagGraph params={SYSTEM_B.jupiter as BabylonZigzagParams} count={30} label="木星锯齿函数" /></Block></div>}
      {!referenceLayout && planet === "moon" && <Block title="Φ 列锯齿（前 40 步）"><BabylonZigzagGraph params={LUNAR_PHI as BabylonZigzagParams} count={40} label="月亮 Φ 锯齿函数" /></Block>}
      {!referenceLayout && <div style={noteStyle}>
        锚 = 本盘该行星恒星黄经{!sidereal ? "（本盘非毕宿锚口径 → 暂取 0 度作算法示意）" : ""}；
        递推口径：{useB ? (planet === "jupiter" ? "锯齿函数（System B · 木星表）" : "阶梯函数（System A；锯齿 B 仅木星有表）") : `阶梯函数（System A${opts.ephemerisSource === "swiss" ? "，锚点取现代实位" : ""}）`}。
      </div>}
      {planet === "moon" ? (
        <div className={referenceLayout ? "babylon-ephemeris-card" : undefined}>
          {referenceLayout && <div className="babylon-block-title">月亮多列星历（逐朔望；可真算列）</div>}
          <SharedTable density="compact" containerProps={{ style: { overflowX: "auto" } }}>
            <thead><tr style={{ opacity: 0.65 }}><th style={cellStyle}>行</th><th style={cellStyle}>Φ(UŠ)</th><th style={cellStyle}>B 太阳黄经</th><th style={cellStyle}>太阳月速</th><th style={cellStyle}>C 昼长(UŠ)</th><th style={cellStyle}>C′</th><th style={cellStyle}>F 月速(°/日)</th></tr></thead>
            <tbody>
              {moonRows.map((r) => (
                <tr key={r.i}>
                  <td style={cellStyle}>{r.i}</td>
                  <td style={cellStyle}>{sexFormat(r.phi, { frac: 2, intGroups: true })}</td>
                  <td style={cellStyle}>{signDeg(r.b)}</td>
                  <td style={cellStyle}>{sexFormat(r.bw, { frac: 2 })}</td>
                  <td style={cellStyle}>{r.c.toFixed(1)}</td>
                  <td style={cellStyle}>{r.cp === null ? "—" : r.cp.toFixed(2)}</td>
                  <td style={cellStyle}>{sexFormat(r.f, { frac: 2 })}</td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
          <Caveat>Φ 锯齿 M={LUNAR_PHI.M} / m={LUNAR_PHI.m} / d={LUNAR_PHI.d}（周期 6247 月 ≈ 505 年）；B 太阳两带 快 30;0（处女13°→双鱼27°）/慢 28;7,30；C 按 3:2 比（216/144/180 UŠ）。F 极值为由 μ/d/周期派生（非原校）；E(黄纬)/Ψ(食分)/G/J 之精确参数未公开原校——结构：Φ→E→Ψ（节点偏移 ±6 finger）、K=G+J、M(n)=M(n−1)+29ᵈ+K。</Caveat>
        </div>
      ) : series ? (
        <div className={referenceLayout ? "babylon-ephemeris-card" : undefined}>
          {referenceLayout && <><div className="babylon-block-title">现象序列（自本盘位置推演 24 步）</div><div style={noteStyle}>
            递推：{useB ? (planet === "jupiter" ? "锯齿函数（System B · 木星表）" : "阶梯函数（System A；锯齿 B 仅木星有表）") : `阶梯函数（System A${opts.ephemerisSource === "swiss" ? "，锚点取现代实位" : ""}）`}。
            {!sidereal && "本盘非毕宿锚口径，锚取 0，仅示算法。"}
          </div></>}
          <SharedTable density="compact" containerProps={{ role: "region", tabIndex: 0, "aria-label": "数据表，可横向滚动" }}>
            <thead><tr style={{ opacity: 0.65 }}><th style={cellStyle}>#</th><th style={cellStyle}>黄经</th><th style={cellStyle}>宫位</th><th style={cellStyle}>会合弧 Δλ</th><th style={cellStyle}>间隔 Δt</th></tr></thead>
            <tbody>
              {series.map((r, i) => (
                <tr key={i}>
                  <td style={cellStyle}>{i + 1}</td>
                  <td style={cellStyle}>{r.lon.toFixed(2)}°</td>
                  <td style={cellStyle}>{signDeg(r.lon)}</td>
                  <td style={cellStyle}>{r.w !== undefined ? `${sexFormat(r.w, { frac: 2 })}°` : "—"}</td>
                  <td style={cellStyle}>{r.months !== undefined ? `${r.months} 月 + ${sexFormat(r.tithi ?? 0, { frac: 2 })} t` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
        </div>
      ) : <div style={noteStyle}>该星相位序列暂不可算（暂无数据）。</div>}
      {referenceLayout && planet === "moon" && <div className="babylon-ephemeris-card"><Block title="Φ 列锯齿（前 40 步）"><BabylonZigzagGraph params={LUNAR_PHI as BabylonZigzagParams} count={40} label="月亮 Φ 锯齿函数" /></Block></div>}
      {!referenceLayout && period ? (
        <Block title="周期关系">
          <div>Π = {period.Pi} 现象 · Z = {period.Z} 黄道回 · Y = {period.Y} 年；均会合弧 = {period.arc}（= {period.arcDec}°）</div>
          {period.note ? <Caveat>{period.note}</Caveat> : null}
        </Block>
      ) : null}
      {(!referenceLayout || planet === "moon") && (
        <div className={referenceLayout ? "babylon-ephemeris-card" : undefined}>
          <Block title="Saros 食可能格局（38 = 33×6 + 5×5）">
            <div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
              {sarosPattern().map((m, i) => <span key={i} style={{ padding: "1px 6px", borderRadius: 6, background: "rgba(148,163,184,.18)", fontSize: 11.5 }}>{m}</span>)}
            </div>
            <Caveat>一 Saros（223 朔望月 ≈ 18 年 11 日 8 时）内食可能之月序；分 5 组 8,7,8,7,8，组内隔 6 月、组间 5 月。选食：黄纬变号附近 |E| 最小（E 规则）或 Ψ′ 刚转正（Ψ′ 规则）。</Caveat>
          </Block>
        </div>
      )}
      {!referenceLayout && (
        <Block title="周期恒等式自检（verifyPeriods）">
          {(verifyPeriods() as PeriodCheckRow[]).map((c) => (
            <div key={c.name} style={{ fontSize: 12.5 }}>{c.ok ? "✓" : "✗"} {c.name}{c.val !== undefined ? `　val=${Number(c.val).toFixed(4)}` : ""}</div>
          ))}
        </Block>
      )}
    </section>
  );

  if (!referenceLayout) return content;
  return (
    <div className="babylon-product-layout">
      <div className="babylon-product-content">{content}</div>
      <BabylonDetails className="babylon-product-settings">
        {schemePanel}
        {period && <section style={paneStyle}><Block title="周期关系"><div>Π = {period.Pi} 现象 · Z = {period.Z} 黄道回 · Y = {period.Y} 年</div><div>均会合弧 = {period.arc}（= {period.arcDec}°）</div>{period.note && <Caveat>{period.note}</Caveat>}</Block></section>}
        {dc && <section style={paneStyle}><Block title="日期常数"><div>Δt = Δλ + c；c = {dc.c} tithi · 整月基数 {dc.baseMonths} 月</div>{dc.variants && <Caveat>变体：{dc.variants}</Caveat>}</Block></section>}
        {planet === "jupiter" && <section style={paneStyle}><Block title="梯形法（速度线性递减）"><div>首 60 日行 10;45°；日 60–120 行 5;30°。</div><div>速度-时间图下面积即行程；等积二分得半程时刻约第 {TRAPEZOID.tau.toFixed(1)} 日（非时间中点）。</div><Caveat>速度线性、位置随时间二次；第一留→冲 −4;25°、冲→第二留 −5;35°（全逆行 −10;0°）。可见期 1/3、1/2、2/3 分别为第一留、冲、第二留。</Caveat></Block></section>}
        {planet === "mercury" && (
          <section style={paneStyle}>
            <Block title="水星四相位分带（逐带核得）">
              {[["mf", "晨初见 Γ"], ["ef", "昏初见 Ξ"], ["ml", "晨末见 Σ"], ["el", "昏末见 Ω"]].map(([key, label]) => {
                const item = mercurySystemA[key];
                return <div key={key}><b>{label}</b>（周期 {item.period}；Δλ={item.dLam}；c={item.c}）<div style={{ opacity: 0.8, fontSize: 11.5 }}>{item.zones.map((z) => `${z.w}@${z.from}°`).join(" · ")}</div></div>;
              })}
              <Caveat>14 个振幅中 9 个大于本带带长，一步常跨两界；另有更早的三列星历系统。</Caveat>
            </Block>
          </section>
        )}
        {(planet === "mars" || planet === "saturn") && <section style={paneStyle}><Block title="锯齿（System B）参数"><div>{planet === "mars" ? `仅均值 μ=${SYSTEM_B.mars.mu} 确；极值未公开原校。` : `仅 d=${SYSTEM_B.saturn.d} 确（三变体同 d）；极值未公开原校。`}</div></Block></section>}
        {planet === "venus" && <section style={paneStyle}><Block title="金星说明"><div>各现象弧值为「超出 360°」部分（真跳 = 360° + 值）；昏末见全黄道恒 215;30°。</div><Caveat>8 年约等于 5 会合（octaeteris）；无真正锯齿系统。</Caveat></Block></section>}
      </BabylonDetails>
    </div>
  );
}
