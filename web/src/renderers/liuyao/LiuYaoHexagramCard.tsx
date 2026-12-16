import type { KeyboardEvent } from "react";
import { HexagramIcon } from "../../components/shared/HexagramIcon";
import { visibleChangsheng } from "./liuyaoChangsheng";
import type { LiuYaoRoleBadge } from "./liuyaoPlainCopy";
import {
  asArray,
  type LiuYaoAnalysis,
  type LiuYaoFushen,
  type LiuYaoLiuShenItem,
  type LiuYaoPalaceType,
  type LiuYaoRelatedGua,
  type LiuYaoYao,
} from "./liuyaoTypes";

export const POS_NAMES = ["初", "二", "三", "四", "五", "上"];

export const HEXAGRAM_ROLES = { ben: "本卦", bian: "之卦", fu: "伏神", hu: "互卦" } as const;
export type HexagramSide = keyof typeof HEXAGRAM_ROLES;

const ELEMENT_CLASS: Record<string, string> = {
  木: "wood",
  火: "fire",
  土: "earth",
  金: "metal",
  水: "water",
};

export type HexagramRow = {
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
  xunKong?: boolean;
  yuePo?: boolean;
  anDong?: boolean;
  ruMu?: boolean;
};

function yaoTitle(pos: number, yin: boolean): string {
  const number = yin ? "六" : "九";
  if (pos === 1) return `初${number}`;
  if (pos === 6) return `上${number}`;
  return `${number}${POS_NAMES[pos - 1] || ""}`;
}

function posMap<T extends { pos?: number }>(list: T[]): Map<number, T> {
  const map = new Map<number, T>();
  list.forEach((item) => {
    const pos = Number(item?.pos);
    if (Number.isFinite(pos)) map.set(pos, item);
  });
  return map;
}

function fushenText(yao: LiuYaoYao | undefined, all: LiuYaoFushen[]): string {
  const fu = yao?.fushen || all.find((f) => Number(f?.pos) === Number(yao?.pos));
  if (!fu) return "";
  return `${fu.liuqin || ""}${fu.zhi || ""}`;
}

export function buildHexagramRows(
  data: LiuYaoAnalysis | LiuYaoRelatedGua | null | undefined,
  options: {
    baseValues?: number[];
    moving?: ReadonlySet<number>;
    changed?: ReadonlySet<number>;
    showLiuShen?: boolean;
  } = {},
): HexagramRow[] {
  const { baseValues, moving, changed, showLiuShen = true } = options;
  const byPos = posMap(asArray<LiuYaoYao>(data?.yaos));
  const values = baseValues ?? POS_NAMES.map((_, index) => {
    const value = byPos.get(index + 1)?.yin;
    return typeof value === "boolean" ? (value ? 0 : 1) : null;
  });
  if (values.length !== 6 || values.some((value) => value === null)) return [];

  const gans = asArray<unknown>(data?.gans);
  const liuShen = showLiuShen ? posMap(asArray<LiuYaoLiuShenItem>(data?.liuShen)) : null;
  const fushenAll = asArray<LiuYaoFushen>(data?.fushenAll);
  const shiShenPos = Number(data?.shiShen?.pos);
  return values.map((value, index) => {
    const pos = index + 1;
    const yao = byPos.get(pos);
    const yin = yao?.yin === undefined || yao?.yin === null ? Number(value) === 0 : Boolean(Number(yao.yin));
    const zhi = typeof yao?.zhi === "string" ? yao.zhi : "";
    const wuxing = typeof yao?.wuxing === "string" ? yao.wuxing : "";
    const gan = gans[pos - 1] === undefined || gans[pos - 1] === null ? "" : String(gans[pos - 1]);
    return {
      pos,
      yin,
      moving: Boolean(moving?.has(pos) || yao?.moving),
      changed: changed?.has(pos) ?? false,
      god: liuShen?.get(pos)?.liushen || "",
      ganZhi: `${gan}${zhi}${wuxing}`,
      wuxing,
      liuqin: typeof yao?.liuqin === "string" ? yao.liuqin : "",
      shiYing: typeof yao?.shiYing === "string" ? yao.shiYing : "",
      shiShen: pos === shiShenPos,
      fushen: fushenText(yao, fushenAll),
      changsheng: baseValues ? visibleChangsheng(yao?.changsheng, data?.settings) : "",
      xunKong: Boolean(yao?.xunKong),
      yuePo: Boolean(yao?.yuePo),
      anDong: yao?.anDong === "暗动",
      ruMu: Boolean(yao?.ruMu),
    };
  });
}

