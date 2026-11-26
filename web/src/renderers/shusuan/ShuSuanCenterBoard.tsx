import React from "react";
import {
  SCHOOL_NAV,
  type ShuSuanSchool,
} from "./shusuanConstants";

export interface ShuSuanCenterBoardProps {
  activeSchool: ShuSuanSchool;
  dateStr: string;
  timeStr: string;
  ke: string;
  pillars: Array<{ key: string; label: string; ganzhi: string }>;
  shaozi: Record<string, any>;
  full: Record<string, any>;
  tieban: Record<string, any>;
  fendjing: Record<string, any>;
  beiji: Record<string, any>;
  nanji: Record<string, any>;
  chunzi: Record<string, any>;
  canping: Record<string, any>;
  heluo: Record<string, any>;
  zhengchuan: Record<string, any>;
  selectedPalace: string;
  setSelectedPalace: (palace: string) => void;
}

/**
 * 数算中主舞台（严禁造假契约）。
 *
 * ShuSuanBoard 仅在参评数（canping）取得星阙原版 Rust 实算结果时才把本组件
 * 挂载到中主舞台。历史上为其余门派准备的整套分支属于"仅被路由屏蔽"的死代码，
 * 其中写死了条文号 / 卦名 / 刻数 / 总诀等假值，现已整体删除；
 * 无 Rust 实算端点的门派一律只显示明确的"未取数"状态，不提供任何示例盘面。
 */
export function ShuSuanCenterBoard({
  activeSchool,
  dateStr,
  timeStr,
  pillars,
  canping,
}: ShuSuanCenterBoardProps) {
  if (activeSchool !== "canping") {
    const label = SCHOOL_NAV.find((s) => s.id === activeSchool)?.label || String(activeSchool);
    return (
      <article className="horosa-taixuan-board horosa-kinastro-board">
        <div className="horosa-huangji-board-header">
          <div>
            <h2 className="horosa-taixuan-title">{label}</h2>
          </div>
          <div className="horosa-huangji-board-time">
            {dateStr} {timeStr}
          </div>
        </div>
        <p role="status" style={{ marginTop: 8, fontSize: 12.5, lineHeight: 1.6 }}>
          该门派没有 Rust 实算输出（本仓引擎只提供邵子参评数）：本面板未取数，不提供示例盘面、条文或卦名。
        </p>
      </article>
    );
  }

  // 7. 邵子参评数中主舞台（唯一已接线的门派：只渲染原生实算输出）
  const bm = canping.benming || {};
  const bv = bm.verses || {};
  return (
    <article className="horosa-taixuan-board horosa-kinastro-board horosa-canping-board">
      <div className="horosa-huangji-board-header">
        <div>
          <h2 className="horosa-taixuan-title">邵子参评数</h2>
        </div>
        <div className="horosa-huangji-board-time">
          {dateStr} {timeStr}
        </div>
      </div>

      <div className="horosa-kinastro-meta-grid">
        <div>
          <span>部别</span>
          <strong>{canping.element} · {canping.partName}</strong>
        </div>
        <div>
          <span>日宫支</span>
          <strong>{canping.dayPalaceBranch}</strong>
        </div>
        <div>
          <span>命宫</span>
          <strong>{canping.mingGong}</strong>
        </div>
        <div>
          <span>顺数 / 逆数</span>
          <strong>{bm.shun} / {bm.ni}</strong>
        </div>
        <div>
          <span>本命数·顺</span>
          <strong>{bv.numShun}</strong>
        </div>
        <div>
          <span>本命数·逆</span>
          <strong>{bv.numNi}</strong>
        </div>
      </div>

      <div className="horosa-kinastro-pillar-grid">
        {pillars.map((item) => (
          <div className="horosa-shenyishu-pillar-card" key={item.key}>
            <span>{item.label}</span>
            <strong>{item.ganzhi || "未取数"}</strong>
          </div>
        ))}
      </div>

      <div className="horosa-kinastro-feature-grid">
        <div className="horosa-kinastro-text-card">
          <span>顺 · 本命岁运</span>
          <strong>【{bv.numShun}】</strong>
          <p>{bv.textShun}</p>
        </div>
        <div className="horosa-kinastro-text-card">
          <span>逆 · 本命岁运</span>
          <strong>【{bv.numNi}】</strong>
          <p>{bv.textNi}</p>
        </div>
        <div className="horosa-kinastro-text-card">
          <span>大运排法</span>
          <strong>{canping.dayunRule === "baziStyle" ? "八字节气起运（同源）" :
            canping.dayunRule === "mingGongOne" ? "命宫顺行 · 一岁起运" : "命宫顺行 · 生日推起运"}</strong>
          <p>自 {canping.qiyunAge} 岁行运，大运步步推进。</p>
        </div>
      </div>
      <p className="horosa-kinastro-hint" role="note">
        逐岁流年已接入右栏「流年」页签（原生 shusuan/canping-liunian-series 实算）。
      </p>
    </article>
  );
}
