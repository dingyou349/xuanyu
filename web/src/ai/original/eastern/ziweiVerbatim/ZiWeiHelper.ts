/**
 * 东方命理/数术族 AI 快照 · 基于原版模块并作本仓适配（task-23）
 *
 * 来源（相对 astrostudyui/src）：components/ziwei/ZiWeiHelper.js
 * 源文件 sha256：0891dc79758ab07ff25b49fe6c349884572805b6c2edc008f41d5dab2ebf647f
 * 初始生成命令：node scripts/ai-oracle/extract-eastern-snapshots.mjs ziweihelper（重跑会覆盖后续适配）
 *
 * 适配：本仓路径引用及流曜配置由 require 改为静态导入，以兼容浏览器 ESM。
 * 严禁造假：不新造字段、不补默认值。
 */
// @ts-nocheck —— 基于原版 JS，保留原缩进与宽松比较。

export * from "./ziweiHelperBase";
export * from "./ziweiHelperFlow";
