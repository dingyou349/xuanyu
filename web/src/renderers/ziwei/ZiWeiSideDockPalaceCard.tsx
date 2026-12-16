import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import {
  DI_ZI,
  NA_YIN_MAP,
  SI_HUA_COLORS,
  SI_HUA_MAP,
  SI_HUA_NAMES,
  type ZiWeiHouseData,
} from "./ziweiConstants";
import type { SiHuaTable } from "./ziweiDisplayOverrides";
import { PALACE_PLAIN_GUIDE } from "./ziweiPlainGuide";
import { buildPalaceMinorStars } from "./ziweiStarDedupe";
import type { SelectedZiWeiStar } from "./ZiWeiStarInspectorCard";

export interface ZiWeiSideDockPalaceCardProps {
  currentHouse: ZiWeiHouseData;
  houseByZi: Map<number, ZiWeiHouseData>;
  sangheDuiGong: { dui: number; san1: number; san2: number };
  onSelectZi: (ziIdx: number) => void;
  getStarHuaBadges: (
    starName: string,
    houseGanzi: string,
  ) => { type: string; isSelf?: boolean }[];
  sihuaMap?: SiHuaTable;
  onSelectStar?: (star: SelectedZiWeiStar) => void;
}

export const ZiWeiSideDockPalaceCard: React.FC<ZiWeiSideDockPalaceCardProps> = ({
  currentHouse,
  houseByZi,
  sangheDuiGong,
  onSelectZi,
  getStarHuaBadges,
  sihuaMap,
  onSelectStar,
}) => {
  const dedupedMinor = buildPalaceMinorStars({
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
    maxOthersGood: 20,
    maxOthersBad: 20,
    maxSmall: 20,
  });

  const triggerStar = (
    starName: string,
    starlight?: string,
    systemTag?: string,
    mergedSystems?: string[],
  ) => {
    if (!onSelectStar) return;
    const badges = getStarHuaBadges(starName, currentHouse.ganzi);
    onSelectStar({
      starName,
      starlight,
      houseName: currentHouse.name,
      houseGanzi: currentHouse.ganzi,
      houseBranch: currentHouse.ganzi?.slice(-1) || "",
      sihuaBadges: badges,
      systemTag,
      mergedSystems,
    });
  };

  const palaceGan = currentHouse.ganzi?.charAt(0) || "";
  const activeTable = sihuaMap || SI_HUA_MAP;
  const flightRow = palaceGan ? activeTable[palaceGan] : undefined;
  const palaceFlights = flightRow
    ? flightRow.map((starName, idx) => {
        const hua = SI_HUA_NAMES[idx];
        let targetZi: number | null = null;
        let targetName = "";
        for (let z = 0; z < 12; z += 1) {
          const h = houseByZi.get(z);
          if (!h) continue;
          const stars = [...(h.starsMain || []), ...(h.starsAssist || [])];
          if (stars.some((st) => st?.name === starName)) {
            targetZi = z;
            targetName = h.name;
            break;
          }
        }
        return { hua, star: starName, targetZi, targetName };
      })
    : null;

  return (
    <div className="side-card palace-detail-card ziwei-pro-palace-card">
      <div className="ziwei-pro-palace-head">
        <div className="ziwei-pro-palace-head-top">
          <div className="detail-title-group">
            <h3>{currentHouse.name}</h3>
            <span className="badge-ganzi">{currentHouse.ganzi}</span>
            {NA_YIN_MAP[currentHouse.ganzi] && (
              <span className="badge-nayin">{NA_YIN_MAP[currentHouse.ganzi]}</span>
            )}
            {currentHouse.isLife && <span className="tag-gold">命宫</span>}
            {currentHouse.isBody && <span className="tag-cyan">身宫</span>}
          </div>

          <div className="ziwei-palace-stepper ziwei-pro-palace-stepper" role="group" aria-label="十二宫步进">
            {(
              [
                { label: "上一宫", text: "‹ 上一宫", delta: 11 },
                { label: "下一宫", text: "下一宫 ›", delta: 1 },
              ] as const
            ).map((step) => (
              <button
                key={step.label}
                type="button"
                className="ziwei-step-mini-btn"
                aria-label={step.label}
                onClick={() => {
                  const currentZi = DI_ZI.indexOf(currentHouse.ganzi?.slice(-1));
                  onSelectZi(((currentZi >= 0 ? currentZi : 0) + step.delta) % 12);
                }}
              >
                {step.text}
              </button>
            ))}
          </div>
        </div>

        {PALACE_PLAIN_GUIDE[currentHouse.name]?.domain && (
          <div className="ziwei-pro-palace-domain-row">
            <span className="ziwei-pro-palace-domain-text">
              司掌：{PALACE_PLAIN_GUIDE[currentHouse.name].domain}
            </span>
            <button
              type="button"
              className="ziwei-pro-ask-palace-btn"
              title="结合当前宫位主星与四化向灵枢问策"
              onClick={() => {
                const mainStars =
                  (currentHouse.starsMain || []).map((s) => `${s.name}${s.starlight || ""}`).join("、") || "空宫";
                dispatchOracleAsk({
                  label: `紫微 · ${currentHouse.name}（${currentHouse.ganzi}）`,
                  prompt: `请深度解读紫微斗数中的「${currentHouse.name}（${currentHouse.ganzi}）」：主星为 ${mainStars}。请结合三方四正与宫干四化飞星，解析此宫的格局层次与现实建议。`,
                  technique: "ziwei",
                  anchor: currentHouse.name,
                });
              }}
            >
              ✦ 追问此宫
            </button>
          </div>
        )}

        {/* 十二宫快捷索引微胶囊（一键跳转任意宫位） */}
        <div className="ziwei-pro-palace-quickstrip" role="group" aria-label="十二宫速切">
          {Array.from(houseByZi.entries()).map(([zIdx, h]) => {
            const isCur = h.ganzi === currentHouse.ganzi && h.name === currentHouse.name;
            const shortName = h.name.replace(/宫$/, "");
            return (
              <button
                key={`qpal-${zIdx}`}
                type="button"
                className={`ziwei-pro-qpal-chip ${isCur ? "is-active" : ""} ${h.isLife ? "is-life" : ""}`}
                aria-pressed={isCur}
                onClick={() => onSelectZi(zIdx)}
              >
                {shortName}
              </button>
            );
          })}
        </div>
      </div>

      {/* 星曜详表（点击任意星曜展开顶部读星卡） */}
      <div className="detail-stars-list">
        <div className="stars-category-section">
          <span className="cat-title">主星甲曜</span>
          <div className="cat-stars">
            {Array.isArray(currentHouse.starsMain) && currentHouse.starsMain.length > 0 ? (
              currentHouse.starsMain.map((s, idx) => {
                const badges = getStarHuaBadges(s.name, currentHouse.ganzi);
                const effectiveHua = s.sihua || (badges.length > 0 ? badges[0].type : undefined);
                const specText = [s.name, s.starlight, effectiveHua]
                  .filter((v) => typeof v === "string")
                  .join(" · ");
                return (
                  <button
                    key={idx}
                    type="button"
                    className="star-detail-chip main is-clickable"
                    onClick={() => triggerStar(s.name, s.starlight, "十四正曜")}
                  >
                    <span className="star-spec-text" style={{ fontWeight: 600 }}>
                      {specText}
                    </span>
                    {badges.map((b, bi) => (
                      <span
                        key={bi}
                        className="hua-tag"
                        style={{
                          backgroundColor: SI_HUA_COLORS[b.type]?.bg,
                          color: SI_HUA_COLORS[b.type]?.text,
                        }}
                      >
                        {b.type}
                      </span>
                    ))}
                  </button>
                );
              })
            ) : (
              <span className="empty-stars-text">空宫 (无甲级主星)</span>
            )}
          </div>
        </div>

        <div className="stars-category-section">
          <span className="cat-title">六吉与辅曜</span>
          <div className="cat-stars">
            {Array.isArray(currentHouse.starsAssist) && currentHouse.starsAssist.length > 0 ? (
              currentHouse.starsAssist.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="star-detail-chip assist is-clickable"
                  onClick={() => triggerStar(s.name, s.starlight, "六吉辅曜")}
                >
                  {s.name}
                </button>
              ))
            ) : (
              <span className="empty-stars-text">—</span>
            )}
          </div>
        </div>

        <div className="stars-category-section">
          <span className="cat-title">六煞与刑耗</span>
          <div className="cat-stars">
            {Array.isArray(currentHouse.starsEvil) && currentHouse.starsEvil.length > 0 ? (
              currentHouse.starsEvil.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="star-detail-chip evil is-clickable"
                  onClick={() => triggerStar(s.name, s.starlight, "六煞星")}
                >
                  {s.name}
                </button>
              ))
            ) : (
              <span className="empty-stars-text">无凶煞入度</span>
            )}
          </div>
        </div>

        {(
          [
            ["杂曜吉曜", "assist minor-good", dedupedMinor.othersGood],
            ["杂曜煞星", "minor-bad", dedupedMinor.othersBad],
            ["十二神煞", "small", dedupedMinor.small],
          ] as const
        ).map(([label, chipClass, list]) =>
          list.length > 0 ? (
            <div key={label} className="stars-category-section">
              <span className="cat-title">{label}</span>
              <div className="cat-stars">
                {list.map((s, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`star-detail-chip ${chipClass} is-clickable`}
                    onClick={() => triggerStar(s.name, s.starlight, s.systemTag, s.mergedSystems)}
                  >
                    {s.displayName}
                  </button>
                ))}
              </div>
            </div>
          ) : null,
        )}
      </div>

      {/* 宫干四化飞星落宫联动 */}
      {palaceFlights && (
        <div className="palace-sihua-flight-preview">
          <span className="preview-title">✦ {palaceGan}干四化飞星</span>
          <div className="flight-chips-row">
            {palaceFlights.map((fl) => (
              <button
                key={fl.hua}
                type="button"
                className="flight-dest-chip"
                disabled={fl.targetZi === null}
                onClick={() => {
                  if (fl.targetZi !== null) onSelectZi(fl.targetZi);
                }}
              >
                <span
                  className="flight-hua-dot"
                  style={{
                    backgroundColor: SI_HUA_COLORS[fl.hua]?.bg,
                    color: SI_HUA_COLORS[fl.hua]?.text,
                  }}
                >
                  {fl.hua}
                </span>
                <strong>{fl.star}</strong>
                <small>{fl.targetName || "—"}</small>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 三方四正对应宫位卡片 */}
      <div className="sanhe-duigong-preview">
        <span className="preview-title">✦ 三方四正拱照联动</span>
        <div className="preview-chips-row">
          <ShadcnButton
            unstyled
            type="button"
            className="aspect-chip dui"
            onClick={() => onSelectZi(sangheDuiGong.dui)}
          >
            <span className="rel">对冲</span>
            <strong>{houseByZi.get(sangheDuiGong.dui)?.name}</strong>
            <small>({DI_ZI[sangheDuiGong.dui]})</small>
          </ShadcnButton>
          <ShadcnButton
            unstyled
            type="button"
            className="aspect-chip san"
            onClick={() => onSelectZi(sangheDuiGong.san1)}
          >
            <span className="rel">三合一</span>
            <strong>{houseByZi.get(sangheDuiGong.san1)?.name}</strong>
            <small>({DI_ZI[sangheDuiGong.san1]})</small>
          </ShadcnButton>
          <ShadcnButton
            unstyled
            type="button"
            className="aspect-chip san"
            onClick={() => onSelectZi(sangheDuiGong.san2)}
          >
            <span className="rel">三合二</span>
            <strong>{houseByZi.get(sangheDuiGong.san2)?.name}</strong>
            <small>({DI_ZI[sangheDuiGong.san2]})</small>
          </ShadcnButton>
        </div>
      </div>
    </div>
  );
};
