import React, { useMemo } from "react";
import "./liuren-workspace.css";
import type { LiurenSquareBackend, LiurenSquareComputed } from "./liurenTypes";

export interface LiuRenSquareBoardProps {
  computed: LiurenSquareComputed | null | undefined;
  backendLiuren?: LiurenSquareBackend | null;
  selectedJiang?: string;
  onSelectJiang?: (jiang: string) => void;
  selectedBranch?: string;
  onSelectBranch?: (branch: string) => void;
}

// 12 outer palace positions in a 4x4 grid (1-based row and col)
// Matching canonical LiuRen TextSquareChart in astrostudyui:
// Row 1: 巳(5), 午(6), 未(7), 申(8)
// Col 4: 酉(9), 戌(10), 亥(11)
// Row 4: 子(0), 丑(1), 寅(2)
// Col 1: 卯(3), 辰(4)
const LIUREN_GRID_HOUSES = [
  { branch: "巳", downIdx: 5, row: 1, col: 1 },
  { branch: "午", downIdx: 6, row: 1, col: 2 },
  { branch: "未", downIdx: 7, row: 1, col: 3 },
  { branch: "申", downIdx: 8, row: 1, col: 4 },
  { branch: "酉", downIdx: 9, row: 2, col: 4 },
  { branch: "戌", downIdx: 10, row: 3, col: 4 },
  { branch: "亥", downIdx: 11, row: 4, col: 4 },
  { branch: "子", downIdx: 0, row: 4, col: 3 },
  { branch: "丑", downIdx: 1, row: 4, col: 2 },
  { branch: "寅", downIdx: 2, row: 4, col: 1 },
  { branch: "卯", downIdx: 3, row: 3, col: 1 },
  { branch: "辰", downIdx: 4, row: 2, col: 1 },
];

const WUXING_COLORS: Record<string, string> = {
  木: "var(--xy-wuxing-wood)",
  火: "var(--xy-wuxing-fire)",
  土: "var(--xy-wuxing-earth)",
  金: "var(--xy-wuxing-metal)",
  水: "var(--xy-wuxing-water)",
};

const ZHI_WUXING: Record<string, string> = {
  寅: "木", 卯: "木",
  巳: "火", 午: "火",
  申: "金", 酉: "金",
  亥: "水", 子: "水",
  辰: "土", 戌: "土", 丑: "土", 未: "土",
};

interface ChuanItem {
  label: string;
  cz: string;
  dun: string;
  jiang: string;
  qin: string;
}

