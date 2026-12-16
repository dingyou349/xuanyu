import React, { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { haptic } from "../../mobile/mobileHaptics";
import { TrigramIcon } from "../../components/shared/HexagramIcon";
import { perCharTextProps } from "../../locale/scriptMode.js";
import type { JianChuRing } from "@/platform/calendar/jianChu";
import { QiMenCellOverlay } from "./QiMenOverlay";
import { QiMenJianChuMark } from "./QiMenJianChu";
import type { PalaceEvaluation } from "./qimenEvaluator";
import type { QimenGlobalAlert, QimenTopicFocus } from "./qimenGuide";
import {
  DOOR_META,
  GAN_COLOR_MAP,
  MEN_WUXING,
  QIMEN_WU_HE,
  SHORT_DOOR,
  SHORT_GOD,
  SHORT_STAR,
  STAR_WUXING,
  qimenStemMark,
} from "./qimenConstants";

const WUXING_VAR: Record<string, string> = {
  木: "var(--horosa-bazi-wood)",
  火: "var(--horosa-bazi-fire)",
  土: "var(--horosa-bazi-earth)",
  金: "var(--horosa-bazi-metal)",
  水: "var(--horosa-bazi-water)",
};

/** 精致篆意矢量驿马标（取代割裂的 emoji 🐎） */
function YiMaSealIcon() {
  return (
    <span className="qimen-badge-yima" data-qimen-yima="" title="驿马：主走动、变迁、加速" aria-hidden="true">
      <svg className="size-3" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 12.5c1.5-1.5 3.5-2 6-2h3.5" />
        <path d="M10.5 7.5L13 10.5l-2.5 2.5" />
        <path d="M3.5 7.5c1-2.5 3-4 5.5-4 1.2 0 2 .5 2.5 1.2" />
      </svg>
      <span>马</span>
    </span>
  );
}

/** 精致空亡虚圈印记（取代难以察觉的角落蓝字） */
function KongWangSealIcon() {
  return (
    <span className="qimen-badge-kong" title="旬空：此宫气机暂虚，须待填实或冲实" aria-hidden="true">
      <svg className="size-2.5" viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1.4" strokeDasharray="2 1.5">
        <circle cx="6" cy="6" r="4.5" />
      </svg>
      <span>空</span>
    </span>
  );
}

export function JianChuFrame({ ring, children }: { ring?: JianChuRing | null; children: React.ReactNode }) {
  if (!ring) return <>{children}</>;
  const marks = (branches: string) =>
    Array.from(branches, (branch) => {
      const item = ring.byZhi[branch];
      return (
        item && (
          <span key={branch} className="qimen-jianchu-mark">
            <span>{branch}</span>
            <QiMenJianChuMark item={item} />
          </span>
        )
      );
    });
  return (
    <div className="qimen-jianchu-frame" aria-label="十二建星外环">
      <div className="qimen-jianchu-top">{marks("巳午未")}</div>
      <div className="qimen-jianchu-left">{marks("辰卯寅")}</div>
      <div className="qimen-jianchu-center">{children}</div>
      <div className="qimen-jianchu-right">{marks("申酉戌")}</div>
      <div className="qimen-jianchu-bottom">{marks("丑子亥")}</div>
    </div>
  );
}

export interface QiMenPalaceMatrixProps {
  palaceEvaluations: PalaceEvaluation[];
  selectedPalace: string;
  onSelectPalace: (pKey: string, trigger?: HTMLButtonElement) => void;
  viewMode: "plain" | "pro";
  glyphMode: "full" | "short";
  wuxingTint: boolean;
  showChangSheng: boolean;
  topicFocus: QimenTopicFocus;
  globalAlerts: QimenGlobalAlert[];
  juText: string;
  jiGongLabel?: string;
  jianChu?: JianChuRing | null;
}

export const QiMenPalaceMatrix: React.FC<QiMenPalaceMatrixProps> = ({
  palaceEvaluations,
  selectedPalace,
  onSelectPalace,
  viewMode,
  glyphMode,
  wuxingTint,
  showChangSheng,
  topicFocus,
  globalAlerts,
  juText,
  jiGongLabel = "寄坤二宫",
  jianChu,
}) => {
  const useShort = viewMode === "pro" && glyphMode === "short";
  const prevJuRef = useRef(juText);
  const [juPulseEpoch, setJuPulseEpoch] = useState(0);
  useEffect(() => {
    if (prevJuRef.current !== juText) {
      prevJuRef.current = juText;
      setJuPulseEpoch((n) => n + 1);
    }
  }, [juText]);

  return (
    <JianChuFrame ring={jianChu}>
      <div
        key={juPulseEpoch}
        className={`qimen-matrix${wuxingTint ? " is-wuxing" : ""}${useShort ? " is-short" : " is-full"}${
          topicFocus.active ? " is-topic-focused" : ""
        }${juPulseEpoch > 0 ? " is-ju-entering" : ""}`}
        data-ju-key={juText}
        role="grid"
        aria-label="奇门九宫方阵盘"
      >
        {palaceEvaluations.map((evalItem) => {
          const {
            pm,
            pKey,
            tian,
            di,
            men,
            xing,
            shen,
            isZF,
            isZS,
            isKong,
            isMa,
            jiXing,
            ruMu,
            menPo,
            tianChangSheng,
            diChangSheng,
            starWangShuai,
            doorWangShuai,
            cell,
          } = evalItem;

          const isSelected = selectedPalace === pKey;
          const isCenter = pKey === "中" || pm.number === 5;
          const shortStar = SHORT_STAR[xing] || xing.replace(/^天/, "");
          const shortDoor = SHORT_DOOR[men] || men.replace(/门$/, "");
          const shortGod = SHORT_GOD[shen] || shen;
          const doorTone = DOOR_META[men]?.type || "neutral";

          // 中五宫：转盘作活态「太极定盘局眼」，飞盘则按实算星门神干展示
          if (isCenter && !cell?.isFeipan) {
            const stem = cell ? cell.tianGan || cell.diGan || "" : "";
            const pair = stem ? QIMEN_WU_HE[stem] : "";
            const compactJiGong = jiGongLabel.replace(/（默认）|\(默认\)/g, "").replace(/^恒/, "");
            return (
              <Button
                key={pKey}
                type="button"
                unstyled
                onClick={(event) => {
                  haptic("selection");
                  onSelectPalace(pKey, event.currentTarget);
                }}
                aria-label={`${pm.name}定盘局眼`}
                aria-pressed={isSelected}
                className={`qimen-cell qimen-center-hub${isSelected ? " is-selected" : ""}`}
              >
                <span className="qimen-center-ju">{juText}</span>
                {stem ? (
                  <span className="qimen-center-stem-row">
                    <strong
                      className="qimen-center-stem-char"
                      style={wuxingTint ? { color: GAN_COLOR_MAP[stem] } : undefined}
                      title={`中宫天干：${stem}`}
                    >
                      {stem}
                    </strong>
                    {pair ? <span className="qimen-center-he">五合{pair}</span> : null}
                  </span>
                ) : null}
                <span className="qimen-center-jigong" title={`中五 · ${jiGongLabel}`}>
                  中五 · {compactJiGong}
                </span>
                {cell?.anGan ? (
                  <span className="qimen-center-angan" title="中宫暗干与暗支">
                    暗 {cell.anGan}
                    {cell.anZhi || ""}
                  </span>
                ) : null}
                {globalAlerts.length > 0 ? (
                  <span className="qimen-center-alerts">
                    {globalAlerts.slice(0, 2).map((alert) => (
                      <span key={alert.key} className={`qimen-center-alert is-${alert.tone}`}>
                        {alert.label}
                      </span>
                    ))}
                  </span>
                ) : null}
              </Button>
            );
          }

          const roles = topicFocus.rolesByPalace[pKey] || [];
          const isSelfPalace = topicFocus.active && topicFocus.selfPalaceKey === pKey;
          const isTargetPalace = topicFocus.active && topicFocus.targetPalaceKey === pKey;
          const isAuxPalace = topicFocus.active && topicFocus.auxPalaceKeys.includes(pKey);
          const isDimmed = topicFocus.active && !isSelfPalace && !isTargetPalace && !isAuxPalace && !isSelected;

          const starColor = wuxingTint ? WUXING_VAR[STAR_WUXING[shortStar]] : undefined;
          const doorColor = wuxingTint ? WUXING_VAR[MEN_WUXING[shortDoor]] : undefined;
          const tianColor = wuxingTint && !jiXing && !ruMu ? GAN_COLOR_MAP[tian] : undefined;
          const diColor = wuxingTint ? GAN_COLOR_MAP[di] : undefined;

          const stemMark = qimenStemMark(jiXing, ruMu);
          const displayGod = useShort ? shortGod : shen || shortGod;
          const displayStar = useShort ? shortStar : xing || shortStar;
          const displayDoor = useShort ? shortDoor : men || shortDoor;
          const palaceShortName = `${pm.key === "離" ? "离" : pm.key === "兌" ? "兑" : pm.key}${"一二三四五六七八九"[pm.number - 1] || ""}`;

          const cellContent = (
            <>
              <span className="sr-only">
                {xing} {men} {shen}
              </span>

              {/* 1. 顶眉区：八神 + 暗干 + 值符值使/驿马/空亡 */}
              <span className="qimen-cell-top">
                <span className="qimen-cell-god-wrap">
                  <span className="qimen-cell-god" title={`八神：${shen || "—"}`}>
                    {displayGod || "—"}
                  </span>
                  {(cell?.anGan || cell?.anZhi) && (
                    <span className="qimen-cell-angan" title="暗干与暗支">
                      暗{cell.anGan}
                      {cell.anZhi || ""}
                    </span>
                  )}
                </span>
                <span className="qimen-cell-marks">
                  {isZF && <span className="qimen-seal-zf" title="值符所在宫">符</span>}
                  {isZS && <span className="qimen-seal-zs" title="值使所在宫">使</span>}
                  {isMa && <YiMaSealIcon />}
                  {isKong && <KongWangSealIcon />}
                </span>
              </span>

              {/* 2. 中核区：左（九星 + 八门 + 旺衰），右（大号天干 / 地干 + 寄干） */}
              <span className="qimen-cell-core">
                <span className="qimen-cell-star-door">
                  <span className="qimen-cell-star-line">
                    <span
                      className="qimen-cell-star"
                      title={`九星：${xing || "—"}`}
                      style={starColor ? { color: starColor } : undefined}
                      {...(useShort ? perCharTextProps(xing, 1, shortStar) : {})}
                    >
                      {displayStar || "—"}
                    </span>
                    {viewMode === "pro" && starWangShuai ? (
                      <span className={`qimen-ws-dot is-${starWangShuai}`} title={`九星月令${starWangShuai}`}>
                        {starWangShuai}
                      </span>
                    ) : null}
                  </span>

                  <span className="qimen-cell-door-line">
                    <span
                      className={`qimen-cell-door is-${doorTone}`}
                      title={`八门：${men || "—"}`}
                      data-qimen-mark={menPo ? "menpo" : undefined}
                      style={!menPo && doorColor ? { color: doorColor } : undefined}
                    >
                      {displayDoor || "—"}
                    </span>
                    {viewMode === "pro" && doorWangShuai ? (
                      <span className={`qimen-ws-dot is-${doorWangShuai}`} title={`八门月令${doorWangShuai}`}>
                        {doorWangShuai}
                      </span>
                    ) : null}
                  </span>
                </span>

                <span className="qimen-cell-stems">
                  <span className="qimen-stem-row">
                    <span
                      className="qimen-cell-tian"
                      data-qimen-mark={stemMark}
                      style={tianColor ? { color: tianColor } : undefined}
                      title={`天盘：${tian || "—"}`}
                    >
                      {tian || "—"}
                    </span>
                    {cell?.jiTianGan ? (
                      <span className="qimen-stem-ji" title={`天盘寄干：${cell.jiTianGan}`}>
                        {cell.jiTianGan}
                      </span>
                    ) : null}
                  </span>
                  <span className="qimen-stem-row">
                    <span
                      className="qimen-cell-di"
                      style={diColor ? { color: diColor } : undefined}
                      title={`地盘：${di || "—"}`}
                    >
                      {di || "—"}
                    </span>
                    {cell?.jiDiGan ? (
                      <span className="qimen-stem-ji" title={`地盘寄干：${cell.jiDiGan}`}>
                        {cell.jiDiGan}
                      </span>
                    ) : null}
                  </span>
                </span>
              </span>

              {/* 附加叠加（天禽/推演标） */}
              {(cell?.tianQin || (cell?.tuiYanTags && cell.tuiYanTags.length > 0)) && (
                <span className="qimen-cell-overlay-strip">
                  <QiMenCellOverlay cell={{ tianQin: cell?.tianQin, tuiYanTags: cell?.tuiYanTags }} />
                </span>
              )}

              {/* 3. 底脚区：宫名地支 + 十二长生 + 六害/用神微章 */}
              <span className="qimen-cell-foot">
                <span
                  className="qimen-cell-palace inline-flex items-center gap-0.5"
                  data-qimen-mark={isKong ? "kongwang" : undefined}
                  title={`${pm.name} · ${pm.direction}`}
                >
                  <TrigramIcon trigram={pm.key} size={11} className="size-3 opacity-75" />
                  <span>{palaceShortName}</span>
                  {pm.branches.length > 0 ? <small>{pm.branches.join("")}</small> : null}
                </span>

                <span className="qimen-cell-foot-right">
                  {showChangSheng && tianChangSheng ? (
                    <span
                      className="qimen-cell-cs"
                      title={`天盘${tian}：${tianChangSheng}${diChangSheng ? ` / 地盘${di}：${diChangSheng}` : ""}`}
                    >
                      {tianChangSheng.split("·")[0]}
                    </span>
                  ) : null}

                  {jiXing && <span className="qimen-harm-dot is-jixing" data-qimen-mark="jixing" title="六仪击刑">刑</span>}
                  {ruMu && <span className="qimen-harm-dot is-rumu" data-qimen-mark="rumu" title="奇仪入墓">墓</span>}
                  {menPo && <span className="qimen-harm-dot is-menpo" data-qimen-mark="menpo" title="门迫宫衰">迫</span>}

                  {roles.map((role) => (
                    <span key={role.label} className={`qimen-role-badge is-${role.tone}`}>
                      {role.label}
                    </span>
                  ))}
                </span>
              </span>
            </>
          );

          const cellClasses = [
            "qimen-cell",
            isSelected ? "is-selected" : "",
            isSelfPalace ? "is-focus-self" : "",
            isTargetPalace ? "is-focus-target" : "",
            isAuxPalace ? "is-focus-aux" : "",
            isDimmed ? "is-dimmed" : "",
            isKong ? "is-kong" : "",
          ]
            .filter(Boolean)
            .join(" ");

          if (isCenter) {
            return (
              <div key={pKey} className={cellClasses} role="gridcell" aria-label={pm.name}>
                {cellContent}
              </div>
            );
          }

          return (
            <Button
              key={pKey}
              type="button"
              unstyled
              className={cellClasses}
              onClick={(event) => onSelectPalace(pKey, event.currentTarget)}
              aria-label={`${pm.name}详细格局${isMa ? "，驿马" : ""}${isKong ? "，空亡" : ""}`}
              aria-pressed={isSelected}
            >
              {cellContent}
            </Button>
          );
        })}
      </div>
    </JianChuFrame>
  );
};
