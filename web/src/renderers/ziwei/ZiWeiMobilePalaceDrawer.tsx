import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "@/components/ui/dialog";
import "@/components/ui/responsive-dialog.css";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import {
  DI_ZI,
  NA_YIN_MAP,
  SI_HUA_COLORS,
  type ZiWeiHouseData,
} from "./ziweiConstants";
import { buildPalaceMinorStars } from "./ziweiStarDedupe";
import {
  ZiWeiStarInspectorCard,
  type SelectedZiWeiStar,
} from "./ZiWeiStarInspectorCard";

export interface ZiWeiMobilePalacePeekProps {
  currentHouse: ZiWeiHouseData;
  onOpen: () => void;
}

export const ZiWeiMobilePalacePeek: React.FC<ZiWeiMobilePalacePeekProps> = ({
  currentHouse,
  onOpen,
}) => (
  <div className="ziwei-mobile-palace-peek" data-liquid-glass="pill">
    <div className="ziwei-mobile-palace-peek-info">
      <div className="ziwei-mobile-palace-peek-title">
        <span>{currentHouse.name}</span>
        <span>{currentHouse.ganzi}</span>
        {currentHouse.isLife && <span className="tag-gold">命宫</span>}
        {currentHouse.isBody && <span className="tag-cyan">身宫</span>}
      </div>
      <div className="ziwei-mobile-palace-peek-stars">
        {(currentHouse.starsMain || [])
          .map((s) => `${s.name}${s.starlight || ""}`)
          .join(" · ") || "空宫（可参对宫）"}
      </div>
    </div>
    <button
      type="button"
      className="ziwei-mobile-palace-peek-btn"
      onClick={onOpen}
    >
      整宫详情
    </button>
  </div>
);

export interface ZiWeiMobilePalaceDrawerProps {
  open: boolean;
  onClose: () => void;
  currentHouse?: ZiWeiHouseData;
  selectedZi: number;
  onSelectZi: (ziIdx: number) => void;
  houseByZi: Map<number, ZiWeiHouseData>;
  sangheDuiGong: { dui: number; san1: number; san2: number };
  getStarHuaBadges: (
    starName: string,
    houseGanzi: string,
  ) => { type: string; isSelf?: boolean }[];
  onSelectStar?: (star: SelectedZiWeiStar) => void;
  onAskAi?: (prompt: string) => void;
  viewMode?: "plain" | "pro";
}

