import { ZodiacGlyph } from "../astro/ZodiacGlyph";
import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEffect, useMemo, useRef, useState } from "react";
import { DeckTabBar } from "../deck/DeckTabBar";
import * as Gods from "../../platform/zeri/egyptianGods.js";
import { astroSymbol } from "../astroClassical/AstroExtraCommon";
import nativeRequest, { chartParamsForAnalysis, ServerRoot } from "../../platform/mundane/nativeRequest";
import {
  DECAN_IMAGE_NOTE, EGYPT_CALENDAR_ANCHORS, EGYPT_EPAGOMENAL,
  EGYPT_PLANET_NAMES, EGYPT_SCHOOL_AXES, EGYPT_STAR_CLOCKS, EGYPT_STAR_NAMES, EXTRA_ZODIAC_FIGURES,
  EXTRA_ZODIAC_NOTE, GREEK_ISOPSEPHY, HEMEROLOGY_MARKS, HEMEROLOGY_NOTE, HEMEROLOGY_PARTS, PARAN_KINDS,
  PARAN_NOTE, PARAN_ORB_DEFAULT, SOTHIC_CYCLE_YEARS, TAROT_SUIT_CN, TAROT_SUIT_ELEMENT,
  currentEgyptSchool, decanBodyPart, decanImageAt, egyptChorographyRows, egyptCivilMonths, egyptDegreeAny,
  egyptDegreeRows, egyptParanRows, egyptViewOf, isopsephy, normalizeEgyptSchool, persistEgyptSchool,
  petosirisRemainder, petosirisVerdict, pythmen, starClockStar, talismanByDecan,
} from "./EgyptViewSource";

/** Original Egyptian decans, civil calendar, ideal star clock, Greek name-number
 * calculation, historical talismans and 36 decan imagery — presenting the same
 * sub-tabs, labels and order as the original `components/astro/AstroEgypt.js`
 * (当前上升旬 card + 三十六旬环 + 13 TabPanes):
 *   旬名录 / 旬塔罗 / 护符 / 度数细分 / 星钟 / 共升星 / 数字占 / 吉凶日 / 星名 / 民用历 / 众神 / 占星地理 / 设置.
 * Manuscript-uncertain details remain explicitly uncertain; never filled by invention.
 */
const POINT_CN: Record<string, string> = {
  Asc: "上升", Sun: "太阳", Moon: "月亮", Mercury: "水星", Venus: "金星",
  Mars: "火星", Jupiter: "木星", Saturn: "土星", MC: "中天",
};
const POINT_SHORT: Record<string, string> = {
  Asc: "上升", Sun: "日", Moon: "月", Mercury: "水", Venus: "金",
  Mars: "火", Jupiter: "木", Saturn: "土", MC: "中天",
};
/** 行星 glyph（原版走 ywastro 字体 astroSymbol；此处用等价 Unicode，覆盖全部旬主可能）。 */
const PLANET_GLYPH: Record<string, string> = {
  Sun: "☉", Moon: "☽", Mercury: "☿", Venus: "♀", Mars: "♂", Jupiter: "♃", Saturn: "♄",
};
/** 原版 AstroEgypt.js:43 度质代码 → 名（后端 classical_tables.degree_quality 产出 B/D/E/S）。 */
const DEGREE_QUALITY_CN: Record<string, string> = { B: "明度", D: "暗度", E: "空度", S: "烟度" };
const SIGN_CN: Record<string, string> = {
  aries: "白羊", taurus: "金牛", gemini: "双子", cancer: "巨蟹", leo: "狮子", virgo: "处女",
  libra: "天秤", scorpio: "天蝎", sagittarius: "人马", capricorn: "摩羯", aquarius: "宝瓶", pisces: "双鱼",
};
const PARAN_KIND_CN: Record<string, string> = PARAN_KINDS.reduce(
  (acc: Record<string, string>, k: any) => { acc[k.key] = k.label; return acc; }, {},
);

/** 与原版 `AstroEgypt.js` render() 内 13 个 TabPane 的 tab 文案与顺序逐条一致。 */
const EGYPT_TABS = [
  { key: "roster", label: "旬名录" },
  { key: "tarot", label: "旬塔罗" },
  { key: "talisman", label: "护符" },
  { key: "degree", label: "度数细分" },
  { key: "starclock", label: "星钟" },
  { key: "parans", label: "共升星" },
  { key: "numerology", label: "数字占" },
  { key: "hemerology", label: "吉凶日" },
  { key: "starnames", label: "星名" },
  { key: "calendar", label: "民用历" },
  { key: "gods", label: "众神" },
  { key: "chorography", label: "占星地理" },
  { key: "settings", label: "设置" },
] as const;
type EgyptTabKey = (typeof EGYPT_TABS)[number]["key"];
export type EgyptPanelState = {
  tab: EgyptTabKey;
  school: Record<string, unknown>;
  selectedGreek: number | null;
  greekName: string;
  lunarDay: number | string;
  paranOrb: number;
  extraState: { key: string; data: any } | null;
};

