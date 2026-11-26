import type { ReactNode } from "react";
import { visibleChangsheng } from "./liuyaoChangsheng";
import { zhouyiOrdinal } from "../../platform/liuyao/zhouyiOrdinal";
import { liuyaoYearGanZhi, type LiuyaoNongli } from "../../platform/liuyao/adapter";
import { liuyaoCastLabel } from "../../platform/liuyao/castFields";
import { pureGuaOf } from "../../platform/liuyao/LiuYaoEngine.js";
import { bianGuaOf } from "../../platform/liuyao/liuyaoDongBian.js";
import { guaFromLines } from "../../platform/liuyao/liuyaoFacade.js";
import { huGuaOf } from "../../platform/liuyao/liuyaoLiuShen.js";
import type { LiuYaoCastPreview } from "./LiuYaoRandomCastPad";

/**
 * 六爻中栏。四张盘复用引擎的逐爻装卦。关联卦选项用于装卦表和文本快照。
 *
 * 伏神盘是 `analysis.related.fu` 的本宫首卦，逐爻伏神仍显示在本卦中。
 */

const POS_NAMES = ["初", "二", "三", "四", "五", "上"];

const HEXAGRAM_ROLES = { ben: "本卦", bian: "之卦", fu: "伏神", hu: "互卦" };
type HexagramSide = keyof typeof HEXAGRAM_ROLES;

const ELEMENT_CLASS: Record<string, string> = {
  木: "wood",
  火: "fire",
  土: "earth",
  金: "metal",
  水: "water",
};

type Row = {
  pos: number;
  yin: boolean | null;
  moving: boolean;
  changed: boolean;
  god?: string;
  ganZhi?: string;
  wuxing?: string;
  liuqin?: string;
  shiYing?: string;
  shiShen?: boolean;
  fushen?: string;
  changsheng?: string;
};

function yaoTitle(pos: number, yin: boolean): string {
  const number = yin ? "六" : "九";
  if (pos === 1) return `初${number}`;
  if (pos === 6) return `上${number}`;
  return `${number}${POS_NAMES[pos - 1] || ""}`;
}

function listOf(value: unknown): any[] {
  return Array.isArray(value) ? value : [];
}

function posMap(list: any[]): Map<number, any> {
  const map = new Map<number, any>();
  list.forEach((item) => {
    const pos = Number(item?.pos);
    if (Number.isFinite(pos)) map.set(pos, item);
  });
  return map;
}

function fushenText(yao: any, all: any[]): string {
  const fu = yao?.fushen || all.find((f) => Number(f?.pos) === Number(yao?.pos));
  if (!fu) return "";
  return `${fu.liuqin || ""}${fu.zhi || ""}`;
}

function buildRows(data: any, options: {
  baseValues?: number[];
  moving?: ReadonlySet<number>;
  changed?: ReadonlySet<number>;
  showLiuShen?: boolean;
} = {}): Row[] {
  const { baseValues, moving, changed, showLiuShen = true } = options;
  const byPos = posMap(listOf(data?.yaos));
  const values = baseValues ?? POS_NAMES.map((_, index) => {
    const value = byPos.get(index + 1)?.yin;
    return typeof value === "boolean" ? (value ? 0 : 1) : null;
  });
  if (values.length !== 6 || values.some(value => value === null)) return [];

  const gans = listOf(data?.gans);
  const liuShen = showLiuShen ? posMap(listOf(data?.liuShen)) : null;
  const fushenAll = listOf(data?.fushenAll);
  const shiShenPos = Number(data?.shiShen?.pos);
  return values.map((value, index) => {
    const pos = index + 1;
    const yao = byPos.get(pos) || {};
    const yin = yao.yin === undefined || yao.yin === null ? Number(value) === 0 : Boolean(Number(yao.yin));
    const zhi = typeof yao.zhi === "string" ? yao.zhi : "";
    const wuxing = typeof yao.wuxing === "string" ? yao.wuxing : "";
    const gan = gans[pos - 1] === undefined || gans[pos - 1] === null ? "" : String(gans[pos - 1]);
    return {
      pos,
      yin,
      moving: Boolean(moving?.has(pos) || yao.moving),
      changed: changed?.has(pos) ?? false,
      god: liuShen?.get(pos)?.liushen || "",
      ganZhi: `${gan}${zhi}${wuxing}`,
      wuxing,
      liuqin: typeof yao.liuqin === "string" ? yao.liuqin : "",
      shiYing: typeof yao.shiYing === "string" ? yao.shiYing : "",
      shiShen: pos === shiShenPos,
      fushen: fushenText(yao, fushenAll),
      changsheng: baseValues ? visibleChangsheng(yao.changsheng, data?.settings) : "",
    };
  });
}

