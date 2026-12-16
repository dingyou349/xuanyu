import { useState } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { FieldSelect } from "../../components/shared";
import {
  AGE_BOUNDARY_METHODS,
  AGE_CLAIMS,
  AGE_CLAIMS_RANGE,
  AGE_SEQUENCE_NOTE,
  ARGHA_RULES,
  BARBAULT_SETS,
  CONJUNCTION_LAYERS,
  ECLIPSE_VEDIC_RULES,
  GARBHA_CONST,
  GARBHA_OMENS,
  GREAT_CONJ_TABLE,
  GREAT_YEAR_CONST,
  KP_NOTES,
  KURMA_DISCLAIMER,
  KURMA_MODERN,
  NAKSHATRA_27,
  NAK_KEYPOINTS,
  NAVANAYAKA_NOTES,
  PARALLEL_TRIADS,
  SAPTA_NADI_COLS,
  SAPTA_NADI_READING,
  SIGN_ORDER,
  TIDAL_NOTE,
  TRANSIT_RULES,
  buildSaptaNadi,
  computeConjunctionEras,
  computeCurrentAge,
  garbhaDeliveryDate,
  kpSubLordAt,
  munthaSign,
  vimshottariFromMoon,
  yearLabel,
} from "../../platform/mundane/index";
import {
  glyphOf,
  pcnV,
  signCnOf,
  type MundaneBackendTask,
  type MundaneBarbaultPoint,
  type MundaneBarbaultResult,
  type MundaneFacts,
  type MundaneGreatConjRow,
  type MundaneNavanayakaData,
} from "./mundaneTypes";
import { BORDER, Block, DANGER, GOLD, MUTED, Missing, noteStyle, rowStyle } from "./MundaneSharedBlocks";

export function MundaneMunthaBlock({ yearNow }: { yearNow: number }) {
  const [founding, setFounding] = useState<number | null>(null);
  const [ascSign, setAscSign] = useState("aries");
  const age = founding != null ? Math.max(0, yearNow - founding) : null;
  const v = age != null ? munthaSign(ascSign, age) : null;
  return (
    <Block title="Muntha 敏感点">
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 6 }}>
        <ShadcnInput
          aria-label="建国年" type="number" className="h-7 w-[90px] px-1.5 text-xs"
          value={founding == null ? "" : founding}
          onChange={e => setFounding(e.target.value === "" ? null : Number(e.target.value))}
        />
        <div style={{ minWidth: 96 }}>
          <FieldSelect ariaLabel="建国上升座" value={ascSign} onChange={setAscSign}
            options={(SIGN_ORDER as string[]).map(value => ({ value, label: signCnOf(value) }))} />
        </div>
      </div>
      {v
        ? <div style={rowStyle}>{`Muntha 敏感点：${signCnOf(v)}（建国上升每年顺进一座，盘龄 ${age}）`}</div>
        : <Missing what="建国年 + 建国上升座（决定 Muntha）" />}
      <div style={noteStyle}>建国以建国盘当本命，其返照辅助年度盘；返照体系另排，与本年度盘互参。</div>
    </Block>
  );
}

export function MundaneVedicOverviewBlocks({
  facts,
  yearNow,
  referenceLayout,
  ingressRoot,
  onRunIngressRoot,
}: {
  facts: MundaneFacts | null;
  yearNow: number;
  referenceLayout: boolean;
  ingressRoot: MundaneBackendTask<{ moment: string }>;
  onRunIngressRoot: (eventKey: string, kind: "solunar" | "vedic") => void;
}) {
  const moonNak = (facts && facts.planets && facts.planets.moon && facts.planets.moon.lon != null)
    ? (() => {
      const i = Math.floor((((facts.planets.moon.lon % 360) + 360) % 360) / (13 + 20 / 60));
      return { idx: i, cn: NAKSHATRA_27[i], key: NAK_KEYPOINTS[i] || null };
    })()
    : null;
  return (
    <>
      <Block
        title="吠陀世运 · 年度盘"
        extra={!referenceLayout && <ShadcnButton variant="outline" size="compact" type="button" onClick={() => onRunIngressRoot("ingress_0", "vedic")} disabled={ingressRoot.busy}>{ingressRoot.busy ? "求根中…" : "排梅沙入境"}</ShadcnButton>}
      >
        <div style={noteStyle}>梅沙入境（恒星太阳过 0° 恒星白羊，约 4 月 13–14）为年度主盘；全程恒星黄道 Lahiri。</div>
        {ingressRoot.err ? <div style={{ ...noteStyle, color: DANGER }}>{ingressRoot.err}</div> : null}
        {ingressRoot.data ? <div style={rowStyle}>{`当前入境时刻：${ingressRoot.data.moment}`}</div> : <Missing what="梅沙入境时刻（请点击按钮排盘计算）" />}
        {moonNak
          ? <div style={rowStyle}>{`盘中月宿：${moonNak.cn}（第 ${moonNak.idx + 1} 宿）${moonNak.key ? ` ${moonNak.key}` : ""}`}</div>
          : <Missing what="请先起盘查看月亮黄经" />}
      </Block>
      <MundaneMunthaBlock yearNow={yearNow} />
    </>
  );
}

