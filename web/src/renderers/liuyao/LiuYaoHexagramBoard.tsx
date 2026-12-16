import type { ReactNode } from "react";
import { zhouyiOrdinal } from "../../platform/liuyao/zhouyiOrdinal";
import { liuyaoYearGanZhi, type LiuyaoNongli } from "../../platform/liuyao/adapter";
import { liuyaoCastLabel } from "../../platform/liuyao/castFields";
import { pureGuaOf } from "../../platform/liuyao/LiuYaoEngine.js";
import { bianGuaOf } from "../../platform/liuyao/liuyaoDongBian.js";
import { guaFromLines } from "../../platform/liuyao/liuyaoFacade.js";
import { huGuaOf } from "../../platform/liuyao/liuyaoLiuShen.js";
import type { LiuYaoCastPreview } from "./LiuYaoRandomCastPad";
import { buildLiuyaoYaoRoleMap } from "./liuyaoPlainCopy";
import {
  buildHexagramRows,
  HEXAGRAM_ROLES,
  HexagramCard,
  POS_NAMES,
  type HexagramRow,
  type HexagramSide,
} from "./LiuYaoHexagramCard";
import { asArray, type LiuYaoAnalysis, type LiuYaoCastSummary, type LiuYaoYao } from "./liuyaoTypes";

/**
 * 六爻中栏。四张盘复用引擎的逐爻装卦。关联卦选项用于装卦表和文本快照。
 *
 * 伏神盘是 `analysis.related.fu` 的本宫首卦，逐爻伏神仍显示在本卦中。
 */

function Chip({ children }: { children: ReactNode }) {
  return <span className="xy-ly-chip">{children}</span>;
}

function BoardSurface({ name, action, chips, timeline, empty = false, preview, partial = false, children }: {
  name?: string;
  action?: ReactNode;
  chips?: ReactNode;
  timeline?: ReactNode;
  empty?: boolean;
  preview?: LiuYaoCastPreview | null;
  partial?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={`xy-ly-board${empty ? " xy-ly-board--empty" : ""}`} data-preview={preview ? "" : undefined}
      data-partial={partial ? "" : undefined}
      data-random-target={typeof preview?.target === "number" ? "line" : preview?.target ?? undefined}
      data-testid="liuyao-hexagram-board" aria-label="六爻本变卦盘">
      {(name || action) && <header className="xy-ly-board-head" data-has-action={action ? "" : undefined}>
        {name && <div className="xy-ly-board-title">
          <span className="xy-ly-board-eyebrow">本卦</span>
          <h4 className="xy-ly-gua-name">{name}</h4>
        </div>}
        {action && <div className="xy-ly-board-action">{action}</div>}
        {chips && <div className="xy-ly-chips">{chips}</div>}
        {timeline}
      </header>}
      {children}
    </section>
  );
}

function previewMessage(target: LiuYaoCastPreview["target"]) {
  if (target === "all") return "整卦随机中";
  if (target === null) return "已落定的爻";
  return `${POS_NAMES[target]}爻随机中`;
}

type PreviewGuaShape = { name?: string; value?: number[] } | null;