function Lines({ rows, label, side, tipsOn, preview }: {
  rows: Row[]; label: string; side: HexagramSide; tipsOn: boolean; preview: boolean;
}) {
  return (
    <ol className="xy-ly-lines" aria-label={label}>
      {rows
        .slice()
        .sort((a, b) => b.pos - a.pos)
        .map((row) => {
          const shape = row.yin === null ? "empty" : row.yin ? "yin" : "yang";
          const title = row.yin === null ? `${POS_NAMES[row.pos - 1]}爻` : yaoTitle(row.pos, row.yin);
          const wx = row.wuxing ? ELEMENT_CLASS[row.wuxing] : "";
          const aria = [
            title,
            row.yin === null ? "未定" : row.yin ? "阴爻" : "阳爻",
            row.moving ? "动爻" : "",
            row.god,
            row.ganZhi,
            row.liuqin,
            row.shiYing,
            row.shiShen ? "世身" : "",
            row.fushen ? `伏神${row.fushen}` : "",
            row.changsheng,
          ]
            .filter(Boolean)
            .join("，");
          return (
            <li
              key={`${side}-${row.pos}`}
              className="xy-ly-line"
              data-pos={row.pos}
              data-yin={row.yin === null ? undefined : row.yin ? "1" : "0"}
              data-moving={row.moving ? "true" : "false"}
              data-changed={row.changed ? "true" : "false"}
              data-side={side}
              aria-label={aria}
            >
              <span className="xy-ly-line-left">
                <span className="xy-ly-line-pos">{title}</span>
                {row.god ? <span className="xy-ly-line-god">{row.god}</span> : null}
              </span>
              <span className="xy-ly-line-graph" aria-hidden="true">
                <span className={`xy-ly-bar xy-ly-bar--${shape}`}>
                  <i />
                  <i />
                </span>
                <span className="xy-ly-line-mark" />
              </span>
              {!preview && <span className="xy-ly-line-info">
                {row.ganZhi ? (
                  <span className={`xy-ly-ganzhi${wx ? ` xy-ly-wx-${wx}` : ""}`}>{row.ganZhi}</span>
                ) : (
                  <span className="xy-ly-missing">纳甲未取数</span>
                )}
                {row.liuqin ? <span className="xy-ly-liuqin">{row.liuqin}</span> : null}
                {row.shiShen ? <span className="xy-ly-shishen" title={tipsOn ? "世身" : undefined} aria-hidden="true">◆</span> : null}
                {row.fushen ? <span className="xy-ly-fushen">伏 {row.fushen}</span> : null}
                {row.changsheng ? <span className="xy-ly-changsheng" data-testid="liuyao-changsheng">{row.changsheng}</span> : null}
              </span>}
              {row.shiYing ? (
                <span className={`xy-ly-shiying${row.shiYing === "世" ? " is-shi" : ""}`}>{row.shiYing}</span>
              ) : null}
            </li>
          );
        })}
    </ol>
  );
}

function HexagramCard({ side, name, palace, rows, tipsOn, partial = false, staticBian = false }: {
  side: HexagramSide;
  name?: string;
  palace?: { palace?: string; type?: string };
  rows: Row[];
  tipsOn: boolean;
  partial?: boolean;
  staticBian?: boolean;
}) {
  const role = staticBian ? "静卦" : HEXAGRAM_ROLES[side];
  const missing = !staticBian && rows.length !== 6;
  const displayName = name || (partial ? "待定" : "未取数");
  const rowLabel = side === "bian" ? "变卦" : role;
  return (
    <article className={`xy-ly-hex${staticBian ? " xy-ly-hex--static" : missing ? " xy-ly-hex--missing" : ""}`} data-side={side}
      data-testid={`liuyao-hex-${staticBian ? "static" : side}`} aria-label={`${role} ${displayName}`}>
      <header className="xy-ly-hex-head">
        <span className="xy-ly-hex-role">{role}</span>
        <strong>{displayName}</strong>
        {palace ? <em>{palace.palace || "—"}宫·{palace.type || "—"}</em> : null}
      </header>
      {staticBian ? (
        <p className="xy-ly-static-note">六爻皆静，以世应、用神与日月旺衰断；不另造变卦。</p>
      ) : missing ? <p role="status" className="xy-ly-empty">{role}逐爻数据未取数。</p> : (
        <Lines rows={rows} label={`${rowLabel}六爻 ${name || ""}`.trim()} side={side} tipsOn={tipsOn} preview={partial} />
      )}
    </article>
  );
}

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

