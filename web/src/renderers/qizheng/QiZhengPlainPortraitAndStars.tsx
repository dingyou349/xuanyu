import React from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import { TabsContent } from "@/components/ui/tabs";
import type { QizhengPatternResult } from "../../platform/qizheng/qizhengMoiraRules";
import type { buildGuolaoMoiraInfoFacts } from "./qizhengMoiraTables";
import {
  QIZHENG_PLANET_GUIDE,
  type FourRoleCard,
  type QiZhengSelectedTarget,
} from "./qizhengPlainGuide";

export interface PlainNatalPlanetItem {
  def: { id: string; label: string; fullName: string; type?: string };
  lon: number | null;
  displayDegree: number | null;
  coordinate?: string | null;
  zhi: string | null;
  dignity: string;
  motion: string;
  speed: number | null;
  mansion: string | null;
}

export interface QiZhengPlainPortraitTabProps {
  facts: ReturnType<typeof buildGuolaoMoiraInfoFacts>;
  lifeMasterDisplay: string;
  lifeSummaryText: string;
  lifeMasterGuide?: (typeof QIZHENG_PLANET_GUIDE)[string];
  bodyMasterGuide?: (typeof QIZHENG_PLANET_GUIDE)[string];
  bodyMasterChar: string;
  fourRoles: FourRoleCard[];
  transitYear: number;
  selectPlanetByLabel: (label: string) => void;
}

export const QiZhengPlainPortraitTab: React.FC<QiZhengPlainPortraitTabProps> = ({
  facts,
  lifeMasterDisplay,
  lifeSummaryText,
  lifeMasterGuide,
  bodyMasterGuide,
  bodyMasterChar,
  fourRoles,
  transitYear,
  selectPlanetByLabel,
}) => (
  <TabsContent value="portrait" className="qizheng-plain-pane">
    <article className="qizheng-plain-hero-card">
      <div className="qizheng-plain-hero-kicker">
        <span className="qizheng-plain-kicker-chip"><em>命宫</em><b>{facts.life?.zi ? `${facts.life.zi}宫` : "暂无数据"}</b></span>
        <span className="qizheng-plain-kicker-chip"><em>命主</em><b>{lifeMasterDisplay}</b></span>
        <span className="qizheng-plain-kicker-chip"><em>度主</em><b>{facts.lifeSuHost?.value || "暂无数据"}</b></span>
      </div>

      <div className="qizheng-plain-hero-banner">
        <div className="qizheng-plain-hero-main">
          {facts.lifeSuHost?.value && facts.lifeSuHost.value !== "暂无数据"
            ? `${facts.lifeSuHost.value} 立命`
            : lifeSummaryText}
        </div>
        {lifeMasterGuide && (
          <span className="qizheng-plain-kw-pill">{lifeMasterGuide.keyword}</span>
        )}
      </div>

      <h4 className="qizheng-plain-hero-title">
        {lifeMasterGuide
          ? `命主【${lifeMasterDisplay}】掌舵：${lifeMasterGuide.keyword}`
          : "点击左侧星盘任意星曜、宫位或二十八宿，即时查看星情与相位"}
      </h4>
      <p className="qizheng-plain-hero-sub">
        {lifeMasterGuide
          ? lifeMasterGuide.plain
          : "七政四余以命宫主星为体、命度宿主为根、恩难仇用为纲，先抓核心主星再看行运节奏。"}
      </p>

      {bodyMasterGuide && (
        <div className="qizheng-plain-meta-foot">
          身主 <strong>{facts.masters.bodyMaster || bodyMasterChar}</strong>：{bodyMasterGuide.keyword}
        </div>
      )}
    </article>

    {fourRoles.length > 0 && (
      <section className="qizheng-plain-section">
        <div className="qizheng-plain-section-head">
          <h5 className="qizheng-plain-section-title">恩难仇用 · 四大星曜角色罗盘</h5>
          <span className="qizheng-plain-section-tip">点卡片直选圆盘星曜</span>
        </div>
        <div className="qizheng-plain-compass-grid" data-testid="qizheng-four-roles-compass">
          {fourRoles.map((card) => (
            <button
              key={card.roleKey}
              type="button"
              className={`qizheng-plain-compass-card is-role-${card.roleKey}`}
              onClick={() => selectPlanetByLabel(card.planetLabel)}
            >
              <div className="qizheng-plain-compass-top">
                <span className={`qizheng-role-seal is-role-${card.roleKey}`}>{card.badge}</span>
                <div className="qizheng-plain-compass-id">
                  <strong>{card.planetFullName}</strong>
                  <small>{card.tone}</small>
                </div>
              </div>
              <div className="qizheng-plain-compass-loc">
                <span>{card.branch ? `落 ${card.branch}宫` : "星曜位置"}</span>
                <ArrowRight size={11} aria-hidden="true" />
              </div>
              <p className="qizheng-plain-compass-desc">{card.summary}</p>
            </button>
          ))}
        </div>
      </section>
    )}

    <section className="qizheng-plain-section">
      <div className="qizheng-plain-section-head">
        <h5 className="qizheng-plain-section-title">本命核心锚点</h5>
        <span className="qizheng-plain-section-tip">真太阳时与身命坐标</span>
      </div>
      <div className="qizheng-plain-anchor-grid">
        <div className="qizheng-plain-anchor-item">
          <span>命度坐标</span>
          <strong>{lifeSummaryText}</strong>
        </div>
        <div className="qizheng-plain-anchor-item">
          <span>身度坐标</span>
          <strong>
            {facts.self ? `${facts.self.signName} ${facts.self.degreeText}`.trim() : "暂无数据"}
          </strong>
        </div>
        <div className="qizheng-plain-anchor-item">
          <span>生年四柱</span>
          <strong>{facts.pillars.length ? facts.pillars.join(" ") : "暂无数据"}</strong>
        </div>
        <div className="qizheng-plain-anchor-item">
          <span>当前流年</span>
          <strong>
            {facts.transitYearText ? `${facts.transitYearText} · ` : ""}
            {transitYear}年{facts.age !== null ? ` (${facts.age}岁)` : ""}
          </strong>
        </div>
      </div>
    </section>
  </TabsContent>
);

