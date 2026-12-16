import type { CSSProperties, ReactNode } from "react";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { Button as ShadcnButton } from "@/components/ui/button";
import {
  CHOROGRAPHY_DISCLAIMER,
  ELEMENT_CN,
  PATTERN_MUNDANE,
  PLANET_CN,
  SIGN_KEYS,
  buildMundaneStarPoints,
  describeChorography,
  describeIngressSkeleton,
  describeMundaneChart,
  describeMundaneSyzygy,
  describeMundaneVictor,
  describeMundaneWeather,
  describeSpecialAxes,
  mundaneConjunctionIndicator,
  mundaneDistribution,
  mundaneFixedStarHits,
  mundanePatternMeaning,
} from "../../platform/mundane/index";
import {
  glyphOf,
  pcn,
  signCnOf,
  type MundaneBackendTask,
  type MundaneChartResult,
  type MundaneFacts,
  type MundanePatternItem,
  type MundanePatternsResult,
  type MundaneRulesetConfig,
} from "./mundaneTypes";

export const GOLD = "var(--xy-gold)";
export const MUTED = "var(--xy-text-muted)";
export const BORDER = "var(--xy-border, rgba(120,120,120,0.28))";
export const DANGER = "var(--xy-danger)";

export const titleStyle: CSSProperties = { fontSize: 13, fontWeight: 700, marginBottom: 6 };
export const noteStyle: CSSProperties = { fontSize: 11.5, color: MUTED, lineHeight: 1.6 };
export const rowStyle: CSSProperties = { fontSize: 12.5, lineHeight: 1.75 };
export const juBlockStyle: CSSProperties = { ...rowStyle, borderTop: `1px solid ${BORDER}`, paddingTop: 3, marginTop: 3 };

const planetCnMap = PLANET_CN as Record<string, string | undefined>;
const elementCnMap = ELEMENT_CN as Record<string, string | undefined>;

export function Missing({ what }: { what: string }) {
  return <div className="mundane-missing" style={{ ...noteStyle, padding: "2px 0" }}>暂无数据：{what}</div>;
}

export function Block({ title, extra, children }: { title: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <SharedCard as="section" size="sm" className={`${INFO_CARD} mundane-block mb-2.5 gap-1.5`}>
      <SectionHeader title={title} action={extra} />
      {children}
    </SharedCard>
  );
}

interface SkeletonPlanetItem { cn: string; house?: number; malefic?: boolean; houseMeaning?: string }
interface WeatherFactorItem { key: string; cn: string; angular?: boolean; nearMoon?: boolean; weather: string; malefic?: boolean }
interface ChorographyAxisItem { axis: string; cn: string; sign: string; regions: { countries: string[]; cities: string[] } }
interface ChorographyQuadItem { key: string; cn: string; signs: string[]; rulers: { day: string; night: string }; region: string }
interface FixedStarHitItem { point: string; pointCn: string; star: string; starCn: string; royal?: string; nature: string; orb: number; meaning: string }
interface VictorScoreItem { planet: string; cn: string; score: number; accidentalItems?: Array<{ cn: string; v: number }> }
interface ChartHouseRow {
  planet: string;
  planetCn: string;
  house: number;
  houseMeaning: string;
  retro?: boolean;
  text: string;
  signTemper?: { modeElement: string; temper: string };
  houseFull?: { body: string; institution: string; affairs: string };
  planetMundane?: { powerRole: string; domains: string };
}

