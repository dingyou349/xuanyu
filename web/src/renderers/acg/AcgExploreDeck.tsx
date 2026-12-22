import { useMemo, useState } from "react";
import "./acg-explore-deck.css";
import { ArrowUpRight, Compass, MapPin, RefreshCw, Sparkles, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requestQuickAsk } from "../../ai/quickAskBridge";
import { getInterp } from "../../platform/acg/interpretations.zh.js";
import type { AcgPointReport } from "../../platform/acg";
import { openRelocationForCity } from "./acgRelocationBridge";
import {
  ACG_ANGLE_CN,
  ACG_PLANET_CN,
  findNearestAcgCity,
  formatCoordPair,
  formatSignDeg,
  getAcgThemePreset,
  recommendCitiesForTheme,
  type AcgCityItem,
  type AcgRegionScope,
  type AcgThemeId,
} from "./acgThemePresets";

export interface AcgLiveState {
  acgData: unknown;
  acgPending: boolean;
  visibleLineCount: number;
  totalLineCount: number;
  themeFilter: AcgThemeId;
  userLinesSet: Set<string>;
  clickMarker: { lat: number; lon: number } | null;
  selectedCity: { name: string; lat: number; lon: number; region?: string } | null;
  pointReport: AcgPointReport | null;
  pointLoading: boolean;
  pointError: string;
}

export interface AcgExploreDeckProps {
  live: AcgLiveState;
  onSelectCity: (city: AcgCityItem) => void;
  onRetryPoint?: () => void;
  onSwitchToPro: () => void;
  testId?: string;
}

const ANGLE_ORDER = ["Asc", "MC", "Desc", "IC"] as const;

function strengthMeta(orb: number): { label: string; tone: "peak" | "strong" | "active"; pct: number } {
  const safe = Number.isFinite(orb) ? Math.max(0, orb) : 3;
  if (safe <= 1.0) return { label: "极强带", tone: "peak", pct: Math.round(96 - safe * 18) };
  if (safe <= 2.0) return { label: "强影响", tone: "strong", pct: Math.round(78 - (safe - 1) * 24) };
  return { label: "有效带", tone: "active", pct: Math.max(22, Math.round(54 - (safe - 2) * 16)) };
}

