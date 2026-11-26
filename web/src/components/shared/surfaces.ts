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

export type SurfaceTone = keyof typeof SURFACE_TONES;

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
 * 聚焦环走共享 ring，禁用态降低透明度。
 */
export const FIELD_BOX =
  "flex items-center gap-1.5 bg-xy-control-surface border border-[color:var(--xy-control-border,var(--xy-border))] transition-all duration-150 shadow-xs focus-within:border-ring focus-within:ring-1 focus-within:ring-ring";

/** 输入框禁用态附加类。 */
export const FIELD_BOX_DISABLED = "opacity-40 pointer-events-none bg-xy-surface-sunken";

/** 输入框尺寸（外框高度 + 内边距 + 圆角 + 字级）。 */
export const FIELD_SIZE: Record<FieldSize, string> = {
  small: "h-7 px-2 text-xs rounded-md",
  default: "h-8 px-2.5 text-xs rounded-lg",
  large: "h-10 px-3.5 text-sm rounded-xl",
};

/** 数字输入框尺寸（右侧留给步进按钮，故左右内边距不对称）。 */
export const FIELD_SIZE_NUMBER: Record<FieldSize, string> = {
  small: "h-7 text-xs rounded-md pl-2 pr-1",
  default: "h-8 text-xs rounded-lg pl-2.5 pr-1",
  large: "h-10 text-sm rounded-xl pl-3.5 pr-1.5",
};

/** Compact information card inset. Card owns its material, border and density. */
export const INFO_CARD = "min-w-0 px-(--card-spacing) [overflow-wrap:anywhere]";
