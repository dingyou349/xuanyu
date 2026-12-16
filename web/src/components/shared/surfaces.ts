/**
 * 共用外壳常量：容器的背景 / 描边 / 圆角 / 色调 / 分隔线 / 输入框外框。
 *
 * 适用场景：任何「一块内容装进一个容器」的地方——卡片、面板、空态、抽屉外壳、
 * 输入框外框。此前 XQCard / XQPanel / XQEmptyState / XQDrawer / XQInput /
 * XQInputNumber 各写一遍同一组 `bg-xy-surface + border-xy-border + rounded-*`
 * （全量审计 32 处），改一处颜色要改六个文件，统一收到这里。
 * 新组件请引用常量，不要再手写这组类。
 *
 * 注意：这里只提供「Tailwind 令牌类」常量。`.xy-*` 旧类名不在此列——它们承载
 * styles/ 下页面级的后代选择器（例如 `.space-detail-tabs .xy-tabs`），
 * 必须由各组件保留，不能替换。
 */

/** 尺寸档，与 xq-ui 的 XQSize 同值；在此独立声明，避免 shared 反向依赖 xq-ui。 */
export type FieldSize = "small" | "default" | "large";

/** 面板色调 → 令牌类。键与 xq-ui 的 XQTone 对齐。 */
export const SURFACE_TONES = {
  default: "bg-xy-surface border-xy-border",
  raised: "bg-xy-surface-raised border-xy-border shadow-md",
  sunken: "bg-xy-surface-sunken border-xy-border/60",
  translucent: "bg-xy-surface border-xy-border",
} as const;

type SurfaceTone = keyof typeof SURFACE_TONES;

/** 通用面板外壳（XQPanel 用）。 */
export const PANEL_SHELL = "rounded-xl border p-4 text-xs text-xy-text";

/** 弹层面板（对话框 / 抽屉）的背景与字色。 */
export const OVERLAY_PANEL = "bg-xy-surface-raised border-xy-border text-xy-text";

/** 弹层正文滚动区（抽屉用；对话框/底部抽屉的留白由 .xy-overlay-body 负责）。 */
export const OVERLAY_BODY = "flex-1 overflow-y-auto p-5 text-xs text-xy-text";

/** 弹层页脚（抽屉用；`.xy-overlay-foot` 同理）。 */
export const OVERLAY_FOOT = "px-5 py-3 border-t border-xy-border bg-xy-surface-sunken/40";

/** 容器页眉下方的分隔线。 */
export const DIVIDER_B = "border-b border-xy-border";

/**
 * 输入框外框（XQInput / XQInputNumber 用）。
 * 静息态凹陷井，聚焦态抬升亮面 + 单一 2px 偏置聚焦环，禁用态降低透明度。
 */
export const FIELD_BOX =
  "flex items-center gap-1.5 bg-xy-surface-sunken border border-xy-control-border shadow-[var(--xy-control-shadow-well)] transition-[background-color,border-color,box-shadow] duration-[130ms] ease-(--xy-ease-snap) hover:border-[var(--xy-control-border-hover,var(--xy-border-strong))] focus-within:bg-xy-surface-raised focus-within:border-xy-accent focus-within:shadow-[inset_0_1px_0_var(--xy-specular-top)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--xy-control-focus,var(--xy-focus))";

/** 输入框禁用态附加类。 */
export const FIELD_BOX_DISABLED = "opacity-45 pointer-events-none bg-xy-surface-sunken shadow-none";

/** 输入框尺寸（外框高度 + 内边距 + 圆角 + 字级，严格对齐 32 / 36 / 40px 与 6 / 8px 圆角阶梯）。 */
export const FIELD_SIZE: Record<FieldSize, string> = {
  small: "h-8 px-2.5 text-[12.5px] rounded-sm",
  default: "h-9 px-3 text-[13px] rounded-md",
  large: "h-10 px-3.5 text-sm rounded-md",
};

/** 数字输入框尺寸（右侧留给步进按钮，故左右内边距不对称）。 */
export const FIELD_SIZE_NUMBER: Record<FieldSize, string> = {
  small: "h-8 text-[12.5px] rounded-sm pl-2.5 pr-1",
  default: "h-9 text-[13px] rounded-md pl-3 pr-1",
  large: "h-10 text-sm rounded-md pl-3.5 pr-1.5",
};

/** Compact information card inset. Card owns its material, border and density. */
export const INFO_CARD = "min-w-0 px-(--card-spacing) [overflow-wrap:anywhere]";

/** 顶部 / 行内轻提示条（替代各模块零散的 notice bar CSS）。 */
export const NOTICE_BANNER =
  "flex flex-none items-center gap-2 border-b border-xy-border bg-xy-surface px-(--xy-gutter) py-2 text-sm text-xy-text";

/** 通用横向工具条 / 筛选行。 */
const TOOLBAR_ROW = "flex flex-wrap items-center gap-2 min-w-0";

/** 紧凑表单与控制分区（替代零散的 10–40 行 panel/box CSS）。 */
const CONTROL_GROUP =
  "grid gap-2.5 min-w-0 rounded-xl border border-xy-border bg-xy-surface p-3 text-xs text-xy-text";

/** 细线分隔的区块容器。 */
export const SECTION_DIVIDER = "min-w-0 border-t border-xy-border pt-3";

/** 次要说明 / 辅助文字。 */
const META_TEXT = "text-xs leading-relaxed text-xy-text-muted";

/** 通用双列 / 自适应表单与卡片网格。 */
export const AUTO_GRID_COMPACT = "grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-2.5 items-stretch";