export function AcgExploreDeck({
  live,
  onSelectCity,
  onRetryPoint,
  onSwitchToPro,
  testId = "aux-acg-plain-deck",
}: AcgExploreDeckProps) {
  const [regionScope, setRegionScope] = useState<AcgRegionScope>("all");
  const preset = getAcgThemePreset(live.themeFilter);

  const recommended = useMemo(
    () =>
      recommendCitiesForTheme(
        live.acgData as Parameters<typeof recommendCitiesForTheme>[0],
        live.themeFilter,
        live.userLinesSet,
        regionScope,
        6,
      ),
    [live.acgData, live.themeFilter, live.userLinesSet, regionScope],
  );

  const activePoint = live.clickMarker ?? (
    live.pointReport
      ? { lat: live.pointReport.lat, lon: live.pointReport.lon }
      : null
  );

  const resolvedCity = useMemo(() => {
    if (live.selectedCity) return live.selectedCity;
    if (!activePoint) return null;
    const near = findNearestAcgCity(activePoint.lat, activePoint.lon, 200);
    return near
      ? { name: near.name, region: near.region, lat: activePoint.lat, lon: activePoint.lon }
      : null;
  }, [live.selectedCity, activePoint]);

  const pointHits = live.pointReport?.hits ?? [];
  const relocAngles = live.pointReport?.relocAngles as Record<string, number> | undefined;
  const activeTitle = resolvedCity?.name ?? (activePoint ? "自选坐标落点" : null);

  const askCityPrompt = () => {
    if (!activePoint) {
      requestQuickAsk({
        prompt: `请结合我当前占星地图（主题：${preset.label}）的本命角化线分布，为我推荐最适合事业发展、人际情感与长期居住的方向与城市特征。`,
      });
      return;
    }
    const placeLabel = resolvedCity
      ? `${resolvedCity.name}${resolvedCity.region ? `（${resolvedCity.region}）` : ""}`
      : formatCoordPair(activePoint.lat, activePoint.lon);
    const hitLines = pointHits.length > 0
      ? pointHits
          .slice(0, 5)
          .map((h) => `${ACG_PLANET_CN[h.planet] ?? h.planet}${ACG_ANGLE_CN[h.angle] ?? h.angle}线（偏差 ${h.orb}°）`)
          .join("、")
      : "当前容许度内无直穿角化线";
    requestQuickAsk({
      prompt: `我正在占星地图上查看「${placeLabel}」（${formatCoordPair(activePoint.lat, activePoint.lon)}）。当地命中：${hitLines}。请结合我的本命盘与当地落点报告，具体分析我在这座城市的发展契机、人际氛围与需要注意的节奏。`,
    });
  };

  return (
    <aside className="acg-explore-deck" data-testid={testId} aria-label="占星地图探索与解读">
      {/* 1. 顶部概览卡 */}
      <header className="acg-deck-hero">
        <div className="acg-deck-eyebrow">占星地图 · {preset.label}</div>
        <h3 className="acg-deck-title">
          {activeTitle ? `落点速读 · ${activeTitle}` : `已投影 ${live.visibleLineCount} 条角化走线`}
        </h3>
        <p className="acg-deck-lead">
          {activeTitle
            ? `${resolvedCity?.region ? `${resolvedCity.region} · ` : ""}${formatCoordPair(activePoint!.lat, activePoint!.lon)}`
            : preset.hint}
        </p>
        <div className="acg-deck-kpis">
          <div className="acg-deck-kpi">
            <span>当前显示</span>
            <strong>{live.visibleLineCount} / {live.totalLineCount} 条</strong>
          </div>
          <div className="acg-deck-kpi">
            <span>落点命中</span>
            <strong>
              {live.pointLoading
                ? "测算中…"
                : activePoint
                  ? `${pointHits.length} 条走线`
                  : "点地图或选城"}
            </strong>
          </div>
        </div>
      </header>

      {/* 2. 实时落点报告卡（点击地图或搜索城市后即时展开） */}
      {activePoint ? (
        <section className="acg-point-card" aria-label="当前落点实时报告">
          <div className="acg-point-card-head">
            <div className="acg-point-card-title">
              <MapPin size={14} aria-hidden="true" />
              <span>{activeTitle}</span>
              {live.pointReport?.orb ? (
                <small>容许度 {live.pointReport.orb}°</small>
              ) : null}
            </div>
            <div className="acg-point-actions">
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() =>
                  openRelocationForCity({
                    lat: activePoint.lat,
                    lon: activePoint.lon,
                    name: resolvedCity?.name ?? formatCoordPair(activePoint.lat, activePoint.lon),
                  })
                }
              >
                <ArrowUpRight size={13} aria-hidden="true" />
                去重置盘看十二宫
              </Button>
              <Button type="button" size="xs" variant="default" onClick={askCityPrompt}>
                <Sparkles size={13} aria-hidden="true" />
                问灵枢深析
              </Button>
            </div>
          </div>

          {live.pointLoading ? (
            <div className="acg-point-loading" role="status">正在核验当地角化线与迁移四轴…</div>
          ) : live.pointError ? (
            <div className="acg-point-error" role="alert">
              <span>{live.pointError}</span>
              {onRetryPoint ? (
                <Button type="button" size="xs" variant="outline" onClick={onRetryPoint}>
                  <RefreshCw size={12} aria-hidden="true" />
                  重试
                </Button>
              ) : null}
            </div>
          ) : pointHits.length === 0 ? (
            <p className="acg-point-empty">
              该位置在当前容许度内没有直穿的主行星角化线，能量相对平和，更受本命盘基调与当地迁移四轴主导。
            </p>
          ) : (
            <ul className="acg-hit-list">
              {pointHits.slice(0, 6).map((hit, idx) => {
                const pCn = ACG_PLANET_CN[hit.planet] ?? hit.planet;
                const aCn = ACG_ANGLE_CN[hit.angle] ?? hit.angle;
                const st = strengthMeta(Number(hit.orb));
                const meaning = String(getInterp(hit.planet, hit.angle) || "");
                return (
                  <li key={`${hit.planet}-${hit.angle}-${idx}`} className="acg-hit-item">
                    <div className="acg-hit-top">
                      <strong>{pCn}{aCn}线</strong>
                      <span className={`acg-hit-pill is-${st.tone}`}>
                        {st.label} · {Number(hit.orb).toFixed(2)}°
                      </span>
                    </div>
                    <div className="acg-hit-meter" aria-hidden="true">
                      <span className={`acg-hit-meter-fill is-${st.tone}`} style={{ width: `${st.pct}%` }} />
                    </div>
                    {meaning ? <p className="acg-hit-desc">{meaning}</p> : null}
                  </li>
                );
              })}
            </ul>
          )}

          {relocAngles ? (
            <div className="acg-reloc-angles">
              <div className="acg-reloc-angles-title">当地迁移四轴</div>
              <div className="acg-reloc-angles-grid">
                {ANGLE_ORDER.map((key) => (
                  <div key={key} className="acg-reloc-angle-chip">
                    <span>{ACG_ANGLE_CN[key]}</span>
                    <strong>{typeof relocAngles[key] === "number" ? formatSignDeg(relocAngles[key]) : "—"}</strong>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* 3. 基于真实星历曲线的推荐城市榜 */}
      <section className="acg-rec-section" aria-label="按实算走线匹配的城市">
        <div className="acg-rec-head">
          <div>
            <h4>走线契合城市</h4>
            <p>按你的真实星历曲线与城市经纬距离实时排序</p>
          </div>
          <div className="acg-scope-tabs" role="radiogroup" aria-label="城市范围">
            {([
              ["all", "全部"],
              ["cn", "国内"],
              ["global", "海外"],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={regionScope === id}
                className={`acg-scope-btn${regionScope === id ? " is-active" : ""}`}
                onClick={() => setRegionScope(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {live.acgPending ? (
          <div className="acg-rec-empty" role="status">正在根据星历曲线匹配城市…</div>
        ) : recommended.length === 0 ? (
          <div className="acg-rec-empty">
            当前主题与区域内暂无距走线 3° 以内的主要城市，可切换到「全部走线」或直接在地图上点击任意地点探索。
          </div>
        ) : (
          <div className="acg-rec-list">
            {recommended.map((item) => {
              const isSelected = resolvedCity?.name === item.city.name;
              return (
                <button
                  key={`${item.city.name}-${item.city.en}`}
                  type="button"
                  className={`acg-rec-card${isSelected ? " is-selected" : ""}`}
                  onClick={() => onSelectCity(item.city)}
                >
                  <div className="acg-rec-card-top">
                    <span className="acg-rec-city">
                      <strong>{item.city.name}</strong>
                      <small>{item.city.region}</small>
                    </span>
                    <span className={`acg-hit-pill is-${item.topHit.strength}`}>
                      {item.topHit.planetCn}{item.topHit.angleCn} · {item.topHit.orbDeg.toFixed(1)}°
                    </span>
                  </div>
                  <div className="acg-rec-card-meta">
                    <span>距主线约 {item.topHit.distKm} km</span>
                    {item.hits.length > 1 ? (
                      <span>
                        叠加 {item.hits.slice(1).map((h) => `${h.planetCn}${h.angleCn}`).join(" · ")}
                      </span>
                    ) : null}
                  </div>
                  {item.topHit.meaning ? (
                    <p className="acg-rec-card-meaning">{item.topHit.meaning}</p>
                  ) : null}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. 读图要点与专业研盘切换 */}
      <details className="acg-primer-fold">
        <summary>
          <Compass size={14} aria-hidden="true" />
          <span>占星地图速读指南</span>
        </summary>
        <ul>
          <li><strong>MC（中天）</strong>主事业舞台与公众声望；<strong>AC（上升）</strong>主自我状态与第一印象。</li>
          <li><strong>DC（下降）</strong>主伴侣缘分与人际合作；<strong>IC（天底）</strong>主居家归属与内心安定。</li>
          <li>距离走线 <strong>1°（约 110 km）内</strong>体感最强；筛出意向城市后，建议点「去重置盘看十二宫」完整核对。</li>
        </ul>
      </details>

      <div className="acg-deck-footer">
        {!activePoint ? (
          <Button type="button" size="sm" variant="outline" className="w-full" onClick={askCityPrompt}>
            <Sparkles size={14} aria-hidden="true" />
            让灵枢结合地图推荐发展方位
          </Button>
        ) : null}
        <Button type="button" size="sm" variant="ghost" className="w-full acg-pro-switch-btn" onClick={onSwitchToPro}>
          <SlidersHorizontal size={13} aria-hidden="true" />
          切换专业研盘（完整 40+ 线与 CCG 时间地图）
        </Button>
      </div>
    </aside>
  );
}