export function MundaneVedicNavanayakaBlock({
  navanayaka,
  onRunNavanayaka,
}: {
  navanayaka: MundaneBackendTask<MundaneNavanayakaData>;
  onRunNavanayaka: () => void;
}) {
  const nv = navanayaka.data;
  return (
    <Block title="年之九主" extra={<ShadcnButton variant="outline" size="compact" type="button" onClick={onRunNavanayaka} disabled={navanayaka.busy}>{navanayaka.busy ? "计算中…" : "计算年之九主"}</ShadcnButton>}>
      <div style={noteStyle}>按九事件（阴历年首 + 八次恒星入境）所在星期之主定各职。</div>
      {navanayaka.err ? <div style={{ ...noteStyle, color: DANGER }}>{navanayaka.err}</div> : null}
      {nv ? (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, margin: "6px 0" }}>
            {nv.offices.map(o => (
              <div key={o.key} style={{ border: `1px solid ${BORDER}`, borderRadius: 8, padding: "4px 6px", textAlign: "center" }}>
                <div style={{ fontSize: 12, fontWeight: 700 }}>{`${o.cn}${o.cnVariant ? `/${o.cnVariant}` : ""}`}</div>
                <div style={{ fontSize: 12.5 }}>{`${o.lord ? pcnV(o.lord) : "待定"}${o.moment ? `（${String(o.moment).slice(0, 16)}）` : ""}`}</div>
                <div style={{ fontSize: 10.5, color: MUTED }}>{o.domain}</div>
              </div>
            ))}
          </div>
          {nv.readings.map((t, i) => <div key={i} style={rowStyle}>{t}</div>)}
          <div style={noteStyle}>{(NAVANAYAKA_NOTES as string[]).join(" ")}</div>
        </>
      ) : <Missing what="年之九主（请点击按钮推算）" />}
    </Block>
  );
}

interface VimshottariPeriod { key: string; cn: string; fromYear: number; toYear: number; meaning: string }

export function MundaneVedicDashaBlock({
  facts,
  ingressMoment,
  yearNow,
  vedicYearLen,
}: {
  facts: MundaneFacts | null;
  ingressMoment: string | undefined;
  yearNow: number;
  vedicYearLen: number;
}) {
  const r = (facts && facts.planets && facts.planets.moon && facts.planets.moon.lon != null)
    ? vimshottariFromMoon(
      facts.planets.moon.lon,
      ingressMoment ? String(ingressMoment).slice(0, 10) : `${yearNow}-04-14`,
      vedicYearLen === 360 ? 360 : 365.2425,
    )
    : null;
  return (
    <Block title="世运大运（Vimshottari）">
      <div style={noteStyle}>{`年长口径 ${vedicYearLen === 360 ? "360（传统）" : "365.2425（现代）"}；起运以盘中恒星月亮所在宿。`}</div>
      {!r ? <Missing what="请先起盘查看月亮黄经" /> : (
        <>
          <div style={rowStyle}>{`起运主 ${pcnV(r.lordKey)}（月在第 ${r.nakIdx + 1} 宿，余额 ${(r.balanceRatio * 100).toFixed(1)}%）· 九主合 120 年循环`}</div>
          {(r.periods as VimshottariPeriod[]).map(p => (
            <div key={`${p.key}-${p.fromYear}`} style={rowStyle}>{`${p.cn} 大运 ${p.fromYear}–${p.toYear}：${p.meaning}`}</div>
          ))}
          <div style={noteStyle}>子期 =（子主年/120）× 大期年；建国时刻常有争议，须与入境/食/会合/流运合参。</div>
        </>
      )}
    </Block>
  );
}