/** Keep known line shapes visible while waiting for a full, analysable frame. */
function renderPartialPreview(preview: LiuYaoCastPreview, action?: ReactNode) {
  const { lines, target } = preview;
  const values = lines.map((line) => line?.value ?? null);
  const moving = lines.flatMap((line, index) => (line?.change ? [index + 1] : []));
  const ben = values.every((value): value is number => value !== null)
    ? (guaFromLines(values) as PreviewGuaShape)
    : null;
  const shapes: Record<HexagramSide, PreviewGuaShape> = {
    ben,
    bian: bianGuaOf(ben, moving) as PreviewGuaShape,
    fu: pureGuaOf(ben) as PreviewGuaShape,
    hu: huGuaOf(ben) as PreviewGuaShape,
  };
  return (
    <BoardSurface preview={preview} partial name={ben?.name || "卦象待定"} action={action}
      chips={<span role="status" className="xy-ly-chip xy-ly-roll-status">{previewMessage(target)}</span>}
      timeline={<div className="xy-ly-timeline justify-center">
        {target === null ? "六爻全部落定后生成排盘。" : "停下后生成正式排盘。"}
      </div>}>
      <div className="xy-ly-hex-grid">
        {(Object.keys(HEXAGRAM_ROLES) as HexagramSide[]).map((side) => {
          const shape = shapes[side];
          const rows = values.map((value, index): HexagramRow => {
            const pos = index + 1;
            const glyph = side === "ben" ? value : shape?.value?.[index] ?? null;
            return {
              pos,
              yin: glyph === null ? null : glyph === 0,
              moving: side === "ben" && moving.includes(pos),
              changed: side === "bian" && moving.includes(pos),
            };
          });
          const name = side === "bian" && ben && moving.length === 0 ? "无变卦" : shape?.name;
          return <HexagramCard key={side} side={side} name={name} rows={rows} tipsOn={false} partial />;
        })}
      </div>
    </BoardSurface>
  );
}

export interface LiuYaoHexagramBoardProps {
  ok?: boolean;
  analysis?: LiuYaoAnalysis | null;
  cast?: LiuYaoCastSummary;
  nongli?: LiuyaoNongli;
  emptyReason?: string;
  preview?: LiuYaoCastPreview | null;
  action?: ReactNode;
  selectedPos?: number | null;
  onSelectYao?: (pos: number) => void;
  highlightYongShen?: boolean;
  wuxingTint?: boolean;
  questionBanner?: ReactNode;
}

