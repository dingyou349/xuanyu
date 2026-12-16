import {
  ArrowRight,
  BookOpen,
  Briefcase,
  CalendarRange,
  ChevronDown,
  Coins,
  Compass,
  Heart,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import React, { useState } from "react";
import { DI_ZI, type ZiWeiHouseData } from "./ziweiConstants";
import {
  ZIWEI_MINI_GLOSSARY,
  ZIWEI_PLAIN_ASK_TOPICS,
  type PlainLuckHighlight,
  type PlainLuckOverview,
} from "./ziweiPlainGuide";

function renderTopicIcon(id: string) {
  switch (id) {
    case "career":
      return <Briefcase size={14} aria-hidden="true" />;
    case "wealth":
      return <Coins size={14} aria-hidden="true" />;
    case "relationship":
      return <Heart size={14} aria-hidden="true" />;
    case "annual":
      return <CalendarRange size={14} aria-hidden="true" />;
    case "palace_focus":
      return <Compass size={14} aria-hidden="true" />;
    default:
      return <Sparkles size={14} aria-hidden="true" />;
  }
}

export interface ZiWeiPlainFortuneTabProps {
  luckOverview: PlainLuckOverview;
  opportunityHighlights: PlainLuckHighlight[];
  cautionHighlights: PlainLuckHighlight[];
  onAlignToday: () => void;
  onOpenProLuck: () => void;
  onSelectZi: (ziIdx: number) => void;
}

export const ZiWeiPlainFortuneTab: React.FC<ZiWeiPlainFortuneTabProps> = ({
  luckOverview,
  opportunityHighlights,
  cautionHighlights,
  onAlignToday,
  onOpenProLuck,
  onSelectZi,
}) => {
  return (
    <>
      <article className={`ziwei-plain-luck-card ${!luckOverview.hasActiveLuck ? "is-idle-guide" : ""}`}>
        <div className="ziwei-plain-luck-head">
          <CalendarRange size={15} aria-hidden="true" />
          <strong>{luckOverview.daxianTitle}</strong>
        </div>
        <p className="ziwei-plain-luck-desc">{luckOverview.daxianDesc}</p>

        <div className="ziwei-plain-luck-divider" />

        <div className="ziwei-plain-luck-head is-annual">
          <strong>{luckOverview.liunianTitle}</strong>
        </div>
        <p className="ziwei-plain-luck-desc">{luckOverview.liunianDesc}</p>

        <div className="ziwei-plain-luck-actions">
          <button
            type="button"
            className="ziwei-plain-primary-btn"
            onClick={onAlignToday}
          >
            {luckOverview.hasActiveLuck ? "重新对齐今年流年" : "一键对齐今年流年"}
          </button>
          <button
            type="button"
            className="ziwei-plain-ghost-btn"
            onClick={onOpenProLuck}
          >
            查看完整五层运限
            <ArrowRight size={13} aria-hidden="true" />
          </button>
        </div>
      </article>

      {/* 顺势机会位 vs 稳妥留心位行动清单 */}
      {(
        [
          [
            "is-opportunity",
            "ziwei-plain-opportunity-list",
            <TrendingUp size={13} aria-hidden="true" />,
            "顺势机会位（禄 / 权 / 科）",
            "点选看盘面落宫",
            opportunityHighlights,
          ],
          [
            "is-caution",
            "ziwei-plain-caution-list",
            <ShieldAlert size={13} aria-hidden="true" />,
            "稳妥留心位（忌）",
            "提前守好节奏边界",
            cautionHighlights,
          ],
        ] as const
      ).map(([cls, testId, icon, heading, hint, list]) =>
        list.length > 0 ? (
          <section key={testId} className={`ziwei-plain-action-group ${cls}`} data-testid={testId}>
            <div className="ziwei-plain-action-head">
              {icon}
              <h5>{heading}</h5>
              <span>{hint}</span>
            </div>
            <div className="ziwei-plain-sihua-grid">
              {list.map((item, idx) => (
                <button
                  key={`${item.hua}-${item.star}-${idx}`}
                  type="button"
                  className={`ziwei-plain-sihua-card is-hua-${item.hua}`}
                  onClick={() => onSelectZi(item.ziIndex)}
                >
                  <div className="ziwei-plain-sihua-top">
                    <span className={`ziwei-hua-seal is-hua-${item.hua}`}>{item.hua}</span>
                    <strong className="ziwei-plain-sihua-star">{item.star}</strong>
                    <span className="ziwei-plain-sihua-palace">
                      {item.layer} · {item.palaceName}
                    </span>
                    <ArrowRight size={11} className="ziwei-plain-jump-arrow" aria-hidden="true" />
                  </div>
                  <p className="ziwei-plain-sihua-desc">{item.tip}</p>
                </button>
              ))}
            </div>
          </section>
        ) : null,
      )}
    </>
  );
};

export interface ZiWeiPlainAskTabProps {
  currentPalaceName: string;
  currentHouse?: ZiWeiHouseData;
  selectedZi: number;
  luckContextText: string;
  onAskAi: (prompt: string) => void;
}

export const ZiWeiPlainAskTab: React.FC<ZiWeiPlainAskTabProps> = ({
  currentPalaceName,
  currentHouse,
  selectedZi,
  luckContextText,
  onAskAi,
}) => {
  const [glossaryOpen, setGlossaryOpen] = useState(false);

  return (
    <>
      <p className="ziwei-plain-ask-intro">
        选一个你当下最关心的话题，系统会自动附带完整紫微命盘与当前聚焦运限交给 AI 深度解读：
      </p>
      <div className="ziwei-plain-ask-grid">
        {ZIWEI_PLAIN_ASK_TOPICS.map((topic) => (
          <button
            key={topic.id}
            type="button"
            className="ziwei-plain-ask-card"
            onClick={() =>
              onAskAi(
                topic.prompt({
                  palaceName: currentPalaceName,
                  ganzi: currentHouse?.ganzi || DI_ZI[selectedZi],
                  luckSummary: luckContextText,
                }),
              )
            }
          >
            <div className="ziwei-plain-ask-top">
              <span className="ziwei-plain-ask-icon">{renderTopicIcon(topic.id)}</span>
              <strong>{topic.title}</strong>
              <span className="tag">{topic.tag}</span>
            </div>
            <p className="desc">{topic.desc}</p>
            <span className="cta">
              <Sparkles size={12} aria-hidden="true" />
              一键问策
            </span>
          </button>
        ))}
      </div>

      {/* 1 分钟看懂紫微术语折叠词典 */}
      <section className="ziwei-plain-glossary" data-testid="ziwei-plain-glossary">
        <button
          type="button"
          className="ziwei-plain-glossary-toggle"
          aria-expanded={glossaryOpen}
          onClick={() => setGlossaryOpen((prev) => !prev)}
        >
          <span className="ziwei-plain-glossary-title">
            <BookOpen size={13} aria-hidden="true" />
            1 分钟看懂紫微术语（{ZIWEI_MINI_GLOSSARY.length} 条）
          </span>
          <ChevronDown size={14} aria-hidden="true" className={glossaryOpen ? "is-open" : ""} />
        </button>
        {glossaryOpen && (
          <div className="ziwei-plain-glossary-list">
            {ZIWEI_MINI_GLOSSARY.map((item) => (
              <div key={item.term} className="ziwei-plain-glossary-item">
                <div className="ziwei-plain-glossary-head">
                  <strong>{item.term}</strong>
                  <span>{item.short}</span>
                </div>
                <p>{item.detail}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
};