export function MundaneSkeletonBlock({ facts }: { facts: MundaneFacts }) {
  const sk = describeIngressSkeleton(facts);
  if (!sk) return <Block title="入境判读骨架"><Missing what="骨架（本盘数据不足）" /></Block>;
  const hL = (h: number | null | undefined, m?: string) => (h ? `第${h}宫${m ? ` · ${m}` : ""}` : "未定");
  const syz = describeMundaneSyzygy(facts);
  const tenthPlanets = sk.tenthPlanets as SkeletonPlanetItem[];
  const angular = sk.angular as SkeletonPlanetItem[];
  const outers = sk.outers as SkeletonPlanetItem[];
  return (
    <Block title="入境判读骨架">
      <div style={rowStyle}>{`上升 ${sk.ascSignCn}（${sk.ascTemper ? sk.ascTemper.temper : "暂无数据"}）`}</div>
      <div style={rowStyle}>{`年主星 ${sk.ascRulerCn} 落 ${hL(sk.ascRulerHouse)}${sk.ascRulerAngular ? " · 临轴" : ""}${sk.ascRulerRetro ? " · 逆" : ""}`}</div>
      <div style={rowStyle}>{`政权：10宫主 ${sk.tenthRulerCn} · 太阳 ${hL(sk.sun && sk.sun.house, sk.sun && sk.sun.houseMeaning)}${tenthPlanets.length ? `（10宫内：${tenthPlanets.map(x => x.cn).join("、")}）` : ""}`}</div>
      <div style={rowStyle}>{`民生：月亮 ${hL(sk.moon && sk.moon.house, sk.moon && sk.moon.houseMeaning)}`}</div>
      {syz ? (
        <div style={rowStyle}>{`产前朔望：${syz.signCn} ${syz.signlon != null ? `${Number(syz.signlon).toFixed(1)}°` : ""}${syz.kind ? `（${syz.kind}）` : ""}`}</div>
      ) : <Missing what="产前朔望（本盘未返回 Syzygy）" />}
      <div style={rowStyle}>{`临四轴：${angular.length ? angular.map(a => `${a.cn}(第${a.house}宫)${a.malefic ? "⚠" : ""}`).join("、") : "无"}`}</div>
      <div style={rowStyle}>{`外行星：${outers.length ? outers.map(o => `${o.cn} ${o.houseMeaning}`).join("；") : "—"}`}</div>
    </Block>
  );
}

export function MundaneWeatherBlock({ facts, type }: { facts: MundaneFacts; type: string }) {
  const w = describeMundaneWeather(facts);
  const scope = (type === "newmoon" || type === "fullmoon") ? "本旬" : "本季";
  const factors = (w && Array.isArray(w.factors) ? w.factors : []) as WeatherFactorItem[];
  return (
    <Block title="专门子流派 · 天气占星">
      {factors.length ? (
        <>
          <div style={noteStyle}>{`临角或合月行星定${scope}天气倾向（托勒密 astrometeorology）：`}</div>
          {factors.map(fa => (
            <div key={fa.key} style={rowStyle}>
              {`${fa.cn}${[fa.angular ? "临角" : "", fa.nearMoon ? "合月" : ""].filter(Boolean).length ? `（${[fa.angular ? "临角" : "", fa.nearMoon ? "合月" : ""].filter(Boolean).join("·")}）` : ""} → ${fa.weather}${fa.malefic ? "（凶星）" : ""}`}
            </div>
          ))}
        </>
      ) : <div style={rowStyle}>{`本盘无临角/合月行星主导，${scope}天气倾向不显著（合于时令）。`}</div>}
    </Block>
  );
}

export function MundaneSpecialAxesBlock({ facts }: { facts: MundaneFacts }) {
  const sp = describeSpecialAxes(facts);
  if (!sp) return <Block title="四轴特殊点"><Missing what="天顶黄经（本盘缺四轴）" /></Block>;
  const rows: Array<[string, number | null]> = [["赤道上升点", sp.eastPoint], ["天顶点 Vertex", sp.vertex], ["反天顶", sp.antivertex]];
  return (
    <Block title="四轴特殊点">
      {rows.map(([cn, v]) => (v == null ? null : (
        <div key={cn} style={rowStyle}>
          {`${cn}：${signCnOf(SIGN_KEYS[Math.floor((((v % 360) + 360) % 360) / 30)])} ${((((v % 360) + 360) % 360) % 30).toFixed(2)}°`}
        </div>
      )))}
      <div style={noteStyle}>{sp.note}</div>
    </Block>
  );
}