export function LiuYaoHexagramBoard({
  ok = true,
  analysis,
  cast,
  nongli,
  emptyReason,
  preview,
  action,
  selectedPos,
  onSelectYao,
  highlightYongShen = true,
  wuxingTint = true,
  questionBanner,
}: LiuYaoHexagramBoardProps) {
  const effectiveMoving = new Set<number>(asArray<unknown>(cast?.moving).map(Number).filter((pos) => pos >= 1 && pos <= 6));
  for (const yao of asArray<LiuYaoYao>(analysis?.yaos)) {
    const pos = Number(yao?.pos);
    if (yao?.moving && pos >= 1 && pos <= 6) effectiveMoving.add(pos);
  }
  const fromGua = asArray<unknown>(analysis?.gua?.value);
  const baseValues = (fromGua.length === 6 ? fromGua : asArray<unknown>(cast?.lines)).map((value) => (Number(value) ? 1 : 0));
  const benRows = buildHexagramRows(analysis, { baseValues, moving: effectiveMoving });
  const roleMap = buildLiuyaoYaoRoleMap(analysis);

  const { bian, fu, hu } = analysis?.related ?? {};
  const hasMoving = effectiveMoving.size > 0;
  const benName = analysis?.gua?.name || cast?.guaName || "";
  const ordinal = zhouyiOrdinal(analysis?.gua?.value);
  const bianName = analysis?.dongBian?.bianGua?.name || bian?.name || "";
  const palace = analysis?.palaceType;
  const guaXing = analysis?.guaXing;
  const shi = palace?.shi;
  const ying = palace?.ying;
  const modeLabel = liuyaoCastLabel(cast?.mode) || cast?.mode || "";
  const tipsOn = analysis?.settings?.showTips !== false;
  const titleAlign = analysis?.settings?.titleAlign === "right" ? "flex-end" : "center";
  const pillars = [
    liuyaoYearGanZhi(nongli, analysis?.settings?.yearBoundary),
    nongli?.monthGanZi,
    nongli?.dayGanZi,
    nongli?.timeGanZi || nongli?.time,
  ].filter(Boolean).join(" ");

  if (!ok || benRows.length !== 6) {
    if (preview) return renderPartialPreview(preview, action);
    return (
      <BoardSurface empty action={action}>
        <p role="status" className="xy-ly-empty">
          卦盘暂无数据：{emptyReason || (ok ? "六爻线值尚未生成。" : "尚未完成起卦。")}
        </p>
      </BoardSurface>
    );
  }

  return (
    <BoardSurface name={benName || "卦名暂无数据"} action={action} preview={preview}
      chips={<>
          {ordinal !== null ? <Chip>第 {ordinal} 卦</Chip> : null}
          {palace ? <Chip>{palace.palace || "—"}宫 · {palace.type || "—"}</Chip> : null}
          {shi !== undefined || ying !== undefined ? <Chip>世 {shi ?? "—"} · 应 {ying ?? "—"}</Chip> : null}
          {guaXing?.ben ? <Chip>{guaXing.ben}{guaXing.bian ? ` → ${guaXing.bian}` : ""}</Chip> : null}
          {analysis?.kongPair ? <Chip>旬空 {analysis.kongPair}</Chip> : null}
          {analysis?.monthKong ? <Chip>月空 {analysis.monthKong}</Chip> : null}
          {analysis?.guaShen?.body ? (
            <Chip>卦身 {analysis.guaShen.body}{analysis.guaShen.onChart ? "（在卦）" : "（不上卦）"}</Chip>
          ) : null}
      </>}
      timeline={
        <div className="xy-ly-timeline" role="group" aria-label="六爻盘顶信息" style={{ justifyContent: titleAlign, textAlign: titleAlign === "flex-end" ? "right" : "center" }}>
          {pillars ? <span>四柱：{pillars}</span> : <span>四柱：暂无数据</span>}
          {nongli?.jieqi ? <span>节气：{nongli.jieqi}</span> : null}
          <span role={preview ? "status" : undefined} className={preview ? "xy-ly-roll-status" : undefined}>
            {preview ? previewMessage(preview.target) : `起卦：${modeLabel || "暂无数据"}`}
          </span>
          <span>动爻位：{hasMoving ? Array.from(effectiveMoving).sort((a, b) => a - b).map((pos) => `${POS_NAMES[pos - 1]}爻`).join("、") : "静卦"}</span>
        </div>
      }>

      {questionBanner}

      <div className="xy-ly-hex-grid">
        <HexagramCard
          key="ben"
          side="ben"
          name={benName}
          palace={palace}
          rows={benRows}
          tipsOn={tipsOn}
          selectedPos={selectedPos}
          onSelectYao={onSelectYao}
          roleMap={roleMap}
          highlightYongShen={highlightYongShen}
          wuxingTint={wuxingTint}
        />
        <HexagramCard
          key="bian"
          side="bian"
          name={hasMoving ? bianName : "无变卦"}
          palace={hasMoving ? bian?.palaceType : undefined}
          rows={hasMoving ? buildHexagramRows(bian, { changed: effectiveMoving }) : []}
          tipsOn={tipsOn}
          staticBian={!hasMoving}
          selectedPos={selectedPos}
          onSelectYao={onSelectYao}
          wuxingTint={wuxingTint}
        />
        <HexagramCard
          key="fu"
          side="fu"
          name={fu?.name}
          palace={fu?.palaceType}
          rows={buildHexagramRows(fu, { showLiuShen: false })}
          tipsOn={tipsOn}
          selectedPos={selectedPos}
          onSelectYao={onSelectYao}
          wuxingTint={wuxingTint}
        />
        <HexagramCard
          key="hu"
          side="hu"
          name={hu?.name}
          palace={hu?.palaceType}
          rows={buildHexagramRows(hu)}
          tipsOn={tipsOn}
          selectedPos={selectedPos}
          onSelectYao={onSelectYao}
          wuxingTint={wuxingTint}
        />
      </div>
    </BoardSurface>
  );
}
