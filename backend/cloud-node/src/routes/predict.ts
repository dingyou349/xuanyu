/**
 * 预测代理域入口（B8-4）：实现与装配在 src/predict/runtime.ts。
 */
export type { PredictRuntime, PredictRuntimeOptions } from "../predict/runtime.js";
export {
  PREDICT_ROUTE_KEYS,
  ENDPOINT_PATHS,
  METHOD_PATHS,
  PD_KEYS,
  createPredictRuntime,
  predictiveArgs,
} from "../predict/runtime.js";
