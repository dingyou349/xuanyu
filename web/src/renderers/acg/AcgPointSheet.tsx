import { useMemo, useState } from "react";
import { ArrowUpRight, Check, ChevronDown, Copy, MapPin, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SlideDrawer } from "../../components/shared";
import { requestQuickAsk } from "../../ai/quickAskBridge";
import * as AstroConst from "../../renderers/astroClassical/astroConst.js";
import * as AstroText from "../../renderers/astroClassical/astroText.js";
import { getInterp, sensitiveMeaning } from "../../platform/acg/interpretations.zh.js";
import { openRelocationForCity } from "./acgRelocationBridge";
import "./acg-sheets-ios27.css";

export interface AcgPointHit {
  planet: string;
  angle: string;
  orb: number;
}

export interface AcgPointSheetReport {
  lat: number;
  lon: number;
  orb: number;
  hits?: AcgPointHit[];
  relocAngles?: Record<string, number> | null;
  sidAngles?: Record<string, number> | null;
  sidCusps?: number[] | null;
  ayanVal?: number;
  sensitive?: Record<string, number> | null;
  cusps?: number[] | null;
  hsys?: string;
}

export interface AcgPointSheetProps {
  open: boolean;
  loading?: boolean;
  report?: AcgPointSheetReport | null;
  placeName?: string | null;
  placeRegion?: string | null;
  onClose: () => void;
}

const PLANET_CN: Record<string, string> = {
  [AstroConst.SUN]: "太阳",
  [AstroConst.MOON]: "月亮",
  [AstroConst.MERCURY]: "水星",
  [AstroConst.VENUS]: "金星",
  [AstroConst.MARS]: "火星",
  [AstroConst.JUPITER]: "木星",
  [AstroConst.SATURN]: "土星",
  [AstroConst.URANUS]: "天王星",
  [AstroConst.NEPTUNE]: "海王星",
  [AstroConst.PLUTO]: "冥王星",
  [AstroConst.NORTH_NODE]: "北交点",
  [AstroConst.SOUTH_NODE]: "南交点",
  [AstroConst.CHIRON]: "凯龙星",
  [AstroConst.DARKMOON]: "莉莉丝",
  [AstroConst.PURPLE_CLOUDS]: "紫炁",
  [AstroConst.CERES]: "谷神星",
  [AstroConst.PALLAS]: "智神星",
  [AstroConst.JUNO]: "婚神星",
  [AstroConst.VESTA]: "灶神星",
  [AstroConst.ERIS]: "阋神星",
};

const ANGLE_CN: Record<string, string> = {
  [AstroConst.ASC]: "上升",
  [AstroConst.DESC]: "下降",
  [AstroConst.MC]: "中天",
  [AstroConst.IC]: "天底",
};

const ANGLE_ORDER = [AstroConst.ASC, AstroConst.MC, AstroConst.DESC, AstroConst.IC] as const;
const SIGN_CN = ["白羊", "金牛", "双子", "巨蟹", "狮子", "处女", "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼"];

const HSYS_NAME: Record<string, string> = {
  P: "普拉西德", K: "柯赫", W: "整宫", A: "等宫", D: "等宫(MC)", V: "维罗",
  N: "0°白羊", O: "波菲利", B: "阿卡比特", R: "雷乔蒙塔努斯", C: "坎帕努斯",
  T: "站心", X: "子午宫", M: "莫林", U: "克鲁辛斯基", Y: "APC",
  H: "地平宫", G: "高奎林", F: "卡特", I: "Sunshine", S: "Sripati",
  L: "Pullen SD", Q: "Pullen SR",
};

const SENS_META: ReadonlyArray<readonly [key: string, label: string, tag: string | null, meaningKey: string | null, primary: boolean]> = [
  ["vertex", "宿命点", "Vertex", "vertex", true],
  ["eastpoint", "东点", "EastPoint", "eastpoint", true],
  ["coasc_koch", "副上升", "Koch 派", "coasc_koch", false],
  ["coasc_munkasey", "副上升", "Munkasey 派", "coasc_munkasey", false],
  ["polarasc", "极地上升", null, "polarasc", false],
  ["antiscia_mc", "中天映点", "MC 映点", null, false],
  ["antiscia_asc", "上升映点", "ASC 映点", null, false],
];