export interface QiZhengPlainStarsTabProps {
  quickPalacePills: Array<{
    id: string;
    topic: string;
    shortTitle: string;
    branch: string;
    houseName: string;
    houseNumber: string;
    branchLord: string;
  }>;
  coreElevenPlanets: PlainNatalPlanetItem[];
  patternHits: QizhengPatternResult["hits"];
  selectedTarget: QiZhengSelectedTarget | null;
  onSelectTarget: (target: QiZhengSelectedTarget | null) => void;
  selectPlanetByLabel: (label: string) => void;
  onAskAi: (prompt: string) => void;
}

export const QiZhengPlainStarsTab: React.FC<QiZhengPlainStarsTabProps> = ({
  quickPalacePills,
  coreElevenPlanets,
  patternHits,
  selectedTarget,
  onSelectTarget,
  selectPlanetByLabel,
  onAskAi,
}) => (
  <TabsContent value="stars" className="qizheng-plain-pane">
    {quickPalacePills.length > 0 && (
      <section className="qizheng-plain-section">
        <div className="qizheng-plain-section-head">
          <h5 className="qizheng-plain-section-title">高频宫位速查</h5>
          <span className="qizheng-plain-section-tip">点击直选盘面宫位并看解读</span>
        </div>
        <div className="qizheng-plain-topic-strip" role="group" aria-label="七政高频宫位速查" data-testid="qizheng-plain-topic-pills">
          {quickPalacePills.map((item) => {
            const active = selectedTarget?.kind === "palace" && selectedTarget.branch === item.branch;
            return (
              <button
                key={item.id}
                type="button"
                className={`qizheng-plain-topic-pill ${active ? "is-active" : ""}`}
                aria-pressed={active}
                onClick={() =>
                  onSelectTarget({
                    kind: "palace",
                    branch: item.branch,
                    houseName: item.houseName,
                    houseNumber: item.houseNumber,
                    branchLord: item.branchLord,
                  })
                }
              >
                <span className="topic">{item.topic}</span>
                <span className="pal">{item.shortTitle}</span>
              </button>
            );
          })}
        </div>
      </section>
    )}

    <section className="qizheng-plain-section">
      <div className="qizheng-plain-section-head">
        <h5 className="qizheng-plain-section-title">七政四余十一曜落点</h5>
        <span className="qizheng-plain-section-tip">点击星曜联动圆盘相位</span>
      </div>
      <div className="qizheng-plain-star-grid">
        {coreElevenPlanets.map((p) => {
          const guide = QIZHENG_PLANET_GUIDE[p.def.label];
          const active = selectedTarget?.kind === "planet" && !selectedTarget.isTransit && selectedTarget.id === p.def.id;
          return (
            <button
              key={p.def.id}
              type="button"
              className={`qizheng-plain-star-card ${active ? "is-active" : ""}`}
              onClick={() => selectPlanetByLabel(p.def.label)}
            >
              <div className="qizheng-plain-star-top">
                <strong>{p.def.fullName}</strong>
                {p.dignity && <span className="tag is-dignity">{p.dignity}</span>}
                {p.motion && p.motion !== "顺" && <span className="tag">{p.motion}</span>}
                <span className="loc">{p.zhi ? `${p.zhi}宫` : "暂无数据"}</span>
              </div>
              <div className="qizheng-plain-star-sub">
                <span>{p.mansion || "宿度暂无数据"}</span>
                {guide && <small>{guide.keyword}</small>}
              </div>
            </button>
          );
        })}
      </div>
    </section>

    <section className="qizheng-plain-section">
      <h5 className="qizheng-plain-section-title">本盘命中的政余格局（{patternHits.length} 项）</h5>
      {patternHits.length > 0 ? (
        <div className="qizheng-plain-pattern-list">
          {patternHits.slice(0, 8).map((hit) => (
            <div key={hit.id} className={`qizheng-plain-pattern-card is-${hit.level}`}>
              <div className="qizheng-plain-pattern-head">
                <span className={`qizheng-level-pill is-${hit.level}`}>
                  {hit.level === "good" ? "喜格" : hit.level === "bad" ? "忌格" : "中性"}
                </span>
                <strong>{hit.name}</strong>
                <button
                  type="button"
                  className="qizheng-plain-mini-ai-btn"
                  onClick={() =>
                    onAskAi(
                      `我的七政四余命盘命中了「${hit.name}」（${hit.detail}），请清晰解读这个格局在现实生活中的表现、优势与注意事项。`,
                    )
                  }
                >
                  <Sparkles size={11} aria-hidden="true" />
                  解读
                </button>
              </div>
              <p className="qizheng-plain-pattern-desc">{hit.detail}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="qizheng-plain-empty-note">
          本盘结构较为平稳，未触发极端单一特格，可重点结合命主、恩星与当前大限行运综合参看。
        </p>
      )}
    </section>
  </TabsContent>
);
