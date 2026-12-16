import { Compass, Sparkles } from "lucide-react";
import React from "react";
import {
  DI_ZI,
  type ZiWeiHouseData,
  type ZiWeiPattern,
  type ZiWeiStar,
} from "./ziweiConstants";
import type { SelectedZiWeiStar } from "./ZiWeiStarInspectorCard";

export interface QuickPalacePillItem {
  id: string;
  topic: string;
  shortTitle: string;
  palaceNames: string[];
  zi: number;
  displayShort: string;
}

export interface TrinePalaceSummary {
  role: string;
  zi: number;
  name: string;
  ganzi: string;
  starsMain: ZiWeiStar[];
}

export interface ZiWeiPlainTrineTabProps {
  quickPalacePills: QuickPalacePillItem[];
  selectedZi: number;
  onSelectZi: (ziIdx: number) => void;
  currentHouse?: ZiWeiHouseData;
  currentPalaceName: string;
  currentGuide: { domain: string; focus: string; questionHint: string };
  trinePalaces: TrinePalaceSummary[];
  patterns: ZiWeiPattern[];
  luckContextText: string;
  onSelectStar: (star: SelectedZiWeiStar | null) => void;
  onAskAi: (prompt: string) => void;
}

export const ZiWeiPlainTrineTab: React.FC<ZiWeiPlainTrineTabProps> = ({
  quickPalacePills,
  selectedZi,
  onSelectZi,
  currentHouse,
  currentPalaceName,
  currentGuide,
  trinePalaces,
  patterns,
  luckContextText,
  onSelectStar,
  onAskAi,
}) => {
  return (
    <>
      {/* 6 大高频生活议题宫位速选条 */}
      {quickPalacePills.length > 0 && (
        <section className="ziwei-plain-section">
          <div className="ziwei-plain-section-head">
            <h5 className="ziwei-plain-section-title">高频宫位速查</h5>
            <span className="ziwei-plain-section-tip">点选自动高亮盘面三方四正</span>
          </div>
          <div
            className="ziwei-plain-topic-strip"
            role="group"
            aria-label="高频宫位速查"
            data-testid="ziwei-plain-topic-pills"
          >
            {quickPalacePills.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`ziwei-plain-topic-pill ${selectedZi === item.zi ? "is-active" : ""}`}
                aria-pressed={selectedZi === item.zi}
                onClick={() => onSelectZi(item.zi)}
              >
                <span className="topic">{item.topic}</span>
                <span className="pal">{item.displayShort}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <article className="ziwei-plain-palace-card">
        <div className="ziwei-plain-palace-head">
          <div>
            <span className="ziwei-plain-badge">当前聚焦宫位</span>
            <h4 className="ziwei-plain-palace-title">
              {currentPalaceName}
              <small>{currentHouse?.ganzi}</small>
            </h4>
          </div>
          <span className="ziwei-plain-palace-domain">{currentGuide.domain}</span>
        </div>
        <p className="ziwei-plain-palace-desc">{currentGuide.focus}</p>
        <p className="ziwei-plain-palace-hint">
          <Compass size={13} aria-hidden="true" />
          {currentGuide.questionHint}
        </p>

        {/* 本宫主星快点 + 一键问 AI */}
        <div className="ziwei-plain-focus-foot">
          <div className="ziwei-plain-focus-stars">
            {(currentHouse?.starsMain || []).length > 0 ? (
              currentHouse!.starsMain!.map((st, idx) => (
                <button
                  key={`${st.name}-${idx}`}
                  type="button"
                  className="ziwei-plain-star-pill"
                  onClick={() =>
                    onSelectStar({
                      starName: st.name,
                      starlight: st.starlight,
                      houseName: currentPalaceName,
                      houseGanzi: currentHouse?.ganzi || "",
                      houseBranch: DI_ZI[selectedZi],
                    })
                  }
                >
                  <strong>{st.name}</strong>
                  {st.starlight && <span>{st.starlight}</span>}
                </button>
              ))
            ) : (
              <span className="ziwei-plain-empty-note">本宫无主星，参考对宫主星力量与三合辅曜</span>
            )}
          </div>
          <button
            type="button"
            className="ziwei-plain-mini-ai-btn"
            onClick={() =>
              onAskAi(
                `请用清晰晓畅的语言，结合我紫微命盘中的【${currentPalaceName}（${currentHouse?.ganzi || DI_ZI[selectedZi]}）】主星庙旺与三方四正会照${luckContextText}，为我做一份贴近现实、可落地的详细解读。`,
              )
            }
          >
            <Sparkles size={11} aria-hidden="true" />
            问 AI 此宫
          </button>
        </div>
      </article>

      <section className="ziwei-plain-section">
        <h5 className="ziwei-plain-section-title">三方四正联动（点击跳转宫位）</h5>
        <div className="ziwei-plain-trine-grid">
          {trinePalaces.map((p) => (
            <button
              key={`${p.role}-${p.zi}`}
              type="button"
              className={`ziwei-plain-trine-item ${p.zi === selectedZi ? "is-current" : ""}`}
              onClick={() => onSelectZi(p.zi)}
            >
              <div className="ziwei-plain-trine-top">
                <span className="role">{p.role}</span>
                <strong>{p.name}</strong>
                <small>{p.ganzi}</small>
              </div>
              <div className="ziwei-plain-trine-stars">
                {p.starsMain.length > 0
                  ? p.starsMain.map((s) => `${s.name}${s.starlight ? `(${s.starlight})` : ""}`).join("、")
                  : "借对宫星曜"}
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="ziwei-plain-section">
        <h5 className="ziwei-plain-section-title">
          本盘命中的经典格局（{patterns.length} 项）
        </h5>
        {patterns.length > 0 ? (
          <div className="ziwei-plain-pattern-list">
            {patterns.slice(0, 6).map((pat, idx) => (
              <div key={`${pat.name}-${idx}`} className="ziwei-plain-pattern-card is-static">
                <div className="ziwei-plain-pattern-head">
                  <strong>{pat.name}</strong>
                  {pat.category && <span className="cat">{pat.category}</span>}
                  <button
                    type="button"
                    className="ziwei-plain-pattern-ai-btn"
                    onClick={() =>
                      onAskAi(
                        `我的紫微命盘命中了「${pat.name}」格局${pat.duanyi ? `（典籍断语：${pat.duanyi}）` : ""}，请清晰阐释这个格局对我的实际优势与日常注意事项。`,
                      )
                    }
                  >
                    <Sparkles size={11} aria-hidden="true" />
                    解读
                  </button>
                </div>
                {pat.duanyi && <p className="duanyi">{pat.duanyi}</p>}
              </div>
            ))}
          </div>
        ) : (
          <p className="ziwei-plain-empty-note">
            本盘结构均衡，无单一极端特格，重在主星庙旺与大限行运配合。
          </p>
        )}
      </section>
    </>
  );
};
