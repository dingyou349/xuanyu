/**
 * 订单域 HTTP 入口（B8-3b，B8-3c 起变薄）：处理器表与装配已上移到 src/orders/runtime.ts。
 *
 * 本文件只做再导出，保持 src/routes/*「一个域一个入口文件」的形状，同时让 B8-3b 的
 * 既有导入路径（../src/routes/orders.js）继续有效。装配入口见 runtime.ts 顶部注释：
 * 唯一入口是 createOrderRuntime()，它同时产出 handlers 与支付回调用的 sink。
 */

export type { OrderHandlerOptions, OrderRuntime } from "../orders/runtime.js";
export {
  DEFAULT_ORDER_RUNTIME,
  ORDER_HANDLERS,
  ORDER_SINK,
  createOrderHandlers,
  createOrderRuntime,
  createOrderSink,
} from "../orders/runtime.js";