export const LiuRenSquareBoard: React.FC<LiuRenSquareBoardProps> = ({
  computed,
  backendLiuren,
  selectedJiang,
  onSelectJiang,
  selectedBranch,
  onSelectBranch,
}) => {
  const layout = computed?.layout;
  const ke = computed?.ke;
  const san = computed?.sanChuan;
  const meta = computed?.meta;

  const downZi: string[] = layout?.downZi || [];
  const upZi: string[] = layout?.upZi || [];
  const houseTianJiang: string[] = layout?.houseTianJiang || [];

  const realTimeZhi = meta?.hourZhi || "";
  const actualYueZhi = meta?.yue || "";

  const xunKong = backendLiuren?.xun?.旬空 || "";
  const xunShou = backendLiuren?.xun?.旬首 || "";
  const yiMa = backendLiuren?.gods?.驿马 || "";
  const luXun = backendLiuren?.gods?.禄勋 || "";

  // Three passes (San Chuan)
  const chuangList = useMemo<ChuanItem[]>(() => {
    if (!san?.cuang || !Array.isArray(san.cuang)) return [];
    return san.cuang.map((cz: string, idx: number) => {
      const jiang = san?.tianJiang?.[idx] || "";
      const qin = san?.liuQin?.[idx] || "";
      const dun = san?.dunGan?.[idx] || "";
      return {
        label: ["初传", "中传", "末传"][idx] || `传${idx + 1}`,
        cz,
        dun,
        jiang,
        qin,
      };
    });
  }, [san]);

  // Four lessons (Si Ke)
  const rawKe: string[][] = ke?.raw || [];

  return (
    <div className="xy-liuren-square-wrapper" role="region" aria-label="大六壬天地盘十二宫方阵">
      <div className="xy-liuren-square-grid">
        {/* 12 Outer Palaces */}
        {LIUREN_GRID_HOUSES.map((h) => {
          const idx = h.downIdx;
          const down = downZi[idx] || h.branch;
          const up = upZi[idx] || "";
          const jiang = houseTianJiang[idx] || "";

          const isTime = down === realTimeZhi;
          const isMonth = up === actualYueZhi;
          const isKong = xunKong && (xunKong.includes(down) || xunKong.includes(up));
          const isMa = yiMa && (yiMa === down || yiMa === up);
          const isSelected = (selectedJiang && selectedJiang === jiang) || (selectedBranch && selectedBranch === up);
          const interactive = Boolean(onSelectJiang || onSelectBranch);
          const pick = () => { onSelectJiang?.(jiang); onSelectBranch?.(up); };

          const upColor = WUXING_COLORS[ZHI_WUXING[up]] || "var(--xy-text)";
          const downColor = WUXING_COLORS[ZHI_WUXING[down]] || "var(--xy-text-secondary)";

          return (
            <div
              key={h.branch}
              className={`xy-liuren-cell ${isTime ? "is-time-cell" : ""} ${isMonth ? "is-month-cell" : ""} ${isSelected ? "is-selected-cell" : ""}`}
              style={{
                gridRow: h.row,
                gridColumn: h.col,
              }}
              onClick={interactive ? pick : undefined}
              onKeyDown={interactive ? event => {
                if (event.key === "Enter" || event.key === " ") { event.preventDefault(); pick(); }
              } : undefined}
              tabIndex={interactive ? 0 : undefined}
              role={interactive ? "button" : undefined}
              aria-label={interactive ? `地盘${down}，天盘${up}，天将${jiang}` : undefined}
            >
              {/* Badges in cell corners */}
              <div className="xy-liuren-cell-badges">
                {isTime && <span className="liuren-badge liuren-badge-time">占时</span>}
                {isMonth && <span className="liuren-badge liuren-badge-month">月将</span>}
                {isKong && <span className="liuren-badge liuren-badge-kong">空</span>}
                {isMa && <span className="liuren-badge liuren-badge-ma">马</span>}
              </div>

              {/* 天将 */}
              <div className="xy-liuren-cell-jiang">
                {jiang || "—"}
              </div>

              {/* 天盘 (月将加时) */}
              <div
                className={`xy-liuren-cell-up ${isMonth ? "highlight-up" : ""}`}
                style={{ color: upColor }}
                title={`天盘：${up}`}
              >
                {up || "—"}
              </div>

              {/* 地盘 */}
              <div
                className={`xy-liuren-cell-down ${isTime ? "highlight-down" : ""}`}
                style={{ color: downColor }}
                title={`地盘：${down}`}
              >
                {down}
              </div>
            </div>
          );
        })}

        {/* Center 2x2 Panel: 三传四课与课式 */}
        <div
          className="xy-liuren-center-stage"
          style={{
            gridRow: "2 / 4",
            gridColumn: "2 / 4",
          }}
        >
          {/* Header Title & KeShi Name */}
          <div className="xy-liuren-center-header">
            <span className="xy-liuren-center-seal">
              {san?.name || "六壬课式"}
            </span>
            <span className="xy-liuren-center-facts">
              {meta?.dayGanZi ? `${meta.dayGanZi}日` : ""}
              {meta?.hourZhi ? ` ${meta.hourZhi}时` : ""}
              {meta?.yue ? ` · 月将${meta.yue}` : ""}
              {meta?.isDiurnal !== undefined ? (meta.isDiurnal ? " · 昼占" : " · 夜占") : ""}
            </span>
          </div>

          {/* 三传 (初传 / 中传 / 末传) */}
          <div className="xy-liuren-sanchuan-box">
            <div className="xy-liuren-box-title">三传 · 发用流转</div>
            <div className="xy-liuren-sanchuan-cols">
              {chuangList.map((c: ChuanItem, i: number) => (
                <div key={i} className="xy-liuren-chuan-card">
                  <span className="chuan-label">{c.label}</span>
                  <strong className="chuan-branch">{c.dun ? `${c.dun}${c.cz}` : c.cz}</strong>
                  <span className="chuan-jiang">{c.jiang}</span>
                  <span className="chuan-qin">{c.qin}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 四课 (从右至左：一课、二课、三课、四课) */}
          <div className="xy-liuren-sike-box">
            <div className="xy-liuren-box-title">四课 · 干支相加</div>
            <div className="xy-liuren-sike-cols">
              {rawKe.map((kRow: string[], i: number) => (
                <div key={i} className="xy-liuren-ke-card">
                  <span className="ke-label">{["一课", "二课", "三课", "四课"][i]}</span>
                  <span className="ke-jiang">{kRow[0] || "—"}</span>
                  <strong className="ke-up">{kRow[1] || "—"}</strong>
                  <span className="ke-down">{kRow[2] || "—"}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Xun & Gods footer strip */}
          <div className="xy-liuren-center-footer">
            {xunShou && <span className="liuren-foot-pill">旬首：{xunShou}</span>}
            {xunKong && <span className="liuren-foot-pill text-gold">旬空：{xunKong}</span>}
            {luXun && <span className="liuren-foot-pill">日禄：{luXun}</span>}
            {yiMa && <span className="liuren-foot-pill">驿马：{yiMa}</span>}
          </div>
        </div>
      </div>
    </div>
  );
};
