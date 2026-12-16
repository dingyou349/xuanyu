import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import React from "react";
import { ZodiacGlyph } from "./ZodiacGlyph";
import { PlanetIcon } from "../../components/shared/PlanetIcon";
import { AspectIcon } from "../../components/shared/AspectIcon";
import { AstroMobileAspectMatrix } from "./AstroMobileAspectMatrix";
import { ASPECT_ZH_LABELS, resolveAspectHandedness } from "./astroMobileAspectModel";
import type { AstrolabePalette } from "./astroWheelPalettes";
import type { AstroWheelSettings } from "./astroTypes";
import {
  resolveMobileAspectPhase,
  type MobileAspectRow,
  type MobileClassicalItem,
  type MobileElementalBalance,
  type MobileHouseRow,
  type MobilePlanetRow,
} from "./astroMobileDataModel";

export function MobileAspectsTabPanel({
  chartData,
  settings,
  rawAspectMap,
  planetsList,
  aspectsList,
  aspectSubView,
  onAspectSubViewChange,
  astrolabePalette,
  activeAspectPair,
  onSelectAspectPair,
}: {
  chartData: unknown;
  settings?: AstroWheelSettings;
  rawAspectMap: unknown;
  planetsList: MobilePlanetRow[];
  aspectsList: MobileAspectRow[];
  aspectSubView: "list" | "matrix";
  onAspectSubViewChange: (view: "list" | "matrix") => void;
  astrolabePalette: AstrolabePalette;
  activeAspectPair: [string, string] | null;
  onSelectAspectPair?: (pair: [string, string] | null) => void;
}) {
  return (
    <div className="deck-panel-aspects">
      {aspectsList.length === 0 ? (
        <div className="deck-empty-tip">{rawAspectMap == null ? "当前盘未提供相位数据" : "暂无相位数据"}</div>
      ) : (
        <>
          <div className="astro-mobile-deck-subswitch" role="group" aria-label="相位展示形式">
            <button
              type="button"
              className={`astro-mobile-deck-subbtn${aspectSubView === "list" ? " is-active" : ""}`}
              aria-pressed={aspectSubView === "list"}
              onClick={() => onAspectSubViewChange("list")}
            >
              明细列表
            </button>
            <button
              type="button"
              className={`astro-mobile-deck-subbtn${aspectSubView === "matrix" ? " is-active" : ""}`}
              aria-pressed={aspectSubView === "matrix"}
              onClick={() => onAspectSubViewChange("matrix")}
            >
              下三角格
            </button>
          </div>
          {aspectSubView === "matrix" ? (
            <AstroMobileAspectMatrix
              embedded
              chartData={chartData}
              palette={astrolabePalette}
              visibleStars={settings?.visibleStars}
              aspectSelection={settings?.aspectSelection}
              activePair={activeAspectPair}
              onFocusPairOnWheel={(pair) => onSelectAspectPair?.(pair)}
            />
          ) : (
            <div className="aspects-cards-grid">
              {aspectsList.map((asp) => {
                const bodyA = planetsList.find((item) => item.id === asp.p1Id);
                const bodyB = planetsList.find((item) => item.id === asp.p2Id);
                const handedness =
                  bodyA && bodyB && asp.deg !== null
                    ? resolveAspectHandedness(bodyA.lon, bodyB.lon, asp.deg)
                    : null;
                const phaseZh =
                  resolveMobileAspectPhase(rawAspectMap, asp.p1Id, asp.p2Id) ||
                  resolveMobileAspectPhase(rawAspectMap, asp.p2Id, asp.p1Id);
                const isActive = Boolean(
                  activeAspectPair &&
                    ((activeAspectPair[0] === asp.p1Id && activeAspectPair[1] === asp.p2Id) ||
                      (activeAspectPair[0] === asp.p2Id && activeAspectPair[1] === asp.p1Id)),
                );
                return (
                  <div
                    key={asp.id}
                    className={`aspect-card nature-${asp.nature}${isActive ? " is-active" : ""}${onSelectAspectPair ? " is-interactive" : ""}`}
                    role={onSelectAspectPair ? "button" : undefined}
                    tabIndex={onSelectAspectPair ? 0 : undefined}
                    aria-pressed={onSelectAspectPair ? isActive : undefined}
                    onClick={() => onSelectAspectPair?.(isActive ? null : [asp.p1Id, asp.p2Id])}
                    onKeyDown={(e) => {
                      if (onSelectAspectPair && (e.key === "Enter" || e.key === " ")) {
                        e.preventDefault();
                        onSelectAspectPair(isActive ? null : [asp.p1Id, asp.p2Id]);
                      }
                    }}
                  >
                    <div className="asp-planets-pair">
                      <span className="pair-p1">
                        <strong>
                          <PlanetIcon planet={asp.p1Id} size={14} fallback={asp.p1Glyph} />
                        </strong>{" "}
                        {asp.p1Zh}
                      </span>
                      <span
                        className="asp-symbol-tag"
                        title={
                          asp.deg === null
                            ? "相位角度未提供"
                            : `${ASPECT_ZH_LABELS[asp.deg] || asp.type} ${asp.deg}°`
                        }
                      >
                        {asp.deg === null ? (
                          "相位角度未提供"
                        ) : (
                          <>
                            <AspectIcon aspect={asp.deg} size={13} fallback={asp.glyph} />{" "}
                            {ASPECT_ZH_LABELS[asp.deg] || ""} {asp.deg}°
                          </>
                        )}
                      </span>
                      <span className="pair-p2">
                        <strong>
                          <PlanetIcon planet={asp.p2Id} size={14} fallback={asp.p2Glyph} />
                        </strong>{" "}
                        {asp.p2Zh}
                      </span>
                    </div>
                    <div className="asp-meta-bar">
                      <span className="orb-tag">
                        {handedness ? `${handedness} · ` : ""}
                        {phaseZh ? `${phaseZh} · ` : ""}
                        {asp.orbText === null ? "容许度未提供" : `容许度 ${asp.orbText}`}
                      </span>
                      <span className={`nature-tag ${asp.nature}`}>
                        {asp.nature === "harmonic"
                          ? "柔和吉"
                          : asp.nature === "tense"
                            ? "张力刑"
                            : asp.deg === 0
                              ? "合相"
                              : "其他相位"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function MobileHousesTabPanel({
  housesList,
  planetsList,
}: {
  housesList: MobileHouseRow[];
  planetsList: MobilePlanetRow[];
}) {
  return (
    <div className="deck-panel-houses">
      {housesList.length === 0 ? (
        <div className="deck-empty-tip">当前盘未提供宫位数据</div>
      ) : (
        <div className="houses-grid-cards">
          {housesList.map((h, index) => (
            <div key={h.houseNum ?? `unknown-${index}`} className="house-card">
              <div className="house-card-header">
                <span className="house-number-badge">
                  {h.houseNum === null ? "宫头" : `Cusp ${h.houseNum}`}
                </span>
                <span className="house-zh-title">{h.nameZh}</span>
              </div>
              <div className="house-cusp-info">
                {h.signId && <ZodiacGlyph sign={h.signId} className="sign-glyph" style={{ color: h.signColor }} />}
                <span>{h.signZh ?? "宫头星座未提供"}</span>
                <strong>{h.cuspText ?? "度数未提供"}</strong>
              </div>
              <div className="house-occupants-list">
                {h.occupants.length === 0 ? (
                  <span className="empty-occupant">当前数据无落宫星体</span>
                ) : (
                  h.occupants.map((occ) => (
                    <span key={occ.id} className="occupant-pill" title={`${occ.zh} ${occ.deg}°`}>
                      <span className="occ-glyph">
                        <PlanetIcon planet={occ.id} size={13} fallback={occ.glyph} />
                      </span>
                      <span className="occ-name">{occ.zh}</span>
                    </span>
                  ))
                )}
                {planetsList.length === 0 ? (
                  <span className="empty-occupant">星体落宫未提供</span>
                ) : (
                  planetsList.some((p) => p.house === null) && (
                    <span className="empty-occupant">部分星体落宫未提供</span>
                  )
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function MobileElementsTabPanel({ elementalBalance }: { elementalBalance: MobileElementalBalance }) {
  return (
    <div className="deck-panel-elements">
      <p className="planet-balance-note">
        按已提供的 {elementalBalance.includedCount}/9 项统计：太阳、月亮和上升各计 2 分，水星、金星、火星、木星、土星和天顶各计 1 分。
      </p>
      {elementalBalance.totalScore === 0 ? (
        <div className="deck-empty-tip">当前盘未提供可统计的星曜数据</div>
      ) : (
        <>
          <div className="balance-section">
            <h4>四大元素平衡 (Elements)</h4>
            <div className="element-bars-list">
              {(
                [
                  ["火象 (白羊/狮子/射手)", "fire", elementalBalance.firePct, elementalBalance.fireCount],
                  ["土象 (金牛/处女/摩羯)", "earth", elementalBalance.earthPct, elementalBalance.earthCount],
                  ["风象 (双子/天秤/水瓶)", "air", elementalBalance.airPct, elementalBalance.airCount],
                  ["水象 (巨蟹/天蝎/双鱼)", "water", elementalBalance.waterPct, elementalBalance.waterCount],
                ] as const
              ).map(([label, cls, pct, count]) => (
                <div key={cls} className="elem-bar-row">
                  <span className="elem-label">{label}</span>
                  <div className="progress-track">
                    <div className={`progress-fill ${cls}`} style={{ width: `${pct}%` }} />
                  </div>
                  <strong className="elem-stat">
                    {count}分 ({pct}%)
                  </strong>
                </div>
              ))}
            </div>
          </div>

          <div className="balance-section">
            <h4>三大动力形态 (Modalities)</h4>
            <div className="element-bars-list">
              {(
                [
                  ["本位开创 (Cardinal)", "cardinal", elementalBalance.cardinalPct, elementalBalance.cardinalCount],
                  ["固定稳健 (Fixed)", "fixed", elementalBalance.fixedPct, elementalBalance.fixedCount],
                  ["变动适应 (Mutable)", "mutable", elementalBalance.mutablePct, elementalBalance.mutableCount],
                ] as const
              ).map(([label, cls, pct, count]) => (
                <div key={cls} className="elem-bar-row">
                  <span className="elem-label">{label}</span>
                  <div className="progress-track">
                    <div className={`progress-fill ${cls}`} style={{ width: `${pct}%` }} />
                  </div>
                  <strong className="elem-stat">
                    {count}分 ({pct}%)
                  </strong>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function MobileClassicalTabPanel({ classicalData }: { classicalData: MobileClassicalItem[] }) {
  return (
    <div className="deck-panel-classical">
      <div className="classical-patterns-list">
        {classicalData.map((item, idx) => (
          <SharedCard as="div" size="sm" key={idx} className={`${INFO_CARD} classical-card`}>
            <div className="classical-card-header">
              <span className="tag-badge">{item.tag}</span>
              <strong className="classical-title">{item.label}</strong>
            </div>
            <p className="classical-desc">{item.desc}</p>
          </SharedCard>
        ))}
      </div>
    </div>
  );
}