interface KpSubLordRow { k: string; nakIdx: number; starLord: string; subLord: string }

export function MundaneVedicKpBlock({ facts }: { facts: MundaneFacts | null }) {
  const rows: KpSubLordRow[] = [];
  if (facts && facts.planets) {
    ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"].forEach(k => {
      const p = facts.planets?.[k];
      if (p && p.lon != null) rows.push({ k, ...(kpSubLordAt(p.lon) as Omit<KpSubLordRow, "k">) });
    });
  }
  return (
    <Block title="KP 副主链（243 副）">
      {rows.length
        ? rows.map(r => (
          <div key={r.k} style={rowStyle}>{`${pcnV(r.k)} · 所在宿 ${NAKSHATRA_27[r.nakIdx]} · 宿主 ${pcnV(r.starLord)} · 副主 ${pcnV(r.subLord)}`}</div>
        ))
        : <Missing what="请先起盘查看七曜黄经" />}
      {(KP_NOTES as string[]).map((t, i) => <div key={i} style={noteStyle}>{t}</div>)}
    </Block>
  );
}

export function MundaneVedicWeatherBlock({
  garbhaDate,
  onGarbhaDateChange,
}: {
  garbhaDate: string;
  onGarbhaDateChange: (value: string) => void;
}) {
  const cols = buildSaptaNadi() as string[][];
  const delivery = garbhaDate ? garbhaDeliveryDate(garbhaDate) : null;
  const saptaCols = SAPTA_NADI_COLS as Array<{ key: string; cn: string }>;
  return (
    <Block title="天气与农业">
      <div style={rowStyle}>{`云之孕（孕期固定 ${GARBHA_CONST.gestationDays} 日）`}</div>
      <div style={noteStyle}>{GARBHA_CONST.note}</div>
      <div style={{ display: "flex", gap: 6, alignItems: "center", margin: "6px 0", flexWrap: "wrap" }}>
        <ShadcnInput aria-label="受孕日" className="h-7 w-[150px] px-1.5 text-xs" placeholder="受孕日 YYYY-MM-DD" value={garbhaDate} onChange={e => onGarbhaDateChange(e.target.value)} />
        <span style={rowStyle}>{delivery ? `→ 预测降雨日 ${delivery}` : "→ 预测降雨日 暂无数据"}</span>
      </div>
      <div style={noteStyle}>{`${GARBHA_OMENS.good} ${GARBHA_OMENS.bad}`}</div>
      <div style={{ ...rowStyle, marginTop: 6 }}>七潮盘（自昴宿区蛇行 28 宿入 7 列）</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}>
        {saptaCols.map((c, ci) => (
          <div key={c.key} style={{ border: `1px solid ${BORDER}`, borderRadius: 6, padding: "3px 2px", textAlign: "center" }}>
            <div style={{ fontSize: 10, fontWeight: 700 }}>{c.cn}</div>
            {(cols[ci] || []).map((n, i) => <div key={i} style={{ fontSize: 9.5, color: MUTED }}>{n}</div>)}
          </div>
        ))}
      </div>
      <div style={noteStyle}>{SAPTA_NADI_READING}</div>
      <div style={{ ...rowStyle, marginTop: 6 }}>物价通则</div>
      <div style={noteStyle}>{`商品配座（古籍例：金=白羊与摩羯）。${ARGHA_RULES.rule}`}</div>
    </Block>
  );
}

