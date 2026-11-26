export interface SubPanelProps {
  chartParams: any;
  chart?: any;
}

// ─────────────────────────────────────────────────────────────────
// 1. 次限推运 (Secondary Progressions 一日一年法)
// ─────────────────────────────────────────────────────────────────
// Original Windows secondary/tertiary/minor: genuine Swiss positions and aspects.
// 规范实现位于 AstroSwissOriginalPanels（真实行星位置与相位）。
export { SwissProgressionPanel as SecondaryProgressionPanel } from '../AstroSwissOriginalPanels';

// ─────────────────────────────────────────────────────────────────
// 2/3. 赤纬推运与恒星推运
// 赤纬推运由 AstroDeclinationOriginalPanel（独立金标）承载，
// 恒星推运由 AstroSiderealProgressionPanel（47 岁差制、相位子集与真实推运盘）承载。
// ─────────────────────────────────────────────────────────────────
export { AstroDeclinationOriginalPanel as DeclinationProgressionPanel } from '../AstroDeclinationOriginalPanel';
export { AstroSiderealProgressionPanel as SiderealProgressionPanel } from '../AstroSiderealProgressionPanel';

// ─────────────────────────────────────────────────────────────────
// 4. 界运法 (Distributions through the Bounds / Terms)
// 原生瑞士星历 Asc 真实行度与 SignsAscTimeZ 上升时值表换算（绝无写死示例行）
// ─────────────────────────────────────────────────────────────────
export { AstroTermDistributionsPanel as DistributionsPanel } from '../AstroTermDistributionsPanel';

// ─────────────────────────────────────────────────────────────────
// 5. 年龄推进点 (Huber Age Point 72年生活时钟)
// 真实 Koch 十二宫位插值与连续合相穿越岁数计算（绝无静态估计）
// ─────────────────────────────────────────────────────────────────
export { AstroAgePointOriginalPanel as AgePointPanel } from '../AstroAgePointOriginalPanel';
