import React from "react";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { perCharTextProps } from "../../locale/scriptMode.js";
import type { buildQimenOverviewSummary } from "../../platform/qimen/DunJiaBaGongRules";
import {
  BRANCH_WUXING,
  MEN_WUXING,
  SHORT_DOOR,
  SHORT_STAR,
  STAR_WUXING,
  WANGSHUAI_BY_MONTH,
} from "./qimenConstants";
import type { GlobalPattern, PalaceEvaluation } from "./qimenEvaluator";
import type { QimenGlobalAlert } from "./qimenGuide";
import { QiMenJianChuCard } from "./QiMenJianChu";
import { QiMenOverlayCards } from "./QiMenOverlay";
import type { QimenPanData } from "./qimenTypes";

export type QimenOverviewSummary = ReturnType<typeof buildQimenOverviewSummary>;

export interface QiMenProOverviewTabProps {
  pan?: QimenPanData;
  overviewSummary: QimenOverviewSummary;
  fushiYiGuaText?: string;
  juText: string;
  zfText: string;
  zsText: string;
  goodCount: number;
  xiongCount: number;
  listedPatterns: GlobalPattern[];
  globalAlerts: QimenGlobalAlert[];
  palaceEvaluations: PalaceEvaluation[];
  displayJiXing: string[];
  displayRuMu: string[];
  displayMenPo: string[];
  displayKongWang: string[];
  monthBranch: string;
  showInterpretations: boolean;
}

export const QiMenProOverviewTab: React.FC<QiMenProOverviewTabProps> = ({
  pan,
  overviewSummary,
  fushiYiGuaText,
  juText,
  zfText,
  zsText,
  goodCount,
  xiongCount,
  listedPatterns,
  globalAlerts,
  palaceEvaluations,
  displayJiXing,
  displayRuMu,
  displayMenPo,
  displayKongWang,
  monthBranch,
  showInterpretations,
}) => {
  const monthElem = BRANCH_WUXING[monthBranch];
  const wangShuaiMap = WANGSHUAI_BY_MONTH[monthElem] || {};

  return (
    <div className="qimen-pro-stack">
      {globalAlerts.length > 0 && (
        <div className="qimen-alert-strip">
          {globalAlerts.map((alert) => (
            <div key={alert.key} className={`qimen-alert-row is-${alert.tone}`}>
              <strong>{alert.label}</strong>
              <span>{alert.detail}</span>
            </div>
          ))}
        </div>
      )}

      <InspectorSection title="全局速览" description={juText}>
        <dl className="m-0">
          <KeyValueRow as="div" label="值符" value={zfText} />
          <KeyValueRow as="div" label="值使" value={zsText} />
          <KeyValueRow as="div" label="奇门演卦" value={fushiYiGuaText || "—"} />
        </dl>

        <div className="qimen-harms-row">
          <span className="qimen-lbl">六害</span>
          {displayJiXing.length > 0 && (
            <span className="qimen-harm-chip" data-qimen-mark="jixing">
              击刑: {displayJiXing.join("、")}
            </span>
          )}
          {displayRuMu.length > 0 && (
            <span className="qimen-harm-chip" data-qimen-mark="rumu">
              入墓: {displayRuMu.join("、")}
            </span>
          )}
          {displayMenPo.length > 0 && (
            <span className="qimen-harm-chip" data-qimen-mark="menpo">
              门迫: {displayMenPo.join("、")}
            </span>
          )}
          {displayKongWang.length > 0 && (
            <span className="qimen-harm-chip" data-qimen-mark="kongwang">
              空亡: {displayKongWang.join("、")}
            </span>
          )}
          {displayJiXing.length + displayRuMu.length + displayMenPo.length + displayKongWang.length === 0 && (
            <span className="qimen-harm-chip is-clean">六害：无（全局清和）</span>
          )}
        </div>

        <div className="qimen-patterns-summary">
          <span className="qimen-lbl">格局</span>
          <strong>
            吉 {goodCount} · 凶 {xiongCount}
          </strong>
          {overviewSummary?.sanQiDeshi && <span className="qimen-harm-chip is-clean">[三奇得使]</span>}
          {overviewSummary?.dun?.map((d, idx) => (
            <span key={`dun-${idx}`} className="qimen-harm-chip is-clean">
              [{d.name}]
            </span>
          ))}
        </div>
      </InspectorSection>

      <QiMenOverlayCards pan={pan} />
      <QiMenJianChuCard value={pan?.jianChu} />

      <InspectorSection title="全盘吉凶格鉴别">
        <div className="qimen-patterns-list">
          {listedPatterns.length > 0 ? (
            listedPatterns.map((pat) => (
              <div key={`${pat.type}-${pat.palace}-${pat.name}`} className={`qimen-pattern-card is-${pat.type}`}>
                <div className="qimen-pattern-head">
                  <span className={`qimen-pattern-badge is-${pat.type}`}>
                    {pat.type === "auspicious" ? "吉格" : "凶格"}
                  </span>
                  <strong>{pat.name}</strong>
                  <span className="qimen-pattern-palace">{pat.palace}宫</span>
                </div>
                {showInterpretations && <p className="qimen-pattern-desc">{pat.desc}</p>}
              </div>
            ))
          ) : (
            <p className="qimen-empty-note">
              全盘暂无强烈特殊吉凶成格（平局为主，重在星门宫相生相克与用神取舍）。
            </p>
          )}
        </div>
      </InspectorSection>

      <InspectorSection
        title="旺相休囚死"
        description={monthElem ? `月令 ${monthBranch}（${monthElem}令）` : "月令暂无数据"}
      >
        <div className="qimen-ws-grid">
          {palaceEvaluations
            .filter((e) => e.pKey !== "中")
            .map((e) => {
              const sElem = STAR_WUXING[SHORT_STAR[e.xing]];
              const mElem = MEN_WUXING[SHORT_DOOR[e.men]];
              const sState = wangShuaiMap[sElem] || "—";
              const mState = wangShuaiMap[mElem] || "—";
              return (
                <div key={e.pKey} className="qimen-ws-item">
                  <span className="qimen-ws-palace">{e.pm.name}</span>
                  <span>
                    星
                    <span {...perCharTextProps(e.xing, 1, SHORT_STAR[e.xing])}>{SHORT_STAR[e.xing]}</span>
                    <strong className={`qimen-ws-val is-${sState}`}>{sState}</strong>
                  </span>
                  <span>
                    门{SHORT_DOOR[e.men]}
                    <strong className={`qimen-ws-val is-${mState}`}>{mState}</strong>
                  </span>
                </div>
              );
            })}
        </div>
      </InspectorSection>
    </div>
  );
};