export function MundaneVedicTransitBlock() {
  const transitRules = TRANSIT_RULES as Array<{ cn: string; span: string; effect: string }>;
  const vedicEclipseRules = ECLIPSE_VEDIC_RULES as string[];
  const kurmaModern = KURMA_MODERN as Array<{ sign: string; region: string }>;
  return (
    <Block title="过境与分野">
      <div style={rowStyle}>土木过境通则</div>
      {transitRules.map((r, i) => <div key={i} style={rowStyle}>{`${r.cn} · ${r.span} · ${r.effect}`}</div>)}
      <div style={{ ...rowStyle, marginTop: 6 }}>食与彗星</div>
      {vedicEclipseRules.map((t, i) => <div key={i} style={rowStyle}>· {t}</div>)}
      <div style={{ ...rowStyle, marginTop: 6 }}>龟形分野（座级 · 古籍已给数例）</div>
      <div style={rowStyle}>{kurmaModern.map(k => `${signCnOf(k.sign)} = ${k.region}`).join(" · ")}</div>
      <div style={{ ...noteStyle, marginTop: 4 }}>{KURMA_DISCLAIMER}</div>
    </Block>
  );
}

export function MundaneGreatYearBlock({ yearNow }: { yearNow: number }) {
  const r = computeCurrentAge(yearNow, "fagan");
  const methods = AGE_BOUNDARY_METHODS as Array<{ key: string; cn: string; boundary: string; how: string }>;
  const claims = AGE_CLAIMS as Array<{ key: string; year: string | number; basis: string }>;
  return (
    <Block title="大年与时代">
      <div style={noteStyle}>
        {`岁差周期(大年)≈ ${GREAT_YEAR_CONST.precessionYears.toLocaleString()} 年（常圆整 ${GREAT_YEAR_CONST.roundedYears.toLocaleString()}）；柏拉图月(一个时代)≈ ${GREAT_YEAR_CONST.platonicMonthYears.join("–")} 年；春分点以约 ${GREAT_YEAR_CONST.rateArcsecPerYear}″/年西退。${AGE_SEQUENCE_NOTE}`}
      </div>
      <div style={{ ...rowStyle, fontWeight: 600, color: GOLD, margin: "6px 0" }}>
        {`${yearNow} 年春分点 · 恒星${r.signCn} ${r.degInSign.toFixed(2)}° → 当前为${r.currentAgeCn}`}
      </div>
      <div style={noteStyle}>
        {`差值 ${r.ayanamsa.toFixed(3)}°（Fagan/Bradley 锚点线性近似）。${r.equalBoundaryYear ? `按等分 30° 口径，春分点退入宝瓶约在 ${r.equalBoundaryYear} 年。` : "春分点已入宝瓶区间。"}`}
      </div>
      <div style={{ ...rowStyle, fontWeight: 600, marginTop: 6 }}>时代边界三法</div>
      {methods.map(m => (
        <div key={m.key} style={{ ...rowStyle, borderTop: `1px solid ${BORDER}`, paddingTop: 4, marginTop: 4 }}>
          <div>{`${m.cn} · ${m.boundary}`}</div>
          <div style={noteStyle}>{m.how}</div>
        </div>
      ))}
      <div style={{ ...rowStyle, marginTop: 6 }}>{`宝瓶座时代各家定年（统计区间 ${AGE_CLAIMS_RANGE}）`}</div>
      {claims.map(c => <div key={c.key} style={noteStyle}>{`· ${c.year}：${c.basis}`}</div>)}
      <div style={{ ...noteStyle, marginTop: 4 }}>{TIDAL_NOTE}</div>
    </Block>
  );
}

export function MundaneBarbaultBlock({
  barbault,
  onRunBarbault,
}: {
  barbault: MundaneBackendTask<MundaneBarbaultResult>;
  onRunBarbault: () => void;
}) {
  return (
    <Block
      title="巴博指数（Barbault）行星周期"
      extra={<ShadcnButton variant="outline" size="compact" type="button" onClick={onRunBarbault} disabled={barbault.busy}>{barbault.busy ? "计算中…" : "绘制"}</ShadcnButton>}
    >
      <div style={noteStyle}>{`取慢星两两黄经角距之和成「聚散」曲线（${BARBAULT_SETS[0].cn}）；低谷=聚集（危机），高峰=四散（扩张）。`}</div>
      {barbault.err ? <div style={{ ...noteStyle, color: DANGER }}>{barbault.err}</div> : null}
      {barbault.data ? (() => {
        const pts: MundaneBarbaultPoint[] = barbault.data.points;
        let lo = pts[0]; let hi = pts[0];
        pts.forEach(p => { if (p.index < lo.index) lo = p; if (p.index > hi.index) hi = p; });
        return (
          <div style={rowStyle}>
            <div>{`最深谷（聚集）${yearLabel(lo.year)}-${String(lo.month).padStart(2, "0")}（${Math.round(lo.index)}°）`}</div>
            <div>{`最高峰（四散）${yearLabel(hi.year)}-${String(hi.month).padStart(2, "0")}（${Math.round(hi.index)}°）`}</div>
            <div style={noteStyle}>{`${pts.length} 点（地心黄经精算）。`}</div>
          </div>
        );
      })() : <Missing what="巴博指数（Barbault，请点击「绘制」计算）" />}
    </Block>
  );
}

