import React from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getCardArtUrl, getCardSchoolVariant } from "./tarotData";
import type { SpreadPosition, TarotSchoolVariant, TarotStats } from "./tarotTypes";

export type LegacyTarotLensTab = "overview" | "positions" | "meanings" | "synthesis" | "contrast" | "oracle";

const LEGACY_TABS: readonly (readonly [LegacyTarotLensTab, string])[] = [
  ["overview", "总览"],
  ["positions", "牌位"],
  ["meanings", "牌义"],
  ["synthesis", "综合"],
  ["contrast", "对读"],
  ["oracle", "定局"],
];

export interface TarotLegacyLensStageProps {
  activeTab: LegacyTarotLensTab;
  setActiveTab: (tab: LegacyTarotLensTab) => void;
  stats: TarotStats;
  activeCardPos: SpreadPosition;
  activeSchoolVariant: Partial<TarotSchoolVariant>;
  school: string;
  spread: SpreadPosition[];
  tabsListRef: React.RefObject<HTMLDivElement | null>;
  tabFadeStart: boolean;
  tabFadeEnd: boolean;
}

export function TarotLegacyLensStage({
  activeTab,
  setActiveTab,
  stats,
  activeCardPos,
  activeSchoolVariant,
  school,
  spread,
  tabsListRef,
  tabFadeStart,
  tabFadeEnd,
}: TarotLegacyLensStageProps) {
  const variantNameZh = activeSchoolVariant.nameZh || activeCardPos.card?.nameZh || "";
  return (
    <Tabs
      unstyled
      render={<aside />}
      className="tarot-lens-stage"
      data-workbench-inspector="pane"
      aria-label="牌阵研算透镜"
      value={activeTab}
      onValueChange={(value) => setActiveTab(value as LegacyTarotLensTab)}
    >
      <TabsList
        ref={tabsListRef}
        unstyled
        fill
        variant="line"
        fadeStart={tabFadeStart}
        fadeEnd={tabFadeEnd}
        activateOnFocus
        className="tarot-lens-tabs"
        aria-label="透镜视角切换"
      >
        {LEGACY_TABS.map(([value, label]) => (
          <TabsTrigger
            unstyled
            key={value}
            value={value}
            className={`lens-tab-btn ${activeTab === value ? "active" : ""}`}
          >
            {label}
          </TabsTrigger>
        ))}
      </TabsList>

      {LEGACY_TABS.map(([value]) => (
        <TabsContent unstyled key={value} value={value} keepMounted className="tarot-lens-content">
          {value === activeTab && (
            <>
              {activeTab === "overview" && (
                <div className="lens-pane overview-pane">
                  <div className="overview-hero-card">
                    <div className="hero-eyebrow">✦ 牌阵直断核心势能</div>
                    <h4 className="hero-title">
                      主导元素:{stats.dominantElement} · {stats.majorPercent}% 大阿尔卡纳主线
                    </h4>
                    <p className="hero-desc">
                      以理智清晰的思维界限开启，当下虽陷入暂时性抉择僵局，但终将迎来重大觉醒与神圣清算。
                    </p>
                  </div>

                  <div className="overview-stats-grid">
                    <div className="stat-card">
                      <span className="stat-label">大阿尔卡纳</span>
                      <strong className="stat-val">{stats.major} 张 ({stats.majorPercent}%)</strong>
                    </div>
                    <div className="stat-card">
                      <span className="stat-label">宫廷牌</span>
                      <strong className="stat-val">{stats.court} 张</strong>
                    </div>
                    <div className="stat-card">
                      <span className="stat-label">正位 / 逆位</span>
                      <strong className="stat-val">{stats.upright} 正 / {stats.reversed} 逆</strong>
                    </div>
                    <div className="stat-card">
                      <span className="stat-label">阴阳极性</span>
                      <strong className="stat-val">阳 {stats.yang} / 阴 {stats.yin}</strong>
                    </div>
                  </div>

                  <div className="overview-elements-bar">
                    <div className="elem-chip fire">火 {stats.fire} (权杖)</div>
                    <div className="elem-chip water">水 {stats.water} (圣杯)</div>
                    <div className="elem-chip air">风 {stats.air} (宝剑)</div>
                    <div className="elem-chip earth">土 {stats.earth} (星币)</div>
                  </div>
                  <div className="elem-summary-note">
                    主导：{stats.dominantElement} · 警示：{stats.lackingText}
                  </div>
                </div>
              )}

              {activeTab === "positions" && (
                <div className="lens-pane positions-pane">
                  <h5 className="lens-sub-title">牌位象征与时空流转</h5>
                  <div className="active-pos-card">
                    <span className="pos-badge">{activeCardPos.positionLabel}</span>
                    {getCardArtUrl(activeCardPos.card, school) && (
                      <div className="lens-card-art-preview">
                        <img
                          src={getCardArtUrl(activeCardPos.card, school)!}
                          alt={variantNameZh}
                          className={`lens-thumb-img ${activeCardPos.isReversed ? "is-reversed" : ""}`}
                          loading="lazy"
                        />
                      </div>
                    )}
                    <h4>
                      {variantNameZh} ({activeCardPos.isReversed ? "逆位" : "正位"})
                    </h4>
                    <p className="pos-desc">
                      {activeCardPos.isReversed
                        ? activeCardPos.card.reversedReading
                        : activeCardPos.card.uprightReading}
                    </p>
                    <div className="pos-keywords-wrap">
                      {(activeCardPos.isReversed
                        ? activeCardPos.card.reversedKeywords
                        : activeCardPos.card.uprightKeywords
                      ).map((kw, i) => (
                        <span key={i} className="kw-tag">
                          {kw}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "meanings" && (
                <div className="lens-pane meanings-pane">
                  <h5 className="lens-sub-title">完整古典牌义与对应系统</h5>
                  <div className="meaning-detail-box">
                    {getCardArtUrl(activeCardPos.card, school) && (
                      <div className="lens-card-art-preview">
                        <img
                          src={getCardArtUrl(activeCardPos.card, school)!}
                          alt={variantNameZh}
                          className="lens-thumb-img"
                          loading="lazy"
                        />
                      </div>
                    )}
                    <div className="meaning-meta-row">
                      <span>
                        <strong>元素:</strong> {activeCardPos.card.element}
                      </span>
                      <span>
                        <strong>天象对应:</strong> {activeCardPos.card.astrologyCorrespond}
                      </span>
                    </div>
                    <div className="reading-block">
                      <h6>【正位释义】</h6>
                      <p>{activeCardPos.card.uprightReading}</p>
                      <div className="kw-line">{activeCardPos.card.uprightKeywords.join(" · ")}</div>
                    </div>
                    <div className="reading-block">
                      <h6>【逆位释义】</h6>
                      <p>{activeCardPos.card.reversedReading}</p>
                      <div className="kw-line">{activeCardPos.card.reversedKeywords.join(" · ")}</div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "synthesis" && (
                <div className="lens-pane synthesis-pane">
                  <h5 className="lens-sub-title">四大元素能量天平</h5>
                  <ul className="synthesis-points">
                    <li>
                      <strong>四大元素配比:</strong> 火({stats.fire})、水({stats.water})、风({stats.air})、土({stats.earth})。
                      {stats.dominantElement}能量占上风。
                    </li>
                    <li>
                      <strong>阴阳动力学:</strong> 阳性外显动力 {stats.yang}，阴性内蕴感受 {stats.yin}。
                      {stats.yang > stats.yin
                        ? "偏向主动开创、向外表达与理性突破。"
                        : stats.yin > stats.yang
                          ? "偏向内在沉淀、情感直觉与稳固防御。"
                          : "阴阳势能势均力敌，处于平衡调和态。"}
                    </li>
                    <li>
                      <strong>大阿尔卡纳比重 ({stats.majorPercent}%):</strong>{" "}
                      {stats.majorPercent >= 50
                        ? "受命运与大周期的不可抗力影响显著，具有重大人生里程碑性质。"
                        : "更多聚焦于当下的具体事务处理与微观心智交互。"}
                    </li>
                  </ul>
                </div>
              )}

              {activeTab === "contrast" && (
                <div className="lens-pane contrast-pane">
                  <h5 className="lens-sub-title">牌阵能量脉络对读</h5>
                  {spread.length >= 2 ? (
                    <>
                      <p>
                        <strong>
                          {spread[0]?.positionLabel} ➔ {spread[1]?.positionLabel}:
                        </strong>{" "}
                        从《{getCardSchoolVariant(spread[0].card, school).nameZh}》的经历与既有心智模式，流向当前《
                        {getCardSchoolVariant(spread[1].card, school).nameZh}》的现状焦点，表明在理性认知与现实抉择中存在深刻的心理承接。
                      </p>
                      {spread.length >= 3 && (
                        <p>
                          <strong>
                            {spread[1]?.positionLabel} ➔ {spread[2]?.positionLabel}:
                          </strong>{" "}
                          若能妥善化解当下《{getCardSchoolVariant(spread[1].card, school).nameZh}》的课题，势能将顺利导向《
                          {getCardSchoolVariant(spread[2].card, school).nameZh}》的觉醒与升华。
                        </p>
                      )}
                    </>
                  ) : (
                    <p>单张神谕模式，聚焦于核心意象的深度洞察与当下启示。</p>
                  )}
                </div>
              )}

              {activeTab === "oracle" && (
                <div className="lens-pane oracle-pane">
                  <h5 className="lens-sub-title">神谕定局与行动箴言</h5>
                  <blockquote className="oracle-quote">
                    “凡事皆有其时。倾听内在真理之利剑，莫在犹豫与回避中消磨心力；宇宙正吹响变革的号角，顺应天道召唤即可破局而生。”
                  </blockquote>
                  <div className="action-advice-list">
                    <div>✦ 保持思维的透明与界限清晰，拒绝模糊拖延。</div>
                    <div>✦ 直面两难抉择，摘下自我蒙蔽的眼罩。</div>
                    <div>✦ 拥抱即将到来的重大清算与升级契机。</div>
                  </div>
                </div>
              )}
            </>
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}