/** Keep known line shapes visible while waiting for a full, analysable frame. */
function renderPartialPreview(preview: LiuYaoCastPreview, action?: ReactNode) {
  const { lines, target } = preview;
  const values = lines.map(line => line?.value ?? null);
  const moving = lines.flatMap((line, index) => line?.change ? [index + 1] : []);
  const ben = values.every(value => value !== null) ? guaFromLines(values) : null;
  const shapes = { ben, bian: bianGuaOf(ben, moving), fu: pureGuaOf(ben), hu: huGuaOf(ben) };
  return (
    <BoardSurface preview={preview} partial name={ben?.name || "卦象待定"} action={action}
      chips={<span role="status" className="xy-ly-chip xy-ly-roll-status">{previewMessage(target)}</span>}
      timeline={<div className="xy-ly-timeline justify-center">
        {target === null ? "六爻全部落定后生成排盘。" : "停下后生成正式排盘。"}
      </div>}>
      <div className="xy-ly-hex-grid">
        {(Object.keys(HEXAGRAM_ROLES) as HexagramSide[]).map(side => {
          const shape = shapes[side];
          const rows = values.map((value, index): Row => {
            const pos = index + 1;
            const glyph = side === "ben" ? value : shape?.value[index] ?? null;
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
  analysis?: any;
  cast?: { lines?: number[]; moving?: number[]; guaName?: string; mode?: string };
  nongli?: LiuyaoNongli;
  emptyReason?: string;
  preview?: LiuYaoCastPreview | null;
  action?: ReactNode;
}

export function LiuYaoHexagramBoard({ ok = true, analysis, cast, nongli, emptyReason, preview, action }: LiuYaoHexagramBoardProps) {
  const effectiveMoving = new Set<number>(listOf(cast?.moving).map(Number).filter((pos) => pos >= 1 && pos <= 6));
  for (const yao of listOf(analysis?.yaos)) {
    const pos = Number(yao?.pos);
    if (yao?.moving && pos >= 1 && pos <= 6) effectiveMoving.add(pos);
  }
  const fromGua = listOf(analysis?.gua?.value);
  const baseValues = (fromGua.length === 6 ? fromGua : listOf(cast?.lines)).map((value) => Number(value) ? 1 : 0);
  const benRows = buildRows(analysis, { baseValues, moving: effectiveMoving });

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
          卦盘未取数：{emptyReason || (ok ? "引擎未返回六爻线值。" : "尚未完成起卦。")}
        </p>
      </BoardSurface>
    );
  }

  return (
    <BoardSurface name={benName || "卦名未取数"} action={action} preview={preview}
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
          {pillars ? <span>四柱：{pillars}</span> : <span>四柱：未取数</span>}
          {nongli?.jieqi ? <span>节气：{nongli.jieqi}</span> : null}
          <span role={preview ? "status" : undefined} className={preview ? "xy-ly-roll-status" : undefined}>
            {preview ? previewMessage(preview.target) : `起卦：${modeLabel || "未取数"}`}
          </span>
          <span>动爻位：{hasMoving ? Array.from(effectiveMoving).sort((a, b) => a - b).map((pos) => `${POS_NAMES[pos - 1]}爻`).join("、") : "静卦"}</span>
        </div>
      }>

      <div className="xy-ly-hex-grid">
        <HexagramCard key="ben" side="ben" name={benName} palace={palace} rows={benRows} tipsOn={tipsOn} />
        <HexagramCard key="bian" side="bian" name={hasMoving ? bianName : "无变卦"} palace={hasMoving ? bian?.palaceType : undefined}
          rows={hasMoving ? buildRows(bian, { changed: effectiveMoving }) : []} tipsOn={tipsOn} staticBian={!hasMoving} />
        <HexagramCard key="fu" side="fu" name={fu?.name} palace={fu?.palaceType} rows={buildRows(fu, { showLiuShen: false })} tipsOn={tipsOn} />
        <HexagramCard key="hu" side="hu" name={hu?.name} palace={hu?.palaceType} rows={buildRows(hu)} tipsOn={tipsOn} />
      </div>
    </BoardSurface>
  );
}