export function MundaneChorographyBlock({ facts, cfg }: { facts: MundaneFacts | null; cfg: MundaneRulesetConfig }) {
  const r = describeChorography(facts, cfg.chorographyDataset);
  if (!r) return <Block title="地理分野"><Missing what="四轴落座（本盘缺四轴数据）" /></Block>;
  const axes = r.axes as ChorographyAxisItem[];
  const quadrants = r.quadrants as ChorographyQuadItem[];
  return (
    <Block title={`地理分野 Chorography（${r.datasetMeta.label}）`}>
      <div style={noteStyle}>{r.datasetMeta.note}</div>
      {axes.map(a => (
        <div key={a.axis} style={{ ...juBlockStyle }}>
          <div>{`${a.cn} ${signCnOf(a.sign)}`}</div>
          <div style={noteStyle}>{`地域：${a.regions.countries.join("、")}`}</div>
          {a.regions.cities.length ? <div style={noteStyle}>{`城市：${a.regions.cities.join("、")}`}</div> : null}
        </div>
      ))}
      {r.citiesOmitted ? <div style={noteStyle}>古典/中世纪档不列城市与现代国家条目（系后世增补，切「现代综合」查看）。</div> : null}
      <div style={{ ...rowStyle, marginTop: 6 }}>托勒密四象限 · 三方主管</div>
      {quadrants.map(q => (
        <div key={q.key} style={rowStyle}>
          {`${q.cn}（${q.signs.map(s => signCnOf(s)).join("/")}）主星 ${planetCnMap[q.rulers.day]}/${planetCnMap[q.rulers.night]} · ${q.region}`}
        </div>
      ))}
      <div style={{ ...noteStyle, marginTop: 6 }}>{CHOROGRAPHY_DISCLAIMER}</div>
    </Block>
  );
}

export function MundaneStarsBlock({
  facts,
  value,
  yearNow,
}: {
  facts: MundaneFacts | null;
  value: MundaneChartResult | null;
  yearNow: number;
}) {
  if (!facts) return <Block title="恒星"><Missing what="请先起盘" /></Block>;
  const hits = mundaneFixedStarHits(buildMundaneStarPoints(facts), yearNow, 1.5) as FixedStarHitItem[];
  const dp = value && value.declParallel;
  const groups = dp && Array.isArray(dp.parallel) ? dp.parallel : [];
  const contra = dp && dp.contraParallel && typeof dp.contraParallel === "object" ? dp.contraParallel : {};
  const contraKeys = Object.keys(contra).filter(k => Array.isArray(contra[k]) && contra[k].length);
  return (
    <>
      <Block title={`世运恒星命中（${yearNow} 年岁差校正 · orb 1.5°）`}>
        {hits.length ? hits.map((h, i) => (
          <div key={`${h.point}-${h.star}-${i}`} style={{ ...rowStyle, borderTop: i ? `1px solid ${BORDER}` : "none", paddingTop: i ? 3 : 0, marginTop: i ? 3 : 0 }}>
            <div>{`${h.pointCn} 合 ${h.starCn}${h.royal ? `（王星·${h.royal}）` : ""} ${h.nature} · ${h.orb}°`}</div>
            <div style={noteStyle}>{h.meaning}</div>
          </div>
        )) : <div style={rowStyle}>本盘无 1.5° 内恒星命中。</div>}
        <div style={noteStyle}>恒星合四轴或日月时极具分量；王星（东毕宿五/北轩辕十四/西心宿二/南北落师门）尤重。</div>
      </Block>
      <Block title="赤纬平行 / 反平行">
        {!dp ? <Missing what="declParallel（本盘未返回该字段）" /> : (groups.length || contraKeys.length ? (
          <>
            <div style={noteStyle}>同赤纬（≤1°）成平行=如合相之力；异号反平行=如对冲。</div>
            {groups.map((g, i) => <div key={i} style={rowStyle}>{`平行：${(Array.isArray(g) ? g : []).map(item => pcn(String(item))).join(" × ")}`}</div>)}
            {contraKeys.map(k => <div key={k} style={rowStyle}>{`反平行：${pcn(k)} ↔ ${contra[k].map(item => pcn(String(item))).join("、")}`}</div>)}
          </>
        ) : <div style={rowStyle}>本盘无赤纬平行/反平行组。</div>)}
      </Block>
    </>
  );
}

