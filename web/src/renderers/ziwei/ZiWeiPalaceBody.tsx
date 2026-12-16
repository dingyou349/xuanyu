import React from "react";
import { DI_ZI, NA_YIN_MAP, SI_HUA_COLORS, type ZiWeiHouseData, type ZiWeiStar } from "./ziweiConstants";
import { buildPalaceMinorStars } from "./ziweiStarDedupe";
import type { ZiWeiBorrowedStar, ZiWeiStarHoverProps } from "./ziweiTypes";

const PALACE_SHORT_NAMES = [
  "命", "兄", "夫", "子", "财", "疾",
  "迁", "友", "官", "田", "福", "父",
];

function brightnessTone(light?: string): "bright" | "dim" | "neutral" {
  if (!light) return "neutral";
  if (light === "庙" || light === "旺") return "bright";
  if (light === "陷") return "dim";
  return "neutral";
}

export interface ZiWeiPalaceBodyProps {
  house: ZiWeiHouseData;
  ziIdx: number;
  houseLabel: string;
  isSelected: boolean;
  selectedLimitIdx: number | null;
  birthYearGan: string;
  plainMode: boolean;
  showOthers: boolean;
  showSmall: boolean;
  showStarLight: boolean;
  showLaiyin: boolean;
  showBodyPalace: boolean;
  sixEvilBlack: boolean;
  showYearAges: boolean;
  showXiaoxianAges: boolean;
  luckLabelLayers: { key: string; prefix: string; mingIndex: number }[];
  activeLuckSihua: { star: string; hua: string; houseIndex: number }[];
  overlayMarks?: { text: string; color: string; slot: number }[];
  borrowed?: ZiWeiBorrowedStar[];
  palaceFlights: { hua: string; star: string; isSelf: boolean }[];
  flightSourceGan: string;
  flightSourceName: string;
  flightStarKeys: Set<string>;
  visibleHuaBadges: (
    starName: string,
    houseGanzi: string,
    isLifeHouse: boolean,
    isSelectedHouse: boolean,
  ) => { type: string; isSelf?: boolean }[];
  dayHuaOf: (starName: string) => string | null;
  starLightOf: (star: { name: string; starlight?: string }, ziIdx: number) => string | undefined;
  getStarHoverProps: (
    starName: string,
    starlight?: string,
    houseName?: string,
    houseGanzi?: string,
    houseBranch?: string,
    sihuaBadges?: { type: string; isSelf?: boolean }[],
    luckHua?: { hua: string },
    extra?: { ziIdx?: number; systemTag?: string; mergedSystems?: string[] },
  ) => ZiWeiStarHoverProps;
}

/**
 * 紫微单宫格精致横排三阶星曜主体（全模式统一）：
 * - Layer 1 主星行（十四正曜 + 同行庙旺 + 同行四化微印）
 * - Layer 2 辅煞行（六吉六煞齐整横排 + 同行四化）
 * - Layer 3 杂曜与十二神次层（专业模式，发丝线区隔）
 * - 底栏精炼去重（干支·纳音 | 宫名含命印 / 大限岁数·长生）
 */
