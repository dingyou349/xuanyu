import { Table as SharedTable } from "@/components/ui/table";
import { Card } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader } from "@/components/shared/SectionHeader";
import React, { useState } from "react";
import { DIZHI, YAO_TO_WUXING, mansionByIdx } from "../../platform/yanqin/yanqinConst.js";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import type { YanqinCast, YanqinMansion } from "./xianqinTypes";

export const BORDER = "var(--xy-border)";
export const MUTED = "var(--xy-text-muted)";
export const ACCENT = "var(--xy-accent)";
export const TEXT = "var(--xy-text)";
export const SUCCESS = "var(--xy-success)";
export const WARNING = "var(--xy-warning)";
export const DANGER = "var(--xy-danger)";

export const WUXING_COLOR: Record<string, string> = {
  木: "var(--horosa-bazi-wood)",
  火: "var(--horosa-bazi-fire)",
  土: "var(--horosa-bazi-earth)",
  金: "var(--horosa-bazi-metal)",
  水: "var(--horosa-bazi-water)",
};
export const NATURE_COLOR: Record<string, string> = {
  大吉: SUCCESS,
  吉: SUCCESS,
  半吉: SUCCESS,
  半吉半凶: WARNING,
  凶: DANGER,
  大凶: DANGER,
};
export const TONE_COLOR: Record<string, string> = {
  best: SUCCESS,
  good: SUCCESS,
  mid: WARNING,
  bad: DANGER,
  worst: DANGER,
};
export const TONE_LABEL: Record<string, string> = {
  best: "极得地·大化吉",
  good: "得地·吉",
  mid: "平/视禽而定",
  bad: "失位·凶弱",
  worst: "极凶",
};
export const MONTHS = ["正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "冬", "腊"];
export const MISSING = "暂无数据";

export const YANFA_CARD = `${INFO_CARD} mb-2 gap-1`;
export const NOTE_CLS = "text-[11px] leading-[1.7] text-xy-text-muted";
export const KV_CLS = "text-[12.5px] leading-[1.9] text-xy-text";
export const DIVIDER_CLS = "my-1.5 border-t border-xy-border";
export const CHIP_ROW_CLS = "flex flex-wrap items-center gap-x-2.5 gap-y-1.5";
export const PILL_CLS = "rounded-[10px] px-2 py-px text-xs whitespace-nowrap";

const YAO_WUXING_MAP = YAO_TO_WUXING as Record<string, string>;

export function mansionColor(mansion: YanqinMansion | null | undefined): string {
  if (!mansion) return MUTED;
  return WUXING_COLOR[YAO_WUXING_MAP[mansion.yao]] || MUTED;
}

export function pillColorStyle(color: string): React.CSSProperties {
  return {
    color,
    background: `color-mix(in srgb, ${color} 7%, var(--xy-surface-raised))`,
  };
}

export function renderXqChip(label: string, mansion: YanqinMansion | null | undefined) {
  if (!mansion) {
    return (
      <span className="xq-chip inline-flex items-center gap-1 text-xs" data-xq-chip={label} key={label}>
        <span className="text-[11px] text-xy-text-muted">{label}</span>
        <span className={`${PILL_CLS} italic`} style={pillColorStyle(MUTED)}>{MISSING}</span>
      </span>
    );
  }
  return (
    <span className="xq-chip inline-flex items-center gap-1 text-xs" data-xq-chip={label} key={label}>
      <span className="text-[11px] text-xy-text-muted">{label}</span>
      <span className={PILL_CLS} style={pillColorStyle(mansionColor(mansion))}>{mansion.name}</span>
    </span>
  );
}

/** 子页签：统一下划线/分段切换条 + 仅激活项惰性渲染。 */
export function XqTabs({ items, defaultValue, value, onChange, render, label = "仙禽分册" }: {
  items: Array<{ key: string; label: string }>;
  defaultValue?: string;
  value?: string;
  onChange?: (k: string) => void;
  render: (key: string) => React.ReactNode;
  label?: string;
}) {
  const [inner, setInner] = useState<string>(defaultValue ?? items[0].key);
  const active = value !== undefined ? value : inner;
  const select = (k: string) => { if (value === undefined) { setInner(k); } onChange?.(k); };
  return (
    <Tabs className="gap-0" value={active} onValueChange={select}>
      <TabsList
        variant={items.length <= 5 ? "segmented" : "line"}
        shape="rounded"
        fill={items.length <= 5}
        activateOnFocus
        className="xianqin-subtabs mb-2"
        aria-label={label}
      >
        {items.map((it) => <TabsTrigger key={it.key} value={it.key}>{it.label}</TabsTrigger>)}
      </TabsList>
      {/* Keep the active renderer in the same React position: 星禽 and 运限
          share XianQinMainSections and its fetched result across a switch. */}
      <TabsContent keepMounted value={active} className="text-inherit">{render(active)}</TabsContent>
      {items.filter((it) => it.key !== active).map((it) =>
        <TabsContent keepMounted key={it.key} value={it.key} className="text-inherit" />)}
    </Tabs>
  );
}

/** 轻量表格（仅展示）。 */
export function XqTable({ head, rows }: { head: string[]; rows: Array<Array<React.ReactNode>> }) {
  return (
    <SharedTable density="compact" containerProps={{ role: "region", tabIndex: 0, "aria-label": "数据表，可横向滚动" }} className="w-full">
      <thead>
        <tr>
          {head.map((h, i) => (
            <th key={i} className="text-left font-medium text-xy-text-muted">{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (
              <td key={j}>{c}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </SharedTable>
  );
}

export function NoTimeCard() {
  return (
    <Card size="sm" className={YANFA_CARD} data-inspector-section="">
      <div className={NOTE_CLS}>
        {MISSING}：请传入出生 / 目标时间（dateStr/timeStr 或 chart.params.date/time）；演法诸法取该时间起算。
        流派与高级开关在左栏「演法设置」。
      </div>
    </Card>
  );
}

const R_OUT = 150;
const R_IN = 96;
const R_LABEL = 122;
const CX = 160;
const CY = 160;

function polar(r: number, angDeg: number): [number, number] {
  const a = ((angDeg - 90) * Math.PI) / 180;
  return [CX + r * Math.cos(a), CY + r * Math.sin(a)];
}
function branchAngle(idx: number) { return idx * 30; }

function YanQinChartSvg({ cast, me, they }: {
  cast: YanqinCast | null;
  me: YanqinMansion | null;
  they: YanqinMansion | null;
}) {
  if (!cast || !cast.ziStart) return null;
  const ziIdx = cast.ziStart.idx;
  const cells = (DIZHI as string[]).map((zhi, i) => ({
    zhi,
    i,
    mansion: mansionByIdx(((ziIdx - 1 + i) % 28) + 1) as YanqinMansion,
  }));
  const hourB = cast.hourBranch;
  const meName = me ? me.name : null;
  const theyName = they ? they.name : null;
  return (
    <svg viewBox="0 0 320 320" width="100%" className="mx-auto block max-w-[340px]" role="img" aria-label="圆形演禽盘">
      <circle cx={CX} cy={CY} r={R_OUT} fill="var(--xy-surface-raised)" stroke={BORDER} strokeWidth="1" />
      <circle cx={CX} cy={CY} r={R_IN} fill="var(--xy-surface)" stroke={BORDER} strokeWidth="1" />
      {cells.map((c) => {
        const a0 = branchAngle(c.i) - 15;
        const a1 = branchAngle(c.i) + 15;
        const [x0o, y0o] = polar(R_OUT, a0);
        const [x1o, y1o] = polar(R_OUT, a1);
        const [x0i, y0i] = polar(R_IN, a0);
        const [x1i, y1i] = polar(R_IN, a1);
        const [lx, ly] = polar(R_LABEL, branchAngle(c.i));
        const [zx, zy] = polar(R_IN - 12, branchAngle(c.i));
        const color = mansionColor(c.mansion);
        const isHour = c.i === hourB;
        const isMe = Boolean(meName && c.mansion.name === meName);
        const isThey = Boolean(theyName && c.mansion.name === theyName);
        const stroke = isMe ? SUCCESS : isThey ? DANGER : isHour ? ACCENT : "none";
        return (
          <g key={c.zhi}>
            <path
              d={`M${x0i},${y0i} L${x0o},${y0o} A${R_OUT},${R_OUT} 0 0 1 ${x1o},${y1o} L${x1i},${y1i} A${R_IN},${R_IN} 0 0 0 ${x0i},${y0i} Z`}
              fill={isHour ? ACCENT : "none"}
              fillOpacity={0.06}
              stroke={stroke}
              strokeWidth={isMe || isThey ? 2 : 1.5}
              strokeDasharray={isThey && !isMe ? "4 2" : undefined}
            />
            <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize="12" fill={color} fontWeight={isHour ? 700 : 500}>
              {c.mansion.name[0]}{c.mansion.name[2]}
            </text>
            <text x={zx} y={zy} textAnchor="middle" dominantBaseline="middle" fontSize="10" fill={MUTED}>{c.zhi}</text>
          </g>
        );
      })}
      <text x={CX} y={CY - 8} textAnchor="middle" fontSize="12" fill={TEXT}>{cast.ganzhi}日</text>
      <text x={CX} y={CY + 10} textAnchor="middle" fontSize="11" fill={MUTED}>{cast.yuan}元{cast.jiang}将</text>
      <text x={CX} y={CY + 27} textAnchor="middle" fontSize="10" fill={MUTED}>
        <tspan fill={SUCCESS}>我实线</tspan> · <tspan fill={DANGER}>彼虚线</tspan>
      </text>
    </svg>
  );
}

export function YanQinChartCard({ cast, me, they }: {
  cast: YanqinCast | null;
  me: YanqinMansion | null;
  they: YanqinMansion | null;
}) {
  const title = cast && cast.hourBranch !== null ? `圆形演禽盘 · ${(DIZHI as string[])[cast.hourBranch]}时` : "圆形演禽盘";
  return (
    <Card size="sm" className={YANFA_CARD} data-inspector-section="">
      <SectionHeader title={title} titleAs="h4" />
      {cast ? <YanQinChartSvg cast={cast} me={me} they={they} /> : <div className={NOTE_CLS}>{MISSING}：无起禽结果。</div>}
    </Card>
  );
}