function glyph(k: string): string {
  const msg = AstroText.AstroMsg as Record<string, string> | undefined;
  return (msg && msg[k]) || "";
}

function fmtLat(v: number): string {
  return `${Math.abs(v).toFixed(2)}°${v >= 0 ? "N" : "S"}`;
}

function fmtLon(v: number): string {
  return `${Math.abs(v).toFixed(2)}°${v >= 0 ? "E" : "W"}`;
}

function signDeg(lon: number): string {
  const l = ((lon % 360) + 360) % 360;
  const idx = Math.floor(l / 30);
  return `${SIGN_CN[idx]} ${(l % 30).toFixed(1)}°`;
}

function strengthInfo(orb: number): { label: string; tone: "peak" | "strong" | "active"; pct: number } {
  const safe = Number.isFinite(orb) ? Math.max(0, orb) : 3;
  if (safe <= 0.8) return { label: "极强带", tone: "peak", pct: Math.round(98 - safe * 16) };
  if (safe <= 1.8) return { label: "强影响", tone: "strong", pct: Math.round(82 - (safe - 0.8) * 24) };
  return { label: "有效带", tone: "active", pct: Math.max(24, Math.round(56 - (safe - 1.8) * 14)) };
}

function cleanHitInterp(planet: string, angle: string): string {
  const raw = String(getInterp(planet, angle) || "").trim();
  const angleCn = ANGLE_CN[angle];
  if (!angleCn) return raw;
  return raw.replace(new RegExp(`^${angleCn}线[:：]\\s*`), "");
}

