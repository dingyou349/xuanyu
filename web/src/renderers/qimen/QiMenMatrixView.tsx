import React from "react";
import { Button } from "@/components/ui/button";
import { perCharTextProps } from "../../locale/scriptMode.js";
import { PalaceEvaluation } from "./qimenEvaluator";
import { QiMenCellOverlay } from "./QiMenOverlay";
import { QiMenJianChuMark } from "./QiMenJianChu";
import type { JianChuRing } from "@/platform/calendar/jianChu";
import {
  SHORT_STAR,
  SHORT_DOOR,
  SHORT_GOD,
  PALACE_POS_MAP,
  QIMEN_WU_HE,
  qimenStemMark,
} from "./qimenConstants";

export interface QiMenMatrixViewProps {
  palaceEvaluations: PalaceEvaluation[];
  selectedPalace: string;
  setSelectedPalace: (pKey: string, trigger?: HTMLButtonElement) => void;
  tianChangSheng?: Record<string, unknown>;
  diChangSheng?: Record<string, unknown>;
  jianChu?: JianChuRing | null;
}

export function JianChuFrame({ ring, children }: { ring?: JianChuRing | null; children: React.ReactNode }) {
  if (!ring) return children;
  const marks = (branches: string) => Array.from(branches, branch => {
    const item = ring.byZhi[branch];
    return item && <span key={branch}
      className="flex flex-wrap items-center justify-center gap-0.5 text-xs text-xy-text-secondary">
      <span>{branch}</span><QiMenJianChuMark item={item} />
    </span>;
  });
  return <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-stretch gap-1 rounded-md border border-xy-border p-1" aria-label="十二建星外环">
    <div className="col-start-2 grid grid-cols-3">{marks("巳午未")}</div>
    <div className="col-start-1 row-start-2 grid grid-rows-3">{marks("辰卯寅")}</div>
    <div className="col-start-2 row-start-2 min-w-0">{children}</div>
    <div className="col-start-3 row-start-2 grid grid-rows-3">{marks("申酉戌")}</div>
    <div className="col-start-2 grid grid-cols-3">{marks("丑子亥")}</div>
  </div>;
}

export function QiMenMatrixView({
  palaceEvaluations,
  selectedPalace,
  setSelectedPalace,
  jianChu,
}: QiMenMatrixViewProps) {
  return (
    <JianChuFrame ring={jianChu}>
    <div className="horosa-dunjia-grid-wrap" role="grid" aria-label="奇门九宫方阵盘">
      <div className="horosa-dunjia-grid">
        {palaceEvaluations.map((evalItem) => {
          const {
            pm,
            pKey,
            tian,
            di,
            men,
            xing,
            shen,
            isKong,
            isMa,
            jiXing,
            ruMu,
            menPo,
            cell,
          } = evalItem;

          const isSelected = selectedPalace === pKey;
          const isCenter = pKey === "中" || pm.number === 5;
          const isGen = pKey === "艮" || pm.number === 8;

          // 卦名朝向中宫定位
          const palaceStyle = PALACE_POS_MAP[pm.key] || PALACE_POS_MAP[pKey] || {};
          // 单字简写（1:1 对齐星阙端盘面大字）
          const shortStarChar = SHORT_STAR[xing] || xing?.replace(/^天/, "") || "";
          const shortDoorChar = SHORT_DOOR[men] || men?.replace(/门$/, "") || "";
          const shortGodChar = SHORT_GOD[shen] || shen || "";

          // 驿马图标位置：艮宫左下，其余右上
          const yiMaStyle: React.CSSProperties = isGen
            ? { position: "absolute", left: 10, bottom: 8, fontSize: 20, lineHeight: "20px" }
            : { position: "absolute", top: 8, right: 10, fontSize: 20, lineHeight: "20px" };

          if (isCenter && !cell?.isFeipan) {
            const stem = cell?.tianGan || cell?.diGan;
            const pair = stem && QIMEN_WU_HE[stem];
            return (
              <div
                key={pKey}
                className="horosa-dunjia-cell center-palace"
                aria-label={pm.name}
              >
                <h4 className="sr-only qimen-palace-h4">{pm.name}</h4>
                {stem && <div className="qimen-center-stem">
                  <strong title={`中宫天干：${stem}`}>{stem}</strong>
                  {pair && <span>五合{pair}</span>}
                  {cell?.anGan && <span title="中宫暗干与暗支">暗 {cell.anGan}{cell.anZhi}</span>}
                </div>}
              </div>
            );
          }

          const content = <>
              <span className="sr-only">{xing}</span>
              <span className="sr-only">{men}</span>
              <span className="sr-only">{shen}</span>

              {/*  驿马 */}
              {isMa && (
                <span className="horosa-dunjia-yima" style={yiMaStyle} aria-hidden="true">
                  🐎
                </span>
              )}
              {(cell?.anGan || cell?.anZhi) && <span className="qimen-hidden-stem" title="暗干与暗支">暗 {cell.anGan}{cell.anZhi}</span>}
              <span className="pointer-events-none absolute inset-x-1 bottom-1 flex justify-center">
                <QiMenCellOverlay cell={cell} />
              </span>

              {/* 左上：天盘奇仪（遇击刑/入墓染特殊格局色，平时默认白色） */}
              <span
                className="horosa-dunjia-pos-tian"
                data-qimen-mark={qimenStemMark(jiXing, ruMu)}
                title={`天盘：${tian}`}
              >
                {tian || " "}
              </span>

              {/* 右上：八神 */}
              <span
                className="horosa-dunjia-pos-god"
                title={`八神：${shen}`}
              >
                {shortGodChar || " "}
              </span>

              {/* 中间：八门 */}
              <span
                className="horosa-dunjia-pos-door"
                data-qimen-mark={menPo ? "menpo" : undefined}
                title={`八门：${men}`}
              >
                {shortDoorChar || " "}
              </span>

              {/* 左下：地盘奇仪（默认白色，不带五行属性色） */}
              <span
                className="horosa-dunjia-pos-di"
                title={`地盘：${di}`}
              >
                {di || " "}
              </span>

              {/* 右下：九星 */}
              <span
                className="horosa-dunjia-pos-star"
                {...perCharTextProps(xing, 1, shortStarChar)}
                title={`九星：${xing}`}
              >
                {shortStarChar || " "}
              </span>

              {/* 内侧角标：八卦方位名（面向中宫，空亡蓝色） */}
              <span
                className="horosa-dunjia-pos-palace"
                data-qimen-mark={isKong ? "kongwang" : undefined}
                style={palaceStyle}
              >
                {pm.key === "離" ? "离" : pm.key === "兌" ? "兑" : pm.key}
              </span>
          </>;
          if (isCenter) {
            return <div key={pKey} className="horosa-dunjia-cell" role="gridcell" aria-label={pm.name}>{content}</div>;
          }
          return (
            <Button key={pKey} variant="outline" size="field" type="button"
              className={`horosa-dunjia-cell ${isSelected ? "selected-cell" : ""}`}
              onClick={event => setSelectedPalace(pKey, event.currentTarget)}
              aria-label={`${pm.name}详细格局${isMa ? "，驿马" : ""}`}
              aria-pressed={isSelected}>
              {content}
            </Button>
          );
        })}
      </div>
    </div>
    </JianChuFrame>
  );
}