export const ZiWeiPalaceBody: React.FC<ZiWeiPalaceBodyProps> = ({
  house: h,
  ziIdx,
  houseLabel,
  isSelected,
  selectedLimitIdx,
  birthYearGan,
  plainMode,
  showOthers,
  showSmall,
  showStarLight,
  showLaiyin,
  showBodyPalace,
  sixEvilBlack,
  showYearAges,
  showXiaoxianAges,
  luckLabelLayers,
  activeLuckSihua,
  overlayMarks,
  borrowed,
  palaceFlights,
  flightSourceGan,
  flightSourceName,
  flightStarKeys,
  visibleHuaBadges,
  dayHuaOf,
  starLightOf,
  getStarHoverProps,
}) => {
  const nayin = NA_YIN_MAP[h.ganzi] || "";
  const isLaiYing = h.ganzi?.charAt(0) === birthYearGan && ziIdx !== 0 && ziIdx !== 1;

  const dynamicRoles: { tag: string; key: string }[] = [];
  if (luckLabelLayers.length > 0) {
    luckLabelLayers.forEach((layer) => {
      if (layer.key === "xiaoxian") return;
      const diff = (ziIdx - layer.mingIndex + 12) % 12;
      const shortRole = PALACE_SHORT_NAMES[diff];
      if (shortRole) dynamicRoles.push({ tag: `${layer.prefix}${shortRole}`, key: layer.key });
    });
  }

  const effectiveShowOthers = !plainMode && showOthers;
  const effectiveShowSmall = !plainMode && showSmall;
  const minorStars = buildPalaceMinorStars({
    existingStars: [...(h.starsMain || []), ...(h.starsAssist || []), ...(h.starsEvil || [])],
    starsOthersGood: h.starsOthersGood,
    starsOthersBad: h.starsOthersBad,
    starsSmall: h.starsSmall,
    showOthers: effectiveShowOthers,
    showSmall: effectiveShowSmall,
    maxOthersGood: 3,
    maxOthersBad: 3,
    maxSmall: 4,
  });

  const renderStarItem = (
    star: ZiWeiStar,
    key: string,
    colClass: string,
    systemTag: string,
    withStarLight: boolean,
    withSihua: boolean,
    withSelfArrow: boolean,
  ) => {
    const badges = withSihua ? visibleHuaBadges(star.name, h.ganzi, Boolean(h.isLife), isSelected) : undefined;
    const dayHua = withSihua ? dayHuaOf(star.name) : undefined;
    const luckHua = withSihua
      ? activeLuckSihua.find((lh) => lh.star === star.name && lh.houseIndex === ziIdx)
      : undefined;
    const isFlightStar = !plainMode && withSihua && flightStarKeys.has(`${ziIdx}:${star.name}`);
    const light = starLightOf(star, ziIdx);
    const hasBadges = Boolean((badges && badges.length > 0) || dayHua || luckHua);

    return (
      <div
        key={key}
        className={`star-col ${colClass}${isFlightStar ? " is-flight-target-star" : ""}`}
        {...getStarHoverProps(
          star.name,
          light,
          h.name,
          h.ganzi,
          DI_ZI[ziIdx],
          badges,
          luckHua ? { hua: luckHua.hua } : undefined,
          { ziIdx, systemTag },
        )}
      >
        <span className="star-name">{star.name}</span>
        {withStarLight && showStarLight && light && (
          <span className="star-light" data-brightness-tone={brightnessTone(light)}>
            {light}
          </span>
        )}
        {hasBadges && (
          <span className="star-hua-inline">
            {badges?.map((b, bIdx) => (
              <span
                key={`b-${bIdx}`}
                className={`sihua-badge ${b.isSelf ? "self-sihua" : ""}`}
                data-hua-kind={b.isSelf ? "self" : "born"}
                data-hua-type={b.type}
                style={{ backgroundColor: SI_HUA_COLORS[b.type]?.bg, color: SI_HUA_COLORS[b.type]?.text }}
              >
                {b.type}
                {withSelfArrow && b.isSelf && <small className="self-arrow">↷</small>}
              </span>
            ))}
            {dayHua && (
              <span
                className="sihua-badge day-sihua"
                data-hua-kind="day"
                data-hua-type={dayHua}
                title={`日干化${dayHua}`}
                style={{ backgroundColor: SI_HUA_COLORS[dayHua]?.bg, color: SI_HUA_COLORS[dayHua]?.text }}
              >
                {dayHua}
              </span>
            )}
            {luckHua && (
              <span
                className="sihua-badge luck-sihua"
                title={`运限化${luckHua.hua}`}
                style={{ backgroundColor: SI_HUA_COLORS[luckHua.hua]?.bg, color: SI_HUA_COLORS[luckHua.hua]?.text }}
              >
                运{luckHua.hua}
              </span>
            )}
          </span>
        )}
      </div>
    );
  };

  const hasMain = Array.isArray(h.starsMain) && h.starsMain.length > 0;
  const hasAssistOrEvil =
    (Array.isArray(h.starsAssist) && h.starsAssist.length > 0) ||
    (Array.isArray(h.starsEvil) && h.starsEvil.length > 0);
  const hasMinor =
    minorStars.othersGood.length > 0 || minorStars.othersBad.length > 0 || minorStars.small.length > 0;

  return (
    <>
      {/* 顶部锚点栏：左侧身宫/来因，右侧运限叠宫印与专业飞星入宫微标（不挤占杂曜区高度） */}
      <div className="cell-header-anchors">
        <div className="cell-top-badges">
          {showBodyPalace && h.isBody && <span className="badge-chip body-badge">身宫</span>}
          {!plainMode && showLaiyin && isLaiYing && <span className="badge-chip laiying-badge">来因</span>}
        </div>
        {(dynamicRoles.length > 0 || (!plainMode && palaceFlights.length > 0)) && (
          <div className="cell-luck-roles-strip">
            {dynamicRoles.map((dr, rIdx) => (
              <span key={rIdx} className={`luck-role-chip ${dr.key}`}>
                {dr.tag}
              </span>
            ))}
            {!plainMode &&
              palaceFlights.map((fl, fIdx) => (
                <span
                  key={`fl-${fIdx}`}
                  className="sihua-flight-chip"
                  data-hua-kind="flight"
                  data-hua-type={fl.hua}
                  title={`${flightSourceName}（${flightSourceGan}干）化${fl.hua}入${houseLabel} · ${fl.star}`}
                  style={{ borderColor: SI_HUA_COLORS[fl.hua]?.bg, color: SI_HUA_COLORS[fl.hua]?.bg }}
                >
                  {fl.isSelf ? `自${fl.hua}` : `飞${fl.hua}`}
                </span>
              ))}
          </div>
        )}
      </div>

      {/* 流派叠层角标（气数位 / 太岁入卦 / 活盘太极点） */}
      {overlayMarks && overlayMarks.length > 0 && (
        <div className="cell-overlay-tags">
          {overlayMarks
            .toSorted((a, b) => a.slot - b.slot)
            .map((mark, mIdx) => (
              <span
                key={`ov-${mIdx}`}
                className="overlay-corner-tag"
                style={{ color: mark.color, borderColor: mark.color }}
                title={mark.text}
              >
                {mark.text}
              </span>
            ))}
        </div>
      )}

      {/* 精致横排三阶星曜区 */}
      <div className="cell-stars-area">
        <div className="cell-stars-primary">
          {/* Layer 1: 十四正曜主星行 */}
          {(hasMain || (borrowed && borrowed.length > 0)) && (
            <div className="cell-stars-main-row">
              {hasMain &&
                h.starsMain!.map((star, sIdx) =>
                  renderStarItem(star, `m-${sIdx}`, "main-star", "十四正曜", true, true, true),
                )}
              {borrowed && borrowed.length > 0 && (
                <div className="cell-borrowed-stars">
                  借：{borrowed.map((s) => String(s.name || "").replace(/^副/, "")).join(" ")}
                </div>
              )}
            </div>
          )}

          {/* Layer 2: 六吉六煞辅煞行 */}
          {hasAssistOrEvil && (
            <div className="cell-stars-assist-row">
              {Array.isArray(h.starsAssist) &&
                h.starsAssist.map((star, sIdx) =>
                  renderStarItem(star, `a-${sIdx}`, "assist-star", "六吉辅曜", false, true, false),
                )}
              {Array.isArray(h.starsEvil) &&
                h.starsEvil.map((star, sIdx) =>
                  renderStarItem(
                    star,
                    `e-${sIdx}`,
                    `evil-star ${sixEvilBlack ? "six-evil-black" : ""}`,
                    "六煞星",
                    false,
                    false,
                    false,
                  ),
                )}
            </div>
          )}
        </div>

        {/* Layer 3: 杂曜与十二神次层（专业模式） */}
        {hasMinor && (
          <div className="cell-stars-secondary">
            {(
              [
                [minorStars.othersGood, "og", "small-star minor-good-star"],
                [minorStars.othersBad, "ob", "minor-bad-star"],
                [minorStars.small, "sm", "small-star"],
              ] as const
            ).flatMap(([list, prefix, cls]) =>
              list.map((star, sIdx) => (
                <div
                  key={`${prefix}-${sIdx}`}
                  className={`star-col ${cls}`}
                  {...getStarHoverProps(
                    star.name,
                    starLightOf({ name: star.name, starlight: star.starlight }, ziIdx),
                    h.name,
                    h.ganzi,
                    DI_ZI[ziIdx],
                    undefined,
                    undefined,
                    { ziIdx, systemTag: star.systemTag, mergedSystems: star.mergedSystems },
                  )}
                >
                  <span className="star-name">{star.displayName}</span>
                </div>
              )),
            )}
          </div>
        )}
      </div>

      {/* 精炼两行底栏：去重「×限」后缀与重复命宫角标 */}
      <div className="cell-bottom-bar is-two-row-bottom">
        <div className="cell-bottom-top">
          <div className="bottom-ganzi-inline" title={`纳音五行：${nayin}`}>
            <span className="ganzi-text">{h.ganzi}</span>
            {nayin && <small className="nayin-text">{nayin}</small>}
          </div>
          <span className="bottom-house-title">
            {h.isLife && (
              <span className="badge-chip life-badge" aria-hidden="true">
                命
              </span>
            )}
            <strong className="house-name">{houseLabel}</strong>
          </span>
        </div>

        {((showYearAges && Array.isArray(h.direction)) ||
          (!plainMode && showXiaoxianAges && Array.isArray(h.smallDirection) && h.smallDirection.length > 0) ||
          (effectiveShowSmall && h.phase) ||
          selectedLimitIdx !== null) && (
          <div className="cell-bottom-sub">
            <div className="bottom-ages-inline">
              {showYearAges && Array.isArray(h.direction) && (
                <span className="limit-range">
                  {h.direction[0]}~{h.direction[1]}
                </span>
              )}
              {!plainMode && showXiaoxianAges && Array.isArray(h.smallDirection) && h.smallDirection.length > 0 && (
                <small className="xiaoxian-age-tag" title={`小限岁数：${h.smallDirection.join("、")}岁`}>
                  {`${h.smallDirection.slice(0, 3).join("·")}岁`}
                </small>
              )}
              {selectedLimitIdx !== null && <small className="limit-year-tag">运限</small>}
            </div>
            {effectiveShowSmall && h.phase && (
              <small className="changsheng-tag" title="长生十二神">
                {h.phase}
              </small>
            )}
          </div>
        )}
      </div>
    </>
  );
};
