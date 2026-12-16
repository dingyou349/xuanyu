/**
 * [mobile] 图形星历（Graphic Ephemeris）取数适配 —— 原版 `UranianGraphicEphemeris.requestData`
 * 唯一取数：`request(`${Constants.ServerRoot}/astroextra/ephemeris`, { body, silent: true })`，
 * 逐日黄经（dailyPositions）由后端封 Swiss Ephemeris 实算（原版 astrostudy Python）。
 *
 * 桌面和移动原生环境通过 RPC 调用，浏览器通过本地服务代理调用同一 Rust 引擎。
 * 端点失败时抛错 → 面板显式「未取数」，不以估算/示意曲线顶替。
 */
import { invokeUniversalBackendRpc } from "../tauriBridge";

export interface GraphicEphemerisDailyRow {
  date: string;
  positions?: Record<string, { lon?: number | string | null }>;
  [key: string]: unknown;
}

class GraphicEphemerisUnavailableError extends Error {
  readonly endpoint: string;
  constructor(reason: string) {
    console.error("[graphicEphemerisRequest] /astroextra/ephemeris:", reason);
    super("暂无数据：历象服务暂未响应，请稍后重试");
    this.name = "GraphicEphemerisUnavailableError";
    this.endpoint = "/astroextra/ephemeris";
  }
}

/**
 * 取逐日黄经行（原版响应 `{ Result: { dailyPositions: [...] } }`，此处直接回 `dailyPositions`）。
 */
export async function fetchGraphicEphemerisDailyPositions(
  params: Record<string, unknown>,
): Promise<GraphicEphemerisDailyRow[]> {
  let res: { ResultCode?: number; Result?: { dailyPositions?: unknown } | null } | null;
  try {
    res = await invokeUniversalBackendRpc<{
      ResultCode?: number;
      Result?: { dailyPositions?: unknown } | null;
    } | null>("astroextra/ephemeris", params);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new GraphicEphemerisUnavailableError(`（${detail}）`);
  }
  if (!res || res.ResultCode !== 0 || res.Result === undefined || res.Result === null) {
    throw new GraphicEphemerisUnavailableError("（服务未返回结果）");
  }
  const daily = res.Result.dailyPositions;
  if (!Array.isArray(daily)) {
    throw new GraphicEphemerisUnavailableError("（服务未返回 dailyPositions）");
  }
  return daily as GraphicEphemerisDailyRow[];
}