export function AcgPointSheet({ open, loading, report, placeName, placeRegion, onClose }: AcgPointSheetProps) {
  const [showMoreSens, setShowMoreSens] = useState(false);
  const [showCusps, setShowCusps] = useState(false);
  const [copied, setCopied] = useState(false);

  const hits = report?.hits ?? [];
  const ra = report?.relocAngles ?? null;
  const sidA = report?.sidAngles ?? null;
  const sidC = report?.sidCusps ?? null;

  const sensRows = useMemo(() => {
    const bag = report?.sensitive;
    if (!bag) return [];
    return SENS_META.filter(([key]) => typeof bag[key] === "number" && Number.isFinite(bag[key])).map(
      ([key, label, tag, meaningKey, primary]) => ({
        key,
        label,
        tag,
        primary,
        value: signDeg(bag[key]),
        meaning: meaningKey ? String(sensitiveMeaning(meaningKey) || "") : "",
      }),
    );
  }, [report?.sensitive]);

  const primarySens = sensRows.filter((item) => item.primary);
  const extraSens = sensRows.filter((item) => !item.primary);
  const visibleSens = showMoreSens || primarySens.length === 0 ? sensRows : primarySens;

  if (!open) return null;

  const coordText = report ? `${fmtLat(report.lat)} ${fmtLon(report.lon)}` : "";
  const titlePlace = placeName || "所选地点";

  const handleAskOracle = () => {
    if (!report) return;
    const hitSummary = hits.length
      ? hits.slice(0, 6).map((h) => `${PLANET_CN[h.planet] || h.planet}${ANGLE_CN[h.angle] || h.angle}线（偏差 ${h.orb}°）`).join("、")
      : `当前容许度（${report.orb}°）内无直穿角化线`;
    const placeDesc = placeName ? `${placeName}${placeRegion ? `（${placeRegion}）` : ""} · ${coordText}` : coordText;
    requestQuickAsk({
      prompt: `我正在占星地图上分析落点「${placeDesc}」。当地命中：${hitSummary}。请结合我的本命盘与当地迁移四轴，深入解析此地对事业发展、人际情感与日常居住的影响。`,
    });
    onClose();
  };

  const handleCopySummary = async () => {
    if (!report) return;
    const lines = [
      `【占星地图落点分析】${titlePlace}（${coordText} · 容许度 ${report.orb}°）`,
      hits.length
        ? `命中走线：${hits.map((h) => `${PLANET_CN[h.planet] || h.planet}${ANGLE_CN[h.angle] || h.angle}线(${h.orb}°)`).join("、")}`
        : "命中走线：当前容许度内无直穿主线",
    ];
    if (ra) {
      lines.push(
        `迁移四轴：${ANGLE_ORDER.map((a) => `${ANGLE_CN[a]} ${ra[a] !== undefined ? signDeg(ra[a]) : "—"}`).join(" · ")}`,
      );
    }
    try {
      await navigator.clipboard?.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* Clipboard unavailable in restricted contexts */
    }
  };

  const footer = report && !loading ? (
    <div className="acg-ios-sheet-foot-actions">
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => {
          onClose();
          openRelocationForCity({ lat: report.lat, lon: report.lon, name: placeName || coordText });
        }}
      >
        <ArrowUpRight size={14} aria-hidden="true" />
        去重置盘看十二宫
      </Button>
      <Button type="button" size="sm" variant="default" onClick={handleAskOracle}>
        <Sparkles size={14} aria-hidden="true" />
        问灵枢深析
      </Button>
      <Button type="button" size="sm" variant="outline" className="acg-ios-copy-btn" aria-label="复制摘要" onClick={() => void handleCopySummary()}>
        {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
        <span className="acg-ios-copy-label">{copied ? "已复制" : "复制摘要"}</span>
      </Button>
    </div>
  ) : undefined;

  return (
    <SlideDrawer
      open={open}
      onClose={onClose}
      placement="right"
      width={440}
      aria-label="落点分析"
      title="落点分析"
      closeLabel="关闭"
      subtitle={
        report ? (
          <span className="acg-ios-sheet-subtitle">
            <MapPin size={12} aria-hidden="true" />
            <span>{titlePlace}{placeRegion ? ` · ${placeRegion}` : ""}</span>
            <span className="acg-ios-sheet-coord">{coordText}</span>
          </span>
        ) : undefined
      }
      headerAction={report ? <span className="xy-ios-micro-badge acg-ios-orb-pill">容许度 {report.orb}°</span> : undefined}
      footer={footer}
      className="acg-ios-sheet acg-ios-sheet--point"
    >
      <div className="acg-ios-sheet-body horosa-acg-point">
        {loading ? (
          <div className="acg-ios-sheet-state" role="status">
            <span className="xy-spinner" aria-hidden="true" />
            <span>正在计算当地走线与迁移四轴…</span>
          </div>
        ) : !report ? (
          <div className="acg-ios-sheet-state">点击地图任意位置即可查看当地落点分析。</div>
        ) : (
          <>
            <section className="xy-ios-section" aria-label="命中行星走线">
              <div className="xy-ios-group-header">
                <span>命中行星走线</span>
                <span className="acg-ios-count-pill">{hits.length ? `${hits.length} 条命中` : "平和区"}</span>
              </div>
              {hits.length === 0 ? (
                <div className="xy-ios-group acg-ios-empty-card">
                  当前容许度（{report.orb}°）内没有行星主轴线直接经过此地，整体感受相对温和，更受本命基调与当地迁移四轴主导。
                </div>
              ) : (
                <div className="xy-ios-group">
                  {hits.map((hit, idx) => {
                    const st = strengthInfo(Number(hit.orb));
                    const interp = cleanHitInterp(hit.planet, hit.angle);
                    return (
                      <article key={`${hit.planet}-${hit.angle}-${idx}`} className="acg-ios-hit-row">
                        <div className="acg-ios-hit-top">
                          <span className="acg-ios-hit-title">
                            <span className="acg-ios-glyph" style={{ fontFamily: AstroConst.AstroFont }} aria-hidden="true">
                              {glyph(hit.planet)}{glyph(hit.angle)}
                            </span>
                            <strong>{PLANET_CN[hit.planet] || hit.planet} {ANGLE_CN[hit.angle] || hit.angle}线</strong>
                          </span>
                          <span className={`acg-ios-strength-pill is-${st.tone}`}>
                            {st.label} · 偏差 {hit.orb}°
                          </span>
                        </div>
                        <div className="acg-ios-meter" aria-hidden="true">
                          <span className={`acg-ios-meter-fill is-${st.tone}`} style={{ width: `${st.pct}%` }} />
                        </div>
                        {interp ? <p className="acg-ios-hit-copy">{interp}</p> : null}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {ra ? (
              <section className="xy-ios-section" aria-label="当地迁移四轴">
                <div className="xy-ios-group-header">
                  <span>当地迁移四轴</span>
                  {report.ayanVal !== undefined ? (
                    <span className="xy-ios-micro-badge">恒星岁差 {report.ayanVal}°</span>
                  ) : (
                    <span className="xy-ios-micro-badge">以此地起盘</span>
                  )}
                </div>
                <div className="xy-ios-kv-grid">
                  {ANGLE_ORDER.map((a) => (
                    <div key={a} className="xy-ios-kv-tile">
                      <span className="xy-ios-kv-tile-label">
                        <span style={{ fontFamily: AstroConst.AstroFont }} aria-hidden="true">{glyph(a)}</span>
                        <span>{ANGLE_CN[a]}</span>
                      </span>
                      <strong className="xy-ios-kv-tile-value">
                        {ra[a] !== undefined ? signDeg(ra[a]) : "—"}
                      </strong>
                      {sidA && sidA[a] !== undefined ? (
                        <span className="acg-ios-sid-note">恒 {signDeg(sidA[a])}</span>
                      ) : null}
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {sensRows.length > 0 ? (
              <section className="xy-ios-section" aria-label="当地敏感点">
                <div className="xy-ios-group-header">
                  <span>当地敏感点</span>
                  <span className="xy-ios-micro-badge">{sensRows.length} 项</span>
                </div>
                <div className="xy-ios-group">
                  {visibleSens.map((item) => (
                    <div key={item.key} className="acg-ios-sens-row">
                      <div className="acg-ios-sens-top">
                        <span className="acg-ios-sens-name">
                          <strong>{item.label}</strong>
                          {item.tag ? <span className="xy-ios-micro-badge">{item.tag}</span> : null}
                        </span>
                        <span className="acg-ios-sens-val">{item.value}</span>
                      </div>
                      {item.meaning ? <p className="acg-ios-sens-copy">{item.meaning}</p> : null}
                    </div>
                  ))}
                  {extraSens.length > 0 ? (
                    <button
                      type="button"
                      className="acg-ios-disclosure-btn"
                      aria-expanded={showMoreSens}
                      onClick={() => setShowMoreSens((prev) => !prev)}
                    >
                      <span>{showMoreSens ? "收起进阶敏感点" : `展开其余 ${extraSens.length} 项进阶敏感点`}</span>
                      <ChevronDown size={14} className={showMoreSens ? "is-open" : undefined} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </section>
            ) : null}

            {report.cusps && report.cusps.length === 12 ? (
              <section className="xy-ios-section" aria-label="重置盘十二宫尖">
                <div className="xy-ios-group">
                  <button
                    type="button"
                    className="acg-ios-disclosure-btn acg-ios-disclosure-btn--head"
                    aria-expanded={showCusps}
                    onClick={() => setShowCusps((prev) => !prev)}
                  >
                    <span>重置盘十二宫尖 · {HSYS_NAME[report.hsys || ""] || report.hsys || "整宫"}</span>
                    <ChevronDown size={14} className={showCusps ? "is-open" : undefined} aria-hidden="true" />
                  </button>
                  {showCusps ? (
                    <div className="acg-ios-cusps-grid">
                      {report.cusps.map((c, idx) => (
                        <div key={idx} className="acg-ios-cusp-cell">
                          <span>{idx + 1}宫</span>
                          <strong>
                            {signDeg(c)}
                            {sidC && sidC[idx] !== undefined ? <small>恒 {signDeg(sidC[idx])}</small> : null}
                          </strong>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </section>
            ) : null}
          </>
        )}
      </div>
    </SlideDrawer>
  );
}
