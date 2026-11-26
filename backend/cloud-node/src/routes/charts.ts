/**
 * 档案/模块域入口（B8-4）：真正的实现与装配在 src/charts/runtime.ts。
 * 保持 src/routes/*「一个域一个入口文件」的形状。
 */
export type { ChartsRuntime, ChartsRuntimeOptions } from "../charts/runtime.js";
export {
  CHARTS_ROUTE_KEYS,
  createChartsHandlers,
  createChartsRuntime,
  createChartsRuntimeWithDefaults,
} from "../charts/runtime.js";