export function MundaneJudgeBlocks({
  facts,
  value,
  rulesetKey,
  cfg,
  referenceLayout,
  patterns,
  visiblePatterns,
  canRunPatterns,
  onRunPatterns,
}: {
  facts: MundaneFacts | null;
  value: MundaneChartResult | null;
  rulesetKey: string;
  cfg: MundaneRulesetConfig;
  referenceLayout: boolean;
  patterns: MundaneBackendTask<MundanePatternsResult>;
  visiblePatterns: MundanePatternsResult | null;
  canRunPatterns: boolean;
  onRunPatterns: () => void;
}) {
  return (
    <>
      {facts ? (() => {
        const ind = mundaneConjunctionIndicator(facts);
        return ind ? (
          <Block title="会合指示星">
            <div style={rowStyle}>{`木土会合于 ${ind.signCn}（${elementCnMap[ind.element] || ind.element} · 角距 ${ind.sep}°）`}</div>
            <div style={rowStyle}>{`指示星 ${ind.strongerCn}（${ind.tone}）`}</div>
            <div style={noteStyle}>{ind.toneText}</div>
            <div style={noteStyle}>{`气候 / 领域：${ind.climate}`}</div>
          </Block>
        ) : null;
      })() : null}

      <Block title="定局 · 年主/盘主">
        {!facts ? <Missing what="请先起盘" /> : (() => {
          const v = describeMundaneVictor(facts, rulesetKey);
          if (!v) return <Missing what="定局（本盘数据不足）" />;
          const scores = v.scores as VictorScoreItem[];
          return (
            <>
              <div style={{ ...rowStyle, fontWeight: 700 }}>{`${glyphOf(v.victor)} ${v.victorCn} · 年主星`}</div>
              <div style={noteStyle}>{v.victorMundane ? v.victorMundane.powerRole : ""}</div>
              <div style={noteStyle}>{`累分 ${v.maxScore}；取点：${v.points.join(" / ")}（各 5 重尊贵 + 宫位 + 偶然状态增减）`}</div>
              {scores.filter(x => x.score > 0).map(x => (
                <div key={x.planet} style={rowStyle}>
                  {`${glyphOf(x.planet)} ${x.cn}：${x.score}${x.accidentalItems && x.accidentalItems.length ? `（${x.accidentalItems.map(it => `${it.cn} ${it.v > 0 ? `+${it.v}` : it.v}`).join("，")}）` : ""}`}
                </div>
              ))}
            </>
          );
        })()}
      </Block>

      <Block title="盘型 · 格局">
        {!facts ? <Missing what="请先起盘" /> : (() => {
          const dist = mundaneDistribution(facts, cfg.showOuterPlanets);
          if (!dist) return <Missing what="分布型（本盘不足 3 体）" />;
          return (
            <>
              {dist.jonesInfo ? <div style={rowStyle}>{`分布型 ${dist.jonesInfo.cn}`}</div> : <Missing what="Jones 分布型" />}
              <div style={noteStyle}>{dist.jonesInfo ? dist.jonesInfo.text : ""}</div>
              <div style={rowStyle}>{`元素偏盛 ${dist.domElementCn}（火${dist.elements.fire}·土${dist.elements.earth}·风${dist.elements.air}·水${dist.elements.water}）`}</div>
              <div style={rowStyle}>{`模式偏盛 ${dist.domModeCn}（基本${dist.modes.cardinal}·固定${dist.modes.fixed}·变动${dist.modes.mutable}）`}</div>
              {dist.hemispheres ? <div style={rowStyle}>{`半球 上${dist.hemispheres.above}/下${dist.hemispheres.below} · 东${dist.hemispheres.east}/西${dist.hemispheres.west}`}</div> : null}
              <div style={noteStyle}>{`分布基准：${dist.count} 体（${dist.classical ? "七曜·古典/中世纪规则集" : "含 ♅♆♇·现代/Barbault 规则集"}）`}</div>
            </>
          );
        })()}
        <div style={{ ...rowStyle, marginTop: 6, display: "flex", alignItems: "center", gap: 8 }}>
          <span>相位格局</span>
          {referenceLayout && <ShadcnButton variant="outline" size="compact" type="button" disabled={patterns.busy || !canRunPatterns} onClick={onRunPatterns}>{patterns.busy ? "计算中…" : "查格局"}</ShadcnButton>}
        </div>
        {(() => {
          if (!facts || !value) return <Missing what="请先起盘" />;
          if (!visiblePatterns) {
            return (
              <>
                {referenceLayout ? (
                  patterns.err ? <div role="alert" style={{ ...noteStyle, color: DANGER }}>格局计算失败</div>
                    : <div style={noteStyle}>点「查格局」检测 大三角/大十字/T三角/Yod/风筝/星群 等。</div>
                ) : patterns.err ? <div role="alert" style={{ ...noteStyle, color: DANGER }}>格局计算失败</div>
                  : patterns.busy ? <div style={noteStyle}>检测中…</div> : null}
              </>
            );
          }
          const OUTER = ["uranus", "neptune", "pluto"];
          const all: MundanePatternItem[] = Array.isArray(visiblePatterns.patterns) ? visiblePatterns.patterns : [];
          const shown = cfg.showOuterPlanets
            ? all
            : all.filter(p => !(p.points || []).some(id => OUTER.indexOf(String(id).toLowerCase()) >= 0));
          if (!shown.length) return <div style={rowStyle}>本盘无显著相位格局。</div>;
          return shown.map((p, i) => {
            const m = mundanePatternMeaning(p.type);
            if (!m) return null;
            return (
              <div key={`${p.type}-${i}`} style={{ ...rowStyle, borderTop: i ? `1px solid ${BORDER}` : "none", paddingTop: i ? 3 : 0 }}>
                <div>{`${m.cn}${p.apex ? `（顶点 ${pcn(p.apex)}）` : ""}${p.sign ? `（${signCnOf(String(p.sign).toLowerCase())}）` : ""}`}</div>
                <div style={noteStyle}>{m.text}</div>
              </div>
            );
          });
        })()}
        {!referenceLayout && <details style={{ marginTop: 4 }}>
          <summary style={{ ...noteStyle, cursor: "pointer" }}>相位格局名录</summary>
          {Object.keys(PATTERN_MUNDANE).map(k => {
            const m = mundanePatternMeaning(k);
            return m ? <div key={k} style={noteStyle}>{`· ${m.cn}：${m.text}`}</div> : null;
          })}
        </details>}
      </Block>

      <Block title="行星落世俗宫">
        {!facts ? <Missing what="请先起盘" /> : (() => {
          const rows = describeMundaneChart(facts) as ChartHouseRow[];
          if (!rows.length) return <Missing what="落宫判词（本盘无落宫行星）" />;
          return rows.map(r => (
            <div key={r.planet} style={juBlockStyle}>
              <div>{`${referenceLayout ? `${glyphOf(r.planet)} ` : ""}${r.planetCn} 第${r.house}宫 · ${r.houseMeaning}${referenceLayout && r.retro ? " · 逆" : ""}`}</div>
              <div style={noteStyle}>{r.text}</div>
              {r.signTemper ? <div style={noteStyle}>{`座气质 · ${r.signTemper.modeElement}：${r.signTemper.temper}`}</div> : null}
              {!referenceLayout && <div style={noteStyle}>{`宫义（三栏）：${r.houseFull ? `${r.houseFull.body} / ${r.houseFull.institution} / ${r.houseFull.affairs}` : "暂无数据"}`}</div>}
              {!referenceLayout && <div style={noteStyle}>{`十曜世运义：${r.planetMundane ? `${r.planetMundane.powerRole} · ${r.planetMundane.domains}` : "暂无数据"}`}</div>}
            </div>
          ));
        })()}
      </Block>
    </>
  );
}