export const ZiWeiMobilePalaceDrawer: React.FC<ZiWeiMobilePalaceDrawerProps> = ({
  open,
  onClose,
  currentHouse,
  selectedZi,
  onSelectZi,
  houseByZi,
  sangheDuiGong,
  getStarHuaBadges,
  onSelectStar,
  onAskAi,
  viewMode = "pro",
}) => {
  const [inspectedStar, setInspectedStar] = useState<SelectedZiWeiStar | null>(null);

  useEffect(() => {
    setInspectedStar(null);
  }, [open, selectedZi, currentHouse?.ganzi]);

  const handleInspectStar = (
    star: { name: string; starlight?: string },
    systemTag: string,
    includeSihua: boolean,
  ) => {
    if (!currentHouse) return;
    const badges = includeSihua ? getStarHuaBadges(star.name, currentHouse.ganzi) : [];
    const payload: SelectedZiWeiStar = {
      starName: star.name,
      starlight: star.starlight,
      houseName: currentHouse.name,
      houseGanzi: currentHouse.ganzi,
      houseBranch: DI_ZI[selectedZi] || currentHouse.ganzi?.slice(-1) || "",
      ...(badges.length > 0 ? { sihuaBadges: badges } : {}),
      systemTag,
    };
    setInspectedStar(payload);
    onSelectStar?.(payload);
  };

  const renderHuaBadges = (starName: string, houseGanzi: string) =>
    getStarHuaBadges(starName, houseGanzi).map((b, bIdx) => (
      <span
        key={`b-${bIdx}`}
        className="sihua-badge"
        style={{
          background: SI_HUA_COLORS[b.type]?.bg,
          color: SI_HUA_COLORS[b.type]?.text,
        }}
      >
        {b.isSelf ? `自${b.type}` : b.type}
      </span>
    ));

  return (
    <Dialog
      open={open && Boolean(currentHouse)}
      modal={false}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogPortal>
        <DialogOverlay
          className="xy-responsive-dialog-backdrop"
          onClick={onClose}
        />
        <div className="xy-responsive-dialog-overlay" data-presentation="drawer">
          <DialogPopup
            className="xy-responsive-dialog-popup ziwei-mobile-palace-dialog"
            data-solid-glass="pane"
            data-presentation="drawer"
            data-glassy-float
          >
            <DialogTitle className="sr-only">
              {currentHouse ? `${currentHouse.name}（${currentHouse.ganzi}）整宫详情` : "整宫详情"}
            </DialogTitle>
            <div className="xy-responsive-dialog-handle" aria-hidden="true">
              <span />
            </div>
            <div className="xy-responsive-dialog-body ziwei-mobile-palace-body">
              {currentHouse
                ? (() => {
                    const minorStarsGroup = buildPalaceMinorStars({
                      existingStars: [
                        ...(currentHouse.starsMain || []),
                        ...(currentHouse.starsAssist || []),
                        ...(currentHouse.starsEvil || []),
                      ],
                      starsOthersGood: currentHouse.starsOthersGood,
                      starsOthersBad: currentHouse.starsOthersBad,
                      starsSmall: currentHouse.starsSmall,
                      showOthers: true,
                      showSmall: true,
                    });
                    const minorStars = [
                      ...minorStarsGroup.othersGood,
                      ...minorStarsGroup.othersBad,
                      ...minorStarsGroup.small,
                    ];
                    const mainNames =
                      (currentHouse.starsMain || [])
                        .map((s) => `${s.name}${s.starlight || ""}`)
                        .join("、") || "空宫";
                    const trineTargets: { label: string; zi: number }[] = [
                      { label: `本宫 · ${currentHouse.name}`, zi: selectedZi },
                      {
                        label: `对宫 · ${houseByZi.get(sangheDuiGong.dui)?.name || DI_ZI[sangheDuiGong.dui]}`,
                        zi: sangheDuiGong.dui,
                      },
                      {
                        label: `三合 · ${houseByZi.get(sangheDuiGong.san1)?.name || DI_ZI[sangheDuiGong.san1]}`,
                        zi: sangheDuiGong.san1,
                      },
                      {
                        label: `三合 · ${houseByZi.get(sangheDuiGong.san2)?.name || DI_ZI[sangheDuiGong.san2]}`,
                        zi: sangheDuiGong.san2,
                      },
                    ];
                    return (
                      <div className="ziwei-mobile-palace-card">
                        <div className="ziwei-mobile-palace-card-head">
                          <div className="ziwei-mobile-palace-card-title">
                            <strong className="ziwei-mobile-palace-title-text">
                              {currentHouse.name}
                            </strong>
                            <span className="badge-ganzi">{currentHouse.ganzi}</span>
                            {NA_YIN_MAP[currentHouse.ganzi] && (
                              <span className="badge-nayin">{NA_YIN_MAP[currentHouse.ganzi]}</span>
                            )}
                            {currentHouse.isLife && <span className="tag-gold">命宫</span>}
                            {currentHouse.isBody && <span className="tag-cyan">身宫</span>}
                            {Array.isArray(currentHouse.direction) && (
                              <span className="tag-cyan">
                                {currentHouse.direction[0]}~{currentHouse.direction[1]}岁
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            className="ziwei-mobile-palace-close xy-ios-close-orb"
                            aria-label="关闭整宫详情"
                            title="关闭整宫详情"
                            onClick={onClose}
                          >
                            <X size={16} aria-hidden="true" />
                          </button>
                        </div>

                        <div className="ziwei-mobile-palace-nav" role="group" aria-label="三方四正跳转">
                          {trineTargets.map((item) => (
                            <button
                              key={`${item.label}-${item.zi}`}
                              type="button"
                              className={`ziwei-mobile-palace-nav-btn ${item.zi === selectedZi ? "is-active" : ""}`}
                              onClick={() => onSelectZi(item.zi)}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>

                        {inspectedStar && (
                          <div className="ziwei-mobile-palace-inspector">
                            <ZiWeiStarInspectorCard
                              star={inspectedStar}
                              mode={viewMode}
                              onClose={() => setInspectedStar(null)}
                              onAskAi={onAskAi}
                            />
                          </div>
                        )}

                        <div className="ziwei-mobile-palace-section">
                          <span className="ziwei-mobile-palace-section-label">主星</span>
                          <div className="ziwei-mobile-palace-chips">
                            {(currentHouse.starsMain || []).length > 0 ? (
                              (currentHouse.starsMain || []).map((st, idx) => (
                                <button
                                  key={`m-${idx}`}
                                  type="button"
                                  className={`star-detail-chip main is-clickable${inspectedStar?.starName === st.name ? " is-selected" : ""}`}
                                  onClick={() => handleInspectStar(st, "十四正曜", true)}
                                >
                                  {st.name}
                                  {st.starlight ? `(${st.starlight})` : ""}
                                  {renderHuaBadges(st.name, currentHouse.ganzi)}
                                </button>
                              ))
                            ) : (
                              <span className="star-detail-chip small">本宫无正曜（借对宫参看）</span>
                            )}
                          </div>
                        </div>

                        {(currentHouse.starsAssist || []).length > 0 && (
                          <div className="ziwei-mobile-palace-section">
                            <span className="ziwei-mobile-palace-section-label">吉辅星</span>
                            <div className="ziwei-mobile-palace-chips">
                              {(currentHouse.starsAssist || []).map((st, idx) => (
                                <button
                                  key={`a-${idx}`}
                                  type="button"
                                  className={`star-detail-chip assist is-clickable${inspectedStar?.starName === st.name ? " is-selected" : ""}`}
                                  onClick={() => handleInspectStar(st, "六吉辅曜", true)}
                                >
                                  {st.name}
                                  {st.starlight ? `(${st.starlight})` : ""}
                                  {renderHuaBadges(st.name, currentHouse.ganzi)}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {(currentHouse.starsEvil || []).length > 0 && (
                          <div className="ziwei-mobile-palace-section">
                            <span className="ziwei-mobile-palace-section-label">六煞星</span>
                            <div className="ziwei-mobile-palace-chips">
                              {(currentHouse.starsEvil || []).map((st, idx) => (
                                <button
                                  key={`e-${idx}`}
                                  type="button"
                                  className={`star-detail-chip evil is-clickable${inspectedStar?.starName === st.name ? " is-selected" : ""}`}
                                  onClick={() => handleInspectStar(st, "六煞星", false)}
                                >
                                  {st.name}
                                  {st.starlight ? `(${st.starlight})` : ""}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {minorStars.length > 0 && (
                          <div className="ziwei-mobile-palace-section">
                            <span className="ziwei-mobile-palace-section-label">杂曜 / 十二神</span>
                            <div className="ziwei-mobile-palace-chips">
                              {minorStars.map((st, idx) => (
                                <button
                                  key={`s-${idx}`}
                                  type="button"
                                  className={`star-detail-chip small is-clickable${inspectedStar?.starName === st.name ? " is-selected" : ""}`}
                                  onClick={() => handleInspectStar(st, "杂曜", false)}
                                >
                                  {st.name}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="ziwei-mobile-palace-actions">
                          <div className="ziwei-mobile-palace-nav">
                            <button
                              type="button"
                              className="ziwei-mobile-palace-nav-btn"
                              aria-label="跳转上一宫"
                              onClick={() => onSelectZi((selectedZi + 11) % 12)}
                            >
                              ‹ 上一宫
                            </button>
                            <button
                              type="button"
                              className="ziwei-mobile-palace-nav-btn"
                              aria-label="跳转下一宫"
                              onClick={() => onSelectZi((selectedZi + 1) % 12)}
                            >
                              下一宫 ›
                            </button>
                          </div>
                          <button
                            type="button"
                            className="ziwei-mobile-palace-ask-btn"
                            onClick={() => {
                              onClose();
                              dispatchOracleAsk({
                                label: `紫微 · ${currentHouse.name}（${currentHouse.ganzi}）`,
                                prompt: `请深度解读紫微斗数中的「${currentHouse.name}（${currentHouse.ganzi}）」：主星为 ${mainNames}。请结合三方四正与宫干四化飞星，解析此宫的格局层次与现实建议。`,
                                technique: "ziwei",
                                anchor: currentHouse.name,
                              });
                            }}
                          >
                            ✦ 追问此宫
                          </button>
                        </div>
                      </div>
                    );
                  })()
                : null}
            </div>
          </DialogPopup>
        </div>
      </DialogPortal>
    </Dialog>
  );
};