export function MundaneGreatConjBlocks({
  greatConj,
  onRunGreatConj,
}: {
  greatConj: MundaneBackendTask<MundaneGreatConjRow[]>;
  onRunGreatConj: () => void;
}) {
  const table = GREAT_CONJ_TABLE as MundaneGreatConjRow[];
  const eras = computeConjunctionEras(table) as {
    segments: Array<{ elementCn: string; from: number; to: number }>;
    marks: Array<{ year: number; elementCn: string; kind: string }>;
  };
  const layers = CONJUNCTION_LAYERS as Array<{ key: string; cn: string; nominalYears: number; observedYears: string | number; meaning: string }>;
  const triads = PARALLEL_TRIADS as Array<{ key: string; cn: string; p1: string; p2: string; note: string }>;
  return (
    <>
      <Block
        title="行星周期 · 木土大合相"
        extra={<ShadcnButton variant="outline" size="compact" type="button" onClick={onRunGreatConj} disabled={greatConj.busy}>{greatConj.busy ? "计算中…" : "精算 1600–2100"}</ShadcnButton>}
      >
        <div style={noteStyle}>木土合约 20 年一会、约 200 年轮转一象（大三合）；下方为历史会合参考纪年表，实时推算基于高精度星历。</div>
        {greatConj.err ? <div style={{ ...noteStyle, color: DANGER }}>{greatConj.err}</div> : null}
        {greatConj.data ? (
          <div style={rowStyle}>
            {`共 ${greatConj.data.length} 次（高精度星历推算）；首 ${yearLabel(greatConj.data[0].year)}，末 ${yearLabel(greatConj.data[greatConj.data.length - 1].year)}`}
          </div>
        ) : <Missing what="实时木土大合相（请点击「精算」推算）" />}
      </Block>

      <Block title="历史会合分期">
        <div style={noteStyle}>按元素分期并标变迁点（名义周期 ↔ 天文实测并列）：约 20 年君王兴替、约 240 年换元素、约 960 年走遍四元素回火。</div>
        <div style={rowStyle}>{`分期：${eras.segments.map(s => `${s.elementCn}象 ${yearLabel(s.from)}–${yearLabel(s.to)}`).join("；")}`}</div>
        <div style={rowStyle}>{`变迁点：${eras.marks.map(m => `${yearLabel(m.year)} ${m.elementCn}象(${m.kind})`).join("；") || "（区间内无变迁）"}`}</div>
        <div style={{ ...rowStyle, marginTop: 6 }}>三层周期</div>
        {layers.map(l => (
          <div key={l.key} style={{ ...rowStyle, borderTop: `1px solid ${BORDER}`, paddingTop: 3 }}>
            {`${l.cn} · 名义 ${l.nominalYears} 年 / 实 ${l.observedYears} · ${l.meaning}`}
          </div>
        ))}
        <div style={{ ...rowStyle, marginTop: 6 }}>平行三元</div>
        {triads.map(t => (
          <div key={t.key} style={rowStyle}>{`${t.cn} · ${glyphOf(t.p1)}×${glyphOf(t.p2)} · ${t.note}`}</div>
        ))}
        <div style={{ ...rowStyle, marginTop: 6 }}>参考纪年表（1603–2100 静态对照）</div>
        {table.map(row => (
          <div key={row.year} style={rowStyle}>{`${row.year} · ${row.deg}° ${signCnOf(row.sign || "")} · ${row.element} · ${row.note || ""}`}</div>
        ))}
      </Block>
    </>
  );
}