function Lines({
  rows,
  label,
  side,
  tipsOn,
  preview,
  selectedPos,
  onSelectYao,
  roleMap,
  highlightYongShen = true,
  wuxingTint = true,
}: {
  rows: HexagramRow[];
  label: string;
  side: HexagramSide;
  tipsOn: boolean;
  preview: boolean;
  selectedPos?: number | null;
  onSelectYao?: (pos: number) => void;
  roleMap?: Map<number, LiuYaoRoleBadge[]>;
  highlightYongShen?: boolean;
  wuxingTint?: boolean;
}) {
  const interactive = !preview && typeof onSelectYao === "function";
  const handleKeyDown = (event: KeyboardEvent<HTMLLIElement>, pos: number) => {
    if (!interactive) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelectYao(pos);
    }
  };
  return (
    <ol className="xy-ly-lines" aria-label={label}>
      {rows
        .toSorted((a, b) => b.pos - a.pos)
        .map((row) => {
          const shape = row.yin === null ? "empty" : row.yin ? "yin" : "yang";
          const title = row.yin === null ? `${POS_NAMES[row.pos - 1]}爻` : yaoTitle(row.pos, row.yin);
          const wx = wuxingTint && row.wuxing ? ELEMENT_CLASS[row.wuxing] : "";
          const isSelected = !preview && selectedPos === row.pos;
          const roles = side === "ben" && highlightYongShen ? roleMap?.get(row.pos) || [] : [];
          const primaryRole = roles[0];
          const aria = [
            title,
            row.yin === null ? "未定" : row.yin ? "阴爻" : "阳爻",
            row.moving ? "动爻" : "",
            row.god,
            row.ganZhi,
            row.liuqin,
            row.shiYing,
            primaryRole ? primaryRole.label : "",
            row.shiShen ? "世身" : "",
            row.fushen ? `伏神${row.fushen}` : "",
            row.xunKong ? "旬空" : "",
            row.yuePo ? "月破" : "",
            row.anDong ? "暗动" : "",
            row.changsheng,
          ]
            .filter(Boolean)
            .join("，");
          return (
            <li
              key={`${side}-${row.pos}`}
              className={`xy-ly-line${interactive ? " is-interactive" : ""}${isSelected ? " is-selected" : ""}${primaryRole?.kind === "yong" ? " is-yongshen" : ""}`}
              data-pos={row.pos}
              data-yin={row.yin === null ? undefined : row.yin ? "1" : "0"}
              data-moving={row.moving ? "true" : "false"}
              data-changed={row.changed ? "true" : "false"}
              data-selected={isSelected ? "true" : undefined}
              data-side={side}
              tabIndex={interactive ? 0 : undefined}
              aria-current={isSelected ? "true" : undefined}
              aria-label={aria}
              onClick={interactive ? () => onSelectYao(row.pos) : undefined}
              onKeyDown={interactive ? (event) => handleKeyDown(event, row.pos) : undefined}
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
                  <span className="xy-ly-missing">纳甲暂无数据</span>
                )}
                {row.liuqin ? <span className="xy-ly-liuqin">{row.liuqin}</span> : null}
                {primaryRole ? (
                  <span
                    className={`liuyao-board-role-tag is-${primaryRole.tone}`}
                    title={tipsOn ? `${primaryRole.label}${primaryRole.primary ? "（主取）" : ""}` : undefined}
                  >
                    {primaryRole.short}
                  </span>
                ) : null}
                {side === "ben" && row.xunKong ? (
                  <span className="liuyao-board-state-tag is-warn" title={tipsOn ? "旬空" : undefined}>空</span>
                ) : null}
                {side === "ben" && row.yuePo ? (
                  <span className="liuyao-board-state-tag is-bad" title={tipsOn ? "月破" : undefined}>破</span>
                ) : null}
                {side === "ben" && row.anDong ? (
                  <span className="liuyao-board-state-tag is-safe" title={tipsOn ? "暗动" : undefined}>暗</span>
                ) : null}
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

export function HexagramCard({
  side,
  name,
  palace,
  rows,
  tipsOn,
  partial = false,
  staticBian = false,
  selectedPos,
  onSelectYao,
  roleMap,
  highlightYongShen,
  wuxingTint,
}: {
  side: HexagramSide;
  name?: string;
  palace?: LiuYaoPalaceType;
  rows: HexagramRow[];
  tipsOn: boolean;
  partial?: boolean;
  staticBian?: boolean;
  selectedPos?: number | null;
  onSelectYao?: (pos: number) => void;
  roleMap?: Map<number, LiuYaoRoleBadge[]>;
  highlightYongShen?: boolean;
  wuxingTint?: boolean;
}) {
  const role = staticBian ? "静卦" : HEXAGRAM_ROLES[side];
  const missing = !staticBian && rows.length !== 6;
  const displayName = name || (partial ? "待定" : "暂无数据");
  const rowLabel = side === "bian" ? "变卦" : role;
  return (
    <article className={`xy-ly-hex${staticBian ? " xy-ly-hex--static" : missing ? " xy-ly-hex--missing" : ""}`} data-side={side}
      data-testid={`liuyao-hex-${staticBian ? "static" : side}`} aria-label={`${role} ${displayName}`}>
      <header className="xy-ly-hex-head">
        <span className="xy-ly-hex-role">{role}</span>
        {!missing && !staticBian && rows.every((r) => r.yin !== null) ? (
          <HexagramIcon
            bits={rows.toSorted((a, b) => a.pos - b.pos).map((r) => (r.yin ? 0 : 1))}
            movingLines={rows.filter((r) => r.moving).map((r) => r.pos)}
            size={16}
          />
        ) : null}
        <strong>{displayName}</strong>
        {palace ? <em>{palace.palace || "—"}宫·{palace.type || "—"}</em> : null}
      </header>
      {staticBian ? (
        <p className="xy-ly-static-note">六爻皆静，以世应、用神与日月旺衰断。</p>
      ) : missing ? <p role="status" className="xy-ly-empty">{role}逐爻暂无数据。</p> : (
        <Lines
          rows={rows}
          label={`${rowLabel}六爻 ${name || ""}`.trim()}
          side={side}
          tipsOn={tipsOn}
          preview={partial}
          selectedPos={selectedPos}
          onSelectYao={onSelectYao}
          roleMap={roleMap}
          highlightYongShen={highlightYongShen}
          wuxingTint={wuxingTint}
        />
      )}
    </article>
  );
}
