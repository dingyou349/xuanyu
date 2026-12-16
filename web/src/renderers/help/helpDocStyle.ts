/**
 * 各技法「操作手册」帮助页 · 共享样式令牌（中性表述，纯展示零后端）。
 *
 * 内容结构沿用原版 PC 应用 astrostudyui/src/components/help/helpDocStyle.js：
 * 保留导出 API 和正文，排版尺寸与 HelpBook 共用 styles/v2/help-prose.css。
 * 所有 *HelpDoc 组件统一用本样式，保证帮助弹窗视觉一致、美观。
 * 绝不在内容里写章节号「§」或来源书名/软件名。
 */
import type { CSSProperties, ReactNode } from "react";

// 一律用主题 token（--xy-*）：--horosa-muted / --horosa-border 并非全局定义，取不到时
// 会落到中性灰兜底；--horosa-gold 是固定金，浅色主题下对比度偏低。
export const MUTED = "var(--xy-text-muted)";
const BORDER = "var(--xy-border)";
const GOLD = "var(--xy-accent)";
export const h: CSSProperties = { fontWeight: 700, fontSize: "var(--xy-help-heading-compact)", margin: "10px 0 3px" };
export const p: CSSProperties = { margin: "0 0 5px", lineHeight: "var(--xy-help-paragraph-leading)" };
export const ul: CSSProperties = { margin: "0 0 6px", paddingLeft: 18 };
export const li: CSSProperties = { margin: "0 0 3px", lineHeight: "var(--xy-help-list-leading)" };
export const card: CSSProperties = { border: "1px solid var(--xy-border)", borderRadius: "var(--xy-help-card-radius)", padding: "var(--xy-help-card-padding)", margin: "0 0 7px" };
export const ct: CSSProperties = { fontWeight: 700, marginBottom: 2 };
export const pm: CSSProperties = { ...p, color: MUTED };
export const mutedText: CSSProperties = { color: MUTED };
// The dialog and chapter body own scrolling; prose sections must not add a second viewport.
export const body: CSSProperties = { fontSize: "var(--xy-help-size)", lineHeight: "var(--xy-help-leading)" };
export const title: CSSProperties = { fontWeight: 800, fontSize: 14, marginBottom: 4 };
const wrap: CSSProperties = { marginTop: 6, borderTop: "1px solid var(--xy-border)", paddingTop: 8 };
/** 占位：组件内自渲染键值行，避免 JSX 在 .js 里。 */
const kv = (k: string, v: ReactNode) => ({ k, v });