export function AstroEgyptDecanPanel({ chartData, referenceLayout = false, active = true, initialState, onStateChange }: {
  chartData: any;
  referenceLayout?: boolean;
  active?: boolean;
  initialState?: EgyptPanelState;
  onStateChange?: (state: EgyptPanelState) => void;
}) {
  const [tab, setTab] = useState<EgyptTabKey>(initialState?.tab ?? "roster");
  const [school, setSchool] = useState<any>(() => normalizeEgyptSchool(initialState?.school ?? currentEgyptSchool()));
  const [selectedGreek, setSelectedGreek] = useState<number | null>(initialState?.selectedGreek ?? null);
  const [greekName, setGreekName] = useState(initialState?.greekName ?? "");
  const [lunarDay, setLunarDay] = useState(String(initialState?.lunarDay ?? "1"));
  const [paranOrb, setParanOrb] = useState<number>(initialState?.paranOrb ?? PARAN_ORB_DEFAULT);

  const setAxis = (key: string, value: unknown) => {
    setSchool((prev: any) => {
      const next = normalizeEgyptSchool({ ...prev, [key]: value });
      persistEgyptSchool(next);
      return next;
    });
  };

  // —— 天狼偕日升（/astroextra/analysis 的 egyptianCalendar）：原版 AstroEgypt.js:129-160 同款
  // 惰性取一次——只在民用历页展开时触发；失败/非原生静默降级为「未取数」，绝不用前端近似替代。
  const analysisResult = useMemo(
    () => (chartData && chartData.result && chartData.result.chart ? chartData.result : chartData),
    [chartData],
  );
  const analysisParams = useMemo(() => {
    if (!analysisResult?.chart) return null;
    // 有些盘把参数留在外层；内层结果的参数优先，不能丢失外层的时间与地点。
    const params = { ...(chartData?.params || {}), ...(analysisResult.params || {}) };
    return chartParamsForAnalysis({ ...analysisResult, params }, {
      zone: params.zone, lat: params.lat ?? params.latitude, lon: params.lon ?? params.longitude,
    });
  }, [analysisResult, chartData]);
  const analysisKey = analysisParams ? JSON.stringify(analysisParams) : "";
  const [extraState, setExtraState] = useState<{ key: string; data: any } | null>(initialState?.extraState ?? null);
  const completedKeyRef = useRef<string>(initialState?.extraState?.key ?? "");
  useEffect(() => {
    onStateChange?.({ tab, school, selectedGreek, greekName, lunarDay, paranOrb, extraState });
  }, [tab, school, selectedGreek, greekName, lunarDay, paranOrb, extraState, onStateChange]);
  useEffect(() => {
    if (!active || tab !== "calendar" || !analysisKey || completedKeyRef.current === analysisKey) return;
    let current = true;
    (async () => {
      try {
        const res = await nativeRequest(`${ServerRoot}/astroextra/analysis`, { body: analysisKey });
        const data = (res as any)?.Result ?? res;
        if (current) {
          completedKeyRef.current = analysisKey;
          setExtraState({ key: analysisKey, data: data && typeof data === "object" ? data : null });
        }
      } catch {
        if (current) {
          completedKeyRef.current = analysisKey;
          setExtraState({ key: analysisKey, data: null });
        }
      }
    })();
    // 离开页签或换盘后，旧响应不得改变当前盘；未完成请求可在返回时重新发起。
    return () => { current = false; };
  }, [active, tab, analysisKey]);

  // 回包只与请求所属命盘合并，换盘时立即丢弃旧盘的天狼偕日升。
  const egyptExtra = extraState?.key === analysisKey ? extraState.data : null;
  const view = useMemo(
    () => egyptViewOf(
      egyptExtra && egyptExtra.egyptianCalendar && analysisResult
        ? { ...analysisResult, egyptianCalendar: egyptExtra.egyptianCalendar }
        : analysisResult,
      school,
    ),
    [analysisResult, school, egyptExtra],
  );
  const decans: any[] = view.decans || [];
  const points: any[] = view.points || [];
  const ascDecan = view.ascDecan;
  const school0 = view.school;
  const hasChart = !!(chartData && (chartData.result?.chart || chartData.chart));

  // 各点落旬映射 {greek: [pointId...]}
  const pointDecans = useMemo(() => {
    const map: Record<number, string[]> = {};
    points.forEach((p) => {
      if (!p.decan) return;
      (map[p.decan.greek] = map[p.decan.greek] || []).push(p.id);
    });
    return map;
  }, [points]);

  const modulo = Number(school0.petosirisMod) === 30 ? 30 : 29;
  const nameValue = isopsephy(greekName);
  const dayNumber = Number(lunarDay) || 0;
  const remainder = petosirisRemainder(nameValue, dayNumber, modulo);
  const verdict = petosirisVerdict(remainder, modulo);
  const root = pythmen(nameValue + dayNumber);

  const clock = EGYPT_STAR_CLOCKS[school0.starClock] || EGYPT_STAR_CLOCKS.diagonal;
  const civil = view.civil;
  const sothic = view.sothic;

  /* ---------- 页首：当前上升旬（原版 render() 首卡，逐字段同源） ---------- */
  const signName = (id: string) => referenceLayout
    ? ({ sagittarius: "射手", aquarius: "水瓶" } as Record<string, string>)[id] || SIGN_CN[id] || id
    : SIGN_CN[id] || id;

  const renderAscCard = () => (
    <section aria-label="当前上升旬" className="astro-egypt-asc-card">
      <h4 style={{ margin: "0 0 4px" }}>当前上升旬</h4>
      {ascDecan ? (
        <div style={{ fontSize: 13, lineHeight: 1.9 }}>
          第 <b>{ascDecan.number}</b> 旬 · {signName(ascDecan.signId)}{ascDecan.decanInSign}({ascDecan.range})
          · 旬主 {referenceLayout ? astroSymbol(ascDecan.ruler) : <>{PLANET_GLYPH[ascDecan.ruler] || ""}{ascDecan.ruler}</>}
          · 旬名 <b>{ascDecan.primaryName}</b>
          · 塔罗 {TAROT_SUIT_CN[ascDecan.tarotSuit]}{ascDecan.tarotPip}「{ascDecan.tarotTitle}」
          · 身体部位 {decanBodyPart(ascDecan.signId, ascDecan.decanInSign)}
        </div>
      ) : <div style={{ fontSize: 12, opacity: 0.6 }}>无上升数据。</div>}
    </section>
  );

  /* ---------- 三十六旬环（原版 renderDecanRing，HTML/CSS 网格，不动 SVG） ---------- */
  const renderDecanRing = () => {
    const ascIdx = ascDecan ? ascDecan.greek : null;
    return (
      <section aria-label="三十六旬环" className={referenceLayout ? "egypt-reference-card" : undefined}>
        <h4>三十六旬环</h4>
        <div className="astro-egypt-decan-grid">
          {decans.map((d) => {
            const isAsc = d.greek === ascIdx;
            const has = pointDecans[d.greek];
            return (
              <div key={d.greek} className="astro-egypt-decan-cell" data-asc={isAsc || undefined}
                title={`${signName(d.signId)}${d.decanInSign} ${d.range} · ${d.primaryName} · 主星${referenceLayout ? (POINT_SHORT[d.ruler] || d.ruler) : d.ruler}`}
                >
                <div style={{ opacity: 0.6, lineHeight: 1.3 }}>{d.number}</div>
                <div style={{ fontSize: 13, lineHeight: 1.2, overflow: "hidden" }}><ZodiacGlyph sign={d.signId} /></div>
                <div style={{ lineHeight: 1.2, overflow: "hidden" }}>{referenceLayout ? astroSymbol(d.ruler) : PLANET_GLYPH[d.ruler] || d.ruler}</div>
                <div className="astro-egypt-decan-points">
                  {has ? has.map((id) => (referenceLayout ? POINT_SHORT[id] : POINT_CN[id]) || id).join("") : ""}
                </div>
              </div>
            );
          })}
        </div>
        <p style={{ fontSize: 11, opacity: 0.6, marginTop: 6 }}>
          每格=一旬(10°):上=旬序、座 glyph、旬主(按设置页「旬主星制」所选派法)、本盘落此旬之点。高亮=当前上升所在旬。
        </p>
      </section>
    );
  };

  /* ---------- E1 旬名录表（当前上升旬高亮）+ 全名录 ---------- */
  const renderRoster = () => referenceLayout ? (
    <section className="egypt-reference-card">
      <h4>旬名录</h4>
      
        <SharedTable density="compact" containerProps={{"style":{ overflowX: "auto" }}} aria-label="埃及36旬全名录">
          <thead><tr><th>#</th><th>旬位</th><th>原位</th><th>埃及名</th><th>科普特-希腊名</th><th>赫尔墨斯名</th><th>旬主</th></tr></thead>
          <tbody>{decans.map((d) => (
            <tr key={d.greek} style={ascDecan && ascDecan.greek === d.greek ? { background: "var(--xy-accent-soft)" } : undefined}>
              <td>{d.number}</td><td>{signName(d.signId)}{d.decanInSign} {d.range}</td><td>{d.ancient}</td>
              <td>{school0.decanNaming === "egypt" ? <b>{d.egyptName}</b> : d.egyptName}</td>
              <td>{school0.decanNaming === "coptic" ? <b>{d.copticGreek}</b> : d.copticGreek}</td>
              <td>{school0.decanNaming === "hermes" ? <b>{d.hermesName}</b> : d.hermesName}</td>
              <td>{astroSymbol(d.ruler)}</td>
            </tr>
          ))}</tbody>
        </SharedTable>
      
      <p style={{ fontSize: 11, opacity: 0.62 }}>「#」按当前旬序锚定编号(黄道序自白羊起 / 恒星序自天狼所主之旬起);「原位」恒为古代恒星旬序(天狼 Sothis=1,对齐 0°巨蟹)。加粗列=当前名录传统的主显名。高亮=当前上升旬。</p>
    </section>
  ) : (
    <>
      <h4>旬名录</h4>
      
        <SharedTable density="compact" containerProps={{"style":{ maxHeight: 350, overflowY: "auto", overflowX: "auto" }}} aria-label="埃及36旬全名录">
          <thead><tr>
            <th>第几旬</th><th>原位</th><th>黄道范围</th><th>主显名</th><th>另两种名录</th>
            <th>旬主星</th><th>塔罗牌</th><th>旬像／护符</th>
          </tr></thead>
          <tbody>{decans.map((d) => (
            <tr key={d.greek} style={ascDecan && ascDecan.greek === d.greek ? { background: "var(--xy-accent-soft)" } : undefined}>
              <td>{d.number}</td>
              <td>{d.ancient}</td>
              <td>{d.range}</td>
              <td>{d.primaryName}</td>
              <td>{d.altNames.join(" · ")}</td>
              <td>{d.ruler}</td>
              <td>{d.tarotTitle}</td>
              <td><ShadcnButton unstyled type="button" aria-label={`查看第${d.greek}旬古籍旬像`} onClick={() => setSelectedGreek(d.greek)}>查看</ShadcnButton></td>
            </tr>
          ))}</tbody>
        </SharedTable>
      
      <p style={{ fontSize: 11, opacity: 0.62 }}>
        「第几旬」按当前旬序锚定编号（希腊化回归自白羊起 / 古代恒星自天狼所主之旬起）；「原位」恒为古代恒星旬序。
        高亮=当前上升所在旬。
      </p>
    </>
  );

  const renderDecanDetail = () => {
    if (selectedGreek === null) return null;
    const d = decans.find((x: any) => x.greek === selectedGreek);
    const image = decanImageAt(selectedGreek);
    const talisman = d ? talismanByDecan(d.greek) : null;
    if (!d || !talisman) return null;
    return (
      <section aria-label="埃及古籍旬像详情">
        <h5>第 {d.number} 旬 · {d.primaryName}</h5>
        <p>所升之象：{image?.image || "古籍未给出"}</p>
        <p>所主之事：{image?.effect || "原籍未给出所主，不自行补写"}</p>
        <p>护符秘名：{talisman.secretName}；身体部位：{talisman.bodyPart}</p>
        <p>宝石：{talisman.stone}；草木：{talisman.plant}；疾病：{talisman.disease}</p>
        {!talisman.confirmed && <small>逐旬宝石和草木有抄本争议，未核者同样留空待核。</small>}
      </section>
    );
  };

  /* ---------- E1 本命星体落旬 ---------- */
  const renderNatalDecans = () => (
    <>
      <h4>本命星体落旬</h4>
      {points.length ? (
        
          <SharedTable density="compact" containerProps={{"style":{ overflowX: "auto" }}} aria-label="埃及本命星体落旬表">
            <thead><tr><th>星体</th><th>黄经</th><th>旬序</th><th>原位</th><th>旬名</th><th>旬主星</th></tr></thead>
            <tbody>{points.map((p) => (
              <tr key={p.id}>
                <td>{POINT_CN[p.id] || p.id}</td>
                <td>{p.lon.toFixed(2)}°</td>
                <td>{p.decan?.number}</td>
                <td>{p.decan?.ancient}</td>
                <td>{p.decan?.primaryName}</td>
                <td>{p.decan?.ruler}</td>
              </tr>
            ))}</tbody>
          </SharedTable>
        
      ) : <p role="status">当前本命盘缺少行星黄经，不能计算本命落旬。请先排出真实占星本命盘。</p>}
    </>
  );

  /* ---------- 旬名录页签（三十六旬环 + 旬名录 + 本命落旬） ---------- */
  const renderRosterTab = () => (
    <>
      {renderDecanRing()}
      {renderRoster()}
      {!referenceLayout && renderNatalDecans()}
      {!referenceLayout && renderDecanDetail()}
    </>
  );

  /* ---------- E10 度数细分（只读回显） ---------- */
  const renderDegreeDetail = () => {
    const rows = egyptDegreeRows(chartData, view);
    return (
      <section className={referenceLayout ? "egypt-reference-card" : undefined}>
        <h4>{referenceLayout ? "度数细分(E10)" : "E10 · 度数细分"}</h4>
        {rows.length && egyptDegreeAny(rows) ? (
          
            <SharedTable density="compact" containerProps={{"style":{ overflowX: "auto" }}} aria-label="埃及度数细分表">
              <thead><tr>
                <th>点</th><th>所落旬</th><th>旬主</th><th>十度分(Darijan)</th>
                <th>单度主星</th><th>度质</th><th>特殊度</th>
              </tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.id}>
                  <td>{referenceLayout ? <>{astroSymbol(r.id)} {POINT_SHORT[r.id] || r.id}</> : POINT_CN[r.id] || r.id}</td>
                  <td>{r.decanNumber === null ? "—" : `第${r.decanNumber}旬 ${signName(r.signId)}${r.decanInSign}`}</td>
                  <td>{referenceLayout && r.decanNumber !== null ? astroSymbol(r.decanRuler) : r.decanRuler}</td>
                  <td>{r.darijan ? referenceLayout ? <>{astroSymbol(r.darijan)} {POINT_SHORT[r.darijan] || r.darijan}</> : `${PLANET_GLYPH[r.darijan] || ""}${POINT_CN[r.darijan] || r.darijan}` : "—"}</td>
                  <td>{r.monomoiria ? referenceLayout ? <>{astroSymbol(r.monomoiria)} {POINT_SHORT[r.monomoiria] || r.monomoiria}</> : `${PLANET_GLYPH[r.monomoiria] || ""}${POINT_CN[r.monomoiria] || r.monomoiria}` : "—"}</td>
                  <td>{DEGREE_QUALITY_CN[r.degreeQuality] || (r.degreeQuality ? `${r.degreeQuality}度` : "—")}</td>
                  <td>{r.special || "—"}</td>
                </tr>
              ))}</tbody>
            </SharedTable>
          
        ) : (
          <p role="status">本盘无度级细分数据（需已起本命盘且后端返回古典字段）。</p>
        )}
        <p style={{ fontSize: 11, opacity: 0.62 }}>
          本页为只读回显：各量均由排盘时一并算出（度质表、单度主星表、十度分表皆源出埃及度级传统），此处不另设控件、不重复计算。
          <br />「所落旬 / 旬主」随「设置」页签的流派口径变动；其余各列由排盘参数决定，与埃及流派轴无关。
        </p>
      </section>
    );
  };

  /* ---------- E4 对角星钟 ---------- */
  const renderStarClock = () => {
    const ascAncient = ascDecan ? ascDecan.ancient : null;
    if (referenceLayout) {
      const hereCol = civil?.decade != null ? civil.decade + 1 : null;
      const columns = Array.from({ length: 36 }, (_, i) => i + 1);
      const hours = Array.from({ length: 12 }, (_, i) => i + 1);
      return (
        <section className="egypt-reference-card">
          <h4>星钟(E4)·{clock.label}</h4>
          <div style={{ overflowX: "auto" }}>
            <table aria-label="36旬夜12时星钟表" className="egypt-star-clock">
              <thead><tr>
                <th className="clock-sticky" scope="col">夜时\旬列</th>
                {columns.map((col) => <th key={col} scope="col" className={col === hereCol ? "is-birth-decade" : undefined}
                  title={col === hereCol ? "本盘生日所在旬列" : undefined}>{col}</th>)}
              </tr></thead>
              <tbody>{hours.map((hour) => (
                <tr key={hour}>
                  <th className="clock-sticky" scope="row">{hour} 时</th>
                  {columns.map((col) => {
                    const star = starClockStar(school0.starClock, col, hour);
                    const isAsc = star === ascAncient;
                    const isBirth = col === hereCol;
                    return <td key={col} className={[isBirth && "is-birth-decade", isAsc && "is-asc-star"].filter(Boolean).join(" ")}
                      title={[isBirth && "本盘生日所在旬列", isAsc && "本盘上升旬"].filter(Boolean).join(" · ") || undefined}>{star}</td>;
                  })}
                </tr>
              ))}</tbody>
            </table>
          </div>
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
        <h4>星钟(E4)·{clock.label}</h4>
        <p>依 ideal diagonal 算法展示对角升起与上中天两套理想化授时格局；具体墓本逐星表仍待核，不作实测天象。</p>
        <label>星钟法 <ShadcnNativeSelect unstyled aria-label="埃及星钟法" value={school0.starClock}
          onChange={(e) => setAxis("starClock", e.target.value)}>
          {Object.entries(EGYPT_STAR_CLOCKS).map(([key, c]: [string, any]) => <option key={key} value={key}>{c.label}</option>)}
        </ShadcnNativeSelect></label>
        <div style={{ overflowX: "auto", maxHeight: 320 }}>
          <table aria-label="36旬夜12时星钟表">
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
          </table>
        </div>
        <p style={{ fontSize: 11, opacity: 0.62 }}>
          格内数=该旬列该夜时「{clock.column}」的旬星古代恒星序号。蓝格=本盘上升旬（古代序第 {ascAncient ?? "—"}）出现之处。
          <br />{clock.note}
        </p>
      </>
    );
  };

  /* ---------- E7 数字占 ---------- */
  const renderNumerology = () => referenceLayout ? (
    <section className="egypt-reference-card">
      <h4>数字占(E7)</h4>
      <div className="egypt-numerology-inputs" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
        <span>希腊字母名：</span>
        <ShadcnInput unstyled aria-label="希腊名字" value={greekName} onChange={(e) => setGreekName(e.target.value)}
          placeholder="输入希腊字母(如 αλεξανδρος)" style={{ width: 180 }} />
        <span>太阴月日：</span>
        <ShadcnInput unstyled aria-label="Petosiris月日" type="number" value={lunarDay}
          onChange={(e) => setLunarDay(e.target.value)} style={{ width: 70 }} />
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
          {GREEK_ISOPSEPHY.map((g: any) => <div key={g.letter} title={g.name}
            style={{ border: "1px solid var(--xy-border)", borderRadius: 4, padding: "2px 4px", textAlign: "center", fontSize: 11 }}>
            <span style={{ fontSize: 14 }}>{g.letter}</span> {g.value}
          </div>)}
        </div>
      </div>
    </section>
  ) : (
    <>
      <h4>数字占(E7)</h4>
      <p>仅依已收录的希腊字母求和；Petosiris 的抄本分区边界存争议，以下判读只展示标明的理念分档。</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <label>希腊名 <ShadcnInput unstyled aria-label="希腊名字" value={greekName} onChange={(e) => setGreekName(e.target.value)} placeholder="如 ΑΛΕΞΑΝΔΡΟΣ" /></label>
        <label>月日 <ShadcnInput unstyled aria-label="Petosiris月日" type="number" min={1} max={30} value={lunarDay}
          onChange={(e) => setLunarDay(String(Math.max(1, Math.min(30, Number(e.target.value) || 1))))} /></label>
        <label>模数 <ShadcnNativeSelect unstyled aria-label="Petosiris模数" value={modulo}
          onChange={(e) => setAxis("petosirisMod", Number(e.target.value) === 30 ? 30 : 29)}>
          <option value={29}>29 分区</option><option value={30}>30 分区</option>
        </ShadcnNativeSelect></label>
      </div>
      <p aria-label="埃及数字占结果">希腊字母和 {nameValue} · 位根 {root} ·
        Petosiris 余数 {remainder} · {verdict.label}</p>
      <p style={{ fontSize: 11, opacity: 0.6 }}>{verdict.note}</p>
      <SharedTable density="compact" aria-label="希腊字母数值表">
        <thead><tr>{GREEK_ISOPSEPHY.slice(0, 9).map((g: any) => <th key={g.letter}>{g.letter}</th>)}</tr></thead>
        <tbody>
          <tr>{GREEK_ISOPSEPHY.slice(0, 9).map((g: any) => <td key={g.letter} title={g.name}>{g.value}</td>)}</tr>
          <tr>{GREEK_ISOPSEPHY.slice(9, 18).map((g: any) => <td key={g.letter} title={g.name}>{g.letter}={g.value}</td>)}</tr>
          <tr>{GREEK_ISOPSEPHY.slice(18).map((g: any) => <td key={g.letter} title={g.name}>{g.letter}={g.value}</td>)}</tr>
        </tbody>
      </SharedTable>
    </>
  );

  /* ---------- E2 民用历 / Sothic（本盘埃及历 + 结构） ---------- */
  const renderCivil = () => (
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
            <div style={{ fontSize: 11, opacity: 0.62 }}>
              {referenceLayout ? "天狼偕日升：未取数。" : "天狼偕日升：未取数（原生 /astroextra/analysis 未返回该字段或当前非原生环境）—— 不以前端近似替代。"}
            </div>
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
      <h4 style={{ marginTop: 10 }}>民用历 / Sothic(E2)</h4>
      {referenceLayout && <p>一年 = 3 季 × 4 月 × 30 天 + 5 闰余日 = 365(无闰日);逐年漂移 ≈ 1 天 / 4 年(游移年)。 Sothic 周期 ≈ {SOTHIC_CYCLE_YEARS} 年(民用新年与天狼偕日升重合周期)。</p>}
      {!referenceLayout && <label>历法锚点 <ShadcnNativeSelect unstyled aria-label="埃及民用历锚点" value={school0.calendarAnchor}
        onChange={(e) => setAxis("calendarAnchor", e.target.value)}>
        {Object.entries(EGYPT_CALENDAR_ANCHORS).map(([key, anchor]: [string, any]) => (
          <option key={key} value={key} title={anchor.note}>{anchor.label}</option>
        ))}
      </ShadcnNativeSelect></label>}
      <SharedTable density="compact" containerProps={{"style":{ overflowX: "auto" }}} aria-label="埃及民用历月份表">
        <thead><tr><th>#</th><th>季</th><th>月名</th></tr></thead>
        <tbody>{egyptCivilMonths().map((m: any) => (
          <tr key={m.index}><td>{m.index}</td><td>{m.season}({m.seasonTranslit})</td><td>{m.name}</td></tr>
        ))}</tbody>
      </SharedTable>
      <p style={{ fontSize: 11, opacity: 0.6 }}>
        {!referenceLayout && <>一年 = 3 季 × 4 月 × 30 天 + 5 闰余日 = 365（无闰日）；逐年漂移 ≈ 1 天 / 4 年。
        Sothic 周期 ≈ {SOTHIC_CYCLE_YEARS} 年。</>}
        序号日 dayOfYear = 季×120 + 月×30 + 日(1..360)；+5 闰余日（
        {referenceLayout ? "各系一神诞" : EGYPT_EPAGOMENAL.map((e: any) => e.deity).join("/")}），见「吉凶日」页签。
        {referenceLayout && "绝对公历换算须选历史锚点(锚点不同绝对日期不同),本页只列结构与月名。"}
      </p>
      </section>
    </>
  );

  /* ---------- E5 旬塔罗 ---------- */
  const renderTarot = () => (
    <section className={referenceLayout ? "egypt-reference-card" : undefined}>
      <h4>{referenceLayout ? "旬星塔罗(E5)" : "E5 · 旬星塔罗（36 旬 × 小阿卡那）"}</h4>
      
        <SharedTable density="compact" containerProps={{"style":{ overflowX: "auto", maxHeight: referenceLayout ? undefined : 420 }}} aria-label="埃及旬星塔罗表">
          <thead><tr>
            <th>#</th><th>旬</th><th>旬主</th><th>塔罗</th><th>牌题</th><th>含义</th><th>本盘</th>
          </tr></thead>
          <tbody>{decans.map((d) => (
            <tr key={d.greek} style={pointDecans[d.greek] ? { background: "var(--xy-accent-soft)" } : undefined}>
              <td>{d.number}</td>
              <td>{signName(d.signId)}{d.decanInSign}</td>
              <td>{referenceLayout ? astroSymbol(d.ruler) : d.ruler}</td>
              <td>{TAROT_SUIT_CN[d.tarotSuit]}{d.tarotPip}({TAROT_SUIT_ELEMENT[d.tarotSuit]})</td>
              <td>{d.tarotTitle}</td>
              <td>{d.tarotMeaning}</td>
              <td>{(pointDecans[d.greek] || []).map((id) => (referenceLayout ? POINT_SHORT[id] : POINT_CN[id]) || id).join("")}</td>
            </tr>
          ))}</tbody>
        </SharedTable>
      
      <p style={{ fontSize: 11, opacity: 0.62 }}>
        小阿卡那每花色 2–10（9 张）× 4 花色 = 36，与 36 旬双射；牌之「行星入座」按迦勒底制即该旬面主
        {school0.decanRuler === "chaldean" ? "（当前正是此制）" : "（当前旬主星制为三分性制，故「旬主」列与塔罗牌面的行星标注不再一致）"}。
      </p>
    </section>
  );

  /* ---------- E6 护符（择时 + 36 旬象与用 + 黄道外星座效验） ---------- */
  const renderTalisman = () => {
    const moon = points.find((p) => p.id === "Moon");
    const moonDecan = moon ? moon.decan : null;
    const ascTal = ascDecan ? talismanByDecan(ascDecan.greek) : null;
    const moonTal = moonDecan ? talismanByDecan(moonDecan.greek) : null;
    const ascImage = ascDecan ? decanImageAt(ascDecan.greek) : null;
    return (
      <section className={referenceLayout ? "egypt-reference-card" : undefined}>
        <h4>{referenceLayout ? "赫尔墨斯护符(E6)" : "E6 · 赫尔墨斯护符"}</h4>
        <section aria-label="埃及护符择时" className={referenceLayout ? "egypt-talisman-timing" : undefined} style={{ fontSize: 12, lineHeight: 1.9 }}>
          <div style={{ fontWeight: 600 }}>本盘择时</div>
          {ascDecan ? (
            <div>
              上升正当第 {ascDecan.number} 旬（{signName(ascDecan.signId)}{ascDecan.decanInSign}）
              {ascTal ? <span> → 此刻宜作「{ascTal.secretName}」护符，主 {ascTal.bodyPart}、御 {ascTal.disease}。</span> : null}
            </div>
          ) : <div style={{ opacity: 0.65 }}>无上升数据，无法判「旬当上升」之候。</div>}
          {moonDecan ? (
            <div>
              月行第 {moonDecan.number} 旬（{signName(moonDecan.signId)}{moonDecan.decanInSign}）
              {moonTal ? <span> → 兼合「{moonTal.secretName}」之候，主 {moonTal.bodyPart}。</span> : null}
            </div>
          ) : null}
          {ascDecan && ascImage ? (
            <div>所升之象：{ascImage.image}{ascImage.effect ? <span> —— {ascImage.effect}</span> : <span style={{ opacity: 0.55 }}> —— （原文未给所主）</span>}</div>
          ) : null}
          {ascDecan && moonDecan && ascDecan.greek === moonDecan.greek ? (
            <div style={{ color: "var(--horosa-accent)" }}>上升与月同落一旬 —— 两候并至，古法以为最得时。</div>
          ) : null}
          {referenceLayout && <div style={{ fontSize: 11, opacity: 0.62, marginTop: 3, lineHeight: 1.7 }}>成时之候取「该旬正当上升」与「月行至该旬」两条本盘可判者；其余候（旬主星尊贵、避月受损等）另见格局与行星页，此处不重复陈列，也不代为裁断。</div>}
        </section>
        <h5>三十六旬 · 象与用</h5>
        <div aria-label="埃及三十六旬象与用" style={{ display: "grid", gap: 6 }}>
          {decans.map((d) => {
            const tal = talismanByDecan(d.greek);
            const img = decanImageAt(d.greek);
            return (
              <div key={`img-${d.greek}`} style={{ padding: "6px 8px", borderRadius: 6, fontSize: 12,
                border: "1px solid var(--xy-border)",
                background: ascDecan && ascDecan.greek === d.greek ? "var(--xy-accent-soft)" : "transparent" }}>
                <div style={{ fontWeight: 600 }}>第 {d.number} 旬 · {signName(d.signId)}{d.decanInSign}
                  <span style={{ opacity: 0.7, fontWeight: 400 }}> · 秘名 {tal ? tal.secretName : "待核"}</span>
                </div>
                <div>象：{img?.image || "—"}</div>
                <div style={{ opacity: img?.effect ? 1 : 0.55 }}>所主：{img?.effect || "（原文未给）"}</div>
                <div style={{ opacity: 0.82 }}>护：{tal ? tal.bodyPart : "待核"} · 御 {tal ? tal.disease : "待核"}</div>
              </div>
            );
          })}
        </div>
        <p style={{ fontSize: 11, opacity: 0.62 }}>{referenceLayout && <>秘名刻于护符,佩戴以护对应身体部位、御对应疾病;逐旬载体抄本差异大,多标「待核」。<br /></>}{DECAN_IMAGE_NOTE}</p>
        <h5>黄道外星座之效验</h5>
        
        <SharedTable density="compact" containerProps={{"style":referenceLayout ? { overflowX: "auto", maxWidth: "100%" } : undefined}} aria-label="埃及黄道外星座之效验" className={referenceLayout ? "egypt-wrapping-table" : undefined}>
          <thead><tr><th>星座</th><th>效验</th></tr></thead>
          <tbody>{EXTRA_ZODIAC_FIGURES.map((f: any) => (
            <tr key={f.en}><td>{f.cn} <span style={{ opacity: 0.6 }}>{f.en}</span></td><td>{f.effect}</td></tr>
          ))}</tbody>
        </SharedTable>
        
        <p style={{ fontSize: 11, opacity: 0.62 }}>{EXTRA_ZODIAC_NOTE}</p>
      </section>
    );
  };

  /* ---------- E12 共升星 ---------- */
  const renderParans = () => {
    const result = egyptParanRows(chartData, view, paranOrb);
    if (!result.available) {
      return (
        <section className={referenceLayout ? "egypt-reference-card" : undefined}>
          <h4>{referenceLayout ? "共升星(E12)" : "E12 · 共升星"}</h4>
          <p role="status">需已起本命盘（取地理纬度与年份）方可实算共升星。</p>
        </section>
      );
    }
    const { rows, split, lat, year } = result;
    return (
      <section className={referenceLayout ? "egypt-reference-card" : undefined}>
        <h4>{referenceLayout ? "共升星(E12)" : "E12 · 共升星"}</h4>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12 }}>
          <span style={{ opacity: 0.75 }}>纬度 {lat.toFixed(2)}° · 年份 {year} · 容许度</span>
          <ShadcnNativeSelect unstyled aria-label="埃及共升星容许度" value={paranOrb}
            className={referenceLayout ? "m-0 h-9 w-24" : undefined}
            onChange={(e) => setParanOrb(Number(e.target.value))}>
            {[0.5, 1, 1.5, 2, 3].map((o) => <option key={o} value={o}>{o}°</option>)}
          </ShadcnNativeSelect>
          <span>命中 {rows.length} 条</span>
        </div>
        {rows.length ? (
          
            <SharedTable density="compact" containerProps={{"style":{ overflowX: "auto" }}} aria-label="埃及共升星结果">
              <thead><tr><th>点</th><th>所落旬</th><th>关系</th><th>恒星</th><th>星等</th><th>差</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.key}>
                  <td>{referenceLayout ? <>{astroSymbol(r.point)} {POINT_SHORT[r.point] || r.point}</> : POINT_CN[r.point] || r.point}</td>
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
            {split.always.length ? <span>常显不落 —— {split.always.map((s: any) => s.name_cn).join("、")}；</span> : null}
            {split.never.length ? <span>永不升起 —— {split.never.map((s: any) => s.name_cn).join("、")}。</span> : null}
          </p>
        ) : null}
        <p style={{ fontSize: 11, opacity: 0.62 }}>{PARAN_NOTE}</p>
      </section>
    );
  };

  /* ---------- E8 吉凶日 ---------- */
  const renderHemerology = () => (
    <section aria-label="埃及吉凶日历" className={referenceLayout ? "egypt-reference-card" : undefined}>
      <h4>吉凶日历(E8)</h4>
      <div style={{ fontSize: 13, lineHeight: 1.9 }}>
        <div>
          每民用日分 <b>{HEMEROLOGY_PARTS.join(" / ")}</b> 三段,各标:
          <span style={{ marginLeft: 6 }}>{HEMEROLOGY_MARKS.good}</span> ·
          <span style={{ marginLeft: 6 }}>{HEMEROLOGY_MARKS.neutral}</span> ·
          <span style={{ marginLeft: 6 }}>{HEMEROLOGY_MARKS.bad}</span>
        </div>
      </div>
      <h5>五闰余日神诞</h5>
      <SharedTable density="compact" aria-label="埃及五闰余日神诞">
        <thead><tr><th>闰余日</th><th>神诞</th></tr></thead>
        <tbody>{EGYPT_EPAGOMENAL.map((e: any) => (
          <tr key={e.day}><td>第 {e.day} 日</td><td>{e.deity}</td></tr>
        ))}</tbody>
      </SharedTable>
      <p style={{ fontSize: 11, opacity: 0.62 }}>{HEMEROLOGY_NOTE}</p>
    </section>
  );

  /* ---------- E9 星名 ---------- */
  const renderStarNames = () => (
    <section className={referenceLayout ? "egypt-reference-card" : undefined}>
      <h4>{referenceLayout ? "五星与恒星埃及名(E9)" : "E9 · 五星与恒星埃及名"}</h4>
      
        <SharedTable density="compact" containerProps={{"style":{ overflowX: "auto" }}} aria-label="埃及五星埃及名">
          <thead><tr><th>星</th><th>埃及名</th><th>字面义</th><th>备注</th></tr></thead>
          <tbody>{EGYPT_PLANET_NAMES.map((p: any) => (
            <tr key={p.id}><td>{referenceLayout ? astroSymbol(p.id) : PLANET_GLYPH[p.id] || ""} {p.cn}</td><td>{p.egyptName}</td><td>{p.literal}</td><td>{p.note}</td></tr>
          ))}</tbody>
        </SharedTable>
      
      
        <SharedTable density="compact" containerProps={{"style":{ overflowX: "auto", marginTop: referenceLayout ? 10 : undefined }}} aria-label="埃及恒星埃及名">
          <thead><tr><th>恒星</th><th>埃及名</th><th>字面义</th><th>备注</th></tr></thead>
          <tbody>{EGYPT_STAR_NAMES.map((s: any) => (
            <tr key={s.cn}><td>{s.cn}</td><td>{s.egyptName}</td><td>{s.literal}</td><td>{s.note}</td></tr>
          ))}</tbody>
        </SharedTable>
      
      <p style={{ fontSize: 11, opacity: 0.62 }}>火/木/土均以「荷鲁斯+修饰」命名,是埃及行星命名的显著特征。{!referenceLayout && "命名存在异写与学派分歧，逐条备注照原文。"}</p>
    </section>
  );

  /* ---------- E11 众神 ---------- */
  const renderGods = () => {
    const edition = school0.godEdition;
    const birth = view.birth;
    const otherEdition = edition === "seamless" ? "variant" : "seamless";
    const otherKey = birth ? Gods.egyptianGodSign(birth.month, birth.day, otherEdition) : null;
    const sameAcrossEditions = birth && otherKey === view.godKey;
    const god = view.god;
    const godKey = view.godKey;
    return (
      <section className={referenceLayout ? "egypt-reference-card" : undefined}>
        <h4>{referenceLayout ? "众神星座(E11)" : "E11 · 众神星座（现代通俗体系）"}</h4>
        <p aria-label="埃及众神性质声明" style={{ fontSize: 11.5, lineHeight: 1.75, padding: "7px 9px",
          border: "1px solid color-mix(in srgb, var(--xy-danger) 36%, var(--xy-border))",
          background: "color-mix(in srgb, var(--xy-danger) 8%, var(--xy-surface))", borderRadius: referenceLayout ? 6 : undefined }}>
          {Gods.EGYPT_GODS_DISCLAIMER}
        </p>
        {birth ? (
          <div aria-label="埃及众神本盘判归" style={{ fontSize: 13, lineHeight: 1.9 }}>
            本盘出生日 {birth.year}-{birth.month}-{birth.day} →
            {god
              ? <span> 守护神 <b>{god.cn}（{god.name}）</b> · {god.keywords.join("·")}</span>
              : <span style={{ opacity: 0.7 }}> 当前版本在此日<b>无归属</b>（该版本本身留有缺口，未代为补洞）</span>}
          </div>
        ) : <p role="status">本盘无可用出生日期。</p>}
        {birth ? (
          <p style={{ fontSize: 11, opacity: 0.62 }}>
            {sameAcrossEditions
              ? "两版在本盘生日上判归相同 —— 换版本此处不会变（分歧只在少数日期段，见下表「日期段」列）。"
              : "本盘生日正落在两版的分歧段上：换版本会改判归。"}
          </p>
        ) : null}
        
        <SharedTable density="compact" containerProps={{"style":referenceLayout ? { overflowX: "auto", maxWidth: "100%" } : undefined}} aria-label="埃及众神星座表" className={referenceLayout ? "egypt-wrapping-table" : undefined}>
          <thead><tr><th>神</th><th>日期段</th><th>关键词</th><th>备注</th></tr></thead>
          <tbody>{Gods.EGYPT_GODS.map((g: any) => (
            <tr key={g.key} style={godKey === g.key ? { background: "var(--xy-accent-soft)" } : undefined}>
              <td><b>{g.cn}</b> {g.name}</td>
              <td>{Gods.egyptianGodSegmentText(g.key, edition) || "—"}</td>
              <td>{(g.keywords || []).join("·")}</td>
              <td>{g.note || ""}</td>
            </tr>
          ))}</tbody>
        </SharedTable>
        
        <p style={{ fontSize: 11, opacity: 0.62 }}>
          与西方十二星座「每座一段连续日期」不同，本体系每位神对应 2–4 段不连续日期，全年共 28 段。
          段界各读物略有出入，故按版本组织（改版见{referenceLayout ? "本页最末「设置」页" : "「设置」页签"} · 众神版本）。
        </p>
      </section>
    );
  };

  /* ---------- E3 占星地理 ---------- */
  const renderChorography = () => {
    const rows = egyptChorographyRows(chartData);
    return (
      <section className={referenceLayout ? "egypt-reference-card" : undefined}>
        <h4>{referenceLayout ? "占星地理(E3)" : "E3 · 占星地理"}</h4>
        
          <SharedTable density="compact" containerProps={{"style":{ overflowX: "auto" }}} aria-label="埃及占星地理表">
            <thead><tr><th>座</th><th>三分性</th><th>象限</th><th>代表地域(举要)</th><th>本盘</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.signId} style={r.here.length ? { background: "var(--xy-accent-soft)" } : undefined}>
                <td><ZodiacGlyph sign={r.signId} /> {signName(r.signId)}</td>
                <td>{r.element}</td>
                <td>{r.quarter}</td>
                <td>{r.region}</td>
                <td>{r.here.map((id) => (referenceLayout ? POINT_SHORT[id] : POINT_CN[id]) || id).join("")}</td>
              </tr>
            ))}</tbody>
          </SharedTable>
        
        <p style={{ fontSize: 11, opacity: 0.6 }}>
          四分法:世界按四三分性分四象限（西北火/东北土/东南风/西南水）。地域为浓缩举要,世运盘可据此叠加地理。高亮=本盘有星落此座。
        </p>
      </section>
    );
  };

  /* ---------- 设置（七轴口径） ---------- */
  const renderSettings = () => {
    const diff: any[] = view.diff || [];
    return (
      <section className={referenceLayout ? "egypt-reference-card" : undefined}>
        <h4>{referenceLayout ? "流派口径" : "七轴口径（流派切换）"}</h4>
        <div aria-label="埃及流派七轴口径">
        {referenceLayout && <div style={{ display: "grid", gap: 6, margin: "8px 0" }}>
          {EGYPT_SCHOOL_AXES.map((axis: any) => (
            <label key={axis.key} style={{ display: "flex", alignItems: "center", gap: 6, margin: 0 }}>
              <span style={{ whiteSpace: "nowrap" }}>{axis.label}</span>
              <ShadcnNativeSelect unstyled aria-label={`埃及${axis.label}`} value={String(school0[axis.key])}
                title={axis.options.find((option: any) => option.value === school0[axis.key])?.note || axis.note}
                onChange={(event) => setAxis(axis.key, event.target.value)} className="m-0 min-h-[34px] min-w-0 flex-1">
                {axis.options.map((option: any) => <option key={String(option.value)} value={String(option.value)} title={option.note}>{option.label}</option>)}
              </ShadcnNativeSelect>
            </label>
          ))}
        </div>}
        {!referenceLayout && <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 6 }}>
          {EGYPT_SCHOOL_AXES.map((ax: any) => {
            const current = school0[ax.key];
            const option = ax.options.find((o: any) => o.value === current);
            return (
              <li key={ax.key} style={{ fontSize: 12, lineHeight: 1.7 }}>
                <b>{ax.label}</b>：{option ? option.label : `${current}`}
                <div style={{ opacity: 0.7 }}>{ax.note}</div>
                <div style={{ opacity: 0.62 }}>· {ax.label}「{option ? option.label : current}」：{option ? option.note : "—"}</div>
              </li>
            );
          })}
        </ul>}
        <p style={{ fontSize: 11, opacity: 0.7, lineHeight: 1.7 }}>
          {view.isDefault
            ? "当前为默认档(各轴取最通行口径)，与未启用流派切换时的结果完全一致。"
            : `已改口径：${diff.map((d) => `${d.label}=${d.valueLabel}`).join("、")}。`}
          {!referenceLayout && <><br />口径随本机保存（安全存储），改档见页首控件。</>}
          {referenceLayout && diff.map((item) => {
            const axis = EGYPT_SCHOOL_AXES.find((entry: any) => entry.key === item.key);
            const option = axis?.options.find((entry: any) => entry.value === item.value);
            return option ? <span key={item.key} style={{ display: "block" }}>· {item.label}「{item.valueLabel}」：{option.note}</span> : null;
          })}
        </p>
        </div>
      </section>
    );
  };

  const TABS: Record<EgyptTabKey, () => any> = {
    roster: renderRosterTab,
    tarot: renderTarot,
    talisman: renderTalisman,
    degree: renderDegreeDetail,
    starclock: renderStarClock,
    parans: renderParans,
    numerology: renderNumerology,
    hemerology: renderHemerology,
    starnames: renderStarNames,
    calendar: renderCivil,
    gods: renderGods,
    chorography: renderChorography,
    settings: renderSettings,
  };

  return (
    <section aria-label="埃及占星三十六旬" className={`astro-egypt-original${referenceLayout ? " astro-egypt-reference" : ""}`}>
      {!referenceLayout && <><h3>埃及 · 三十六旬</h3>
      <p>源于三十六旬、埃及游移民用历、星钟、数字占及古籍旬像。史料待核的宝石、草木和墓本观测数值不会编造。</p>
      <div className="astro-egypt-main-settings">
        <label>旬主星制 <ShadcnNativeSelect unstyled aria-label="埃及旬主星制" value={school0.decanRuler}
          onChange={(e) => setAxis("decanRuler", e.target.value)}>
          <option value="chaldean">迦勒底外貌</option><option value="triplicity">三分性旬星</option>
        </ShadcnNativeSelect></label>
        <label>旬序锚定 <ShadcnNativeSelect unstyled aria-label="埃及旬序锚定" value={school0.decanAnchor}
          onChange={(e) => setAxis("decanAnchor", e.target.value)}>
          <option value="greek">希腊化回归</option><option value="ancient">古代恒星（天狼）</option>
        </ShadcnNativeSelect></label>
        <label>旬名录传统 <ShadcnNativeSelect unstyled aria-label="埃及旬名录传统" value={school0.decanNaming}
          onChange={(e) => setAxis("decanNaming", e.target.value)}>
          <option value="egypt">埃及本名</option><option value="coptic">科普特-希腊名</option><option value="hermes">赫尔墨斯名</option>
        </ShadcnNativeSelect></label>
        <label>众神版本 <ShadcnNativeSelect unstyled aria-label="埃及众神版本" value={school0.godEdition}
          onChange={(e) => setAxis("godEdition", e.target.value)}>
          <option value="seamless">无缺口自洽版</option><option value="variant">通行变体</option>
        </ShadcnNativeSelect></label>
      </div></>}
      {hasChart ? renderAscCard() : (
        <p role="status" style={{ fontSize: 12, opacity: 0.7 }}>请先起本命盘，以读取上升与行星落旬。</p>
      )}
      <Tabs unstyled value={tab} onValueChange={(next) => { if (typeof next === "string") setTab(next as EgyptTabKey); }}>
      {referenceLayout ? <DeckTabBar inTabs items={EGYPT_TABS} value={tab} onSelect={setTab} ariaLabel="埃及页签" moreLabel="更多埃及页签" /> :
      <TabsList unstyled activateOnFocus aria-label="埃及页签" style={{ display: "flex", flexWrap: "wrap", gap: 6, margin: "10px 0" }}>
        {EGYPT_TABS.map((t) => (
          <TabsTrigger unstyled key={t.key} value={t.key}
            className={tab === t.key ? "active" : ""}>{t.label}</TabsTrigger>
        ))}
      </TabsList>}
      {EGYPT_TABS.map(({ key }) => <TabsContent unstyled keepMounted key={key} value={key}>
        {tab === key ? TABS[key]() : null}
      </TabsContent>)}
      </Tabs>
    </section>
  );
}

export default AstroEgyptDecanPanel;
