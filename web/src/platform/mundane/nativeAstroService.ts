/**
 * [mobile] 世俗占星（mundane）适配层 —— 原版 `services/astro` 的 `fetchChart` 等价入口。
 *
 * 原版：`fetchChart(params, { cache: true })` → `{ Result: <chart Result> }`（MundaneMain 的
 * `chartAtMoment` 与择日「时势合参」共用）。移动端走本仓 Rust `calculate_chart(astrology)`，
 * 返回同形 `{ Result }`，绝不本地近似起盘。
 */
import { calculateChartNative } from "../tauriBridge";

export class MundaneChartUnavailableError extends Error {
  constructor(reason: string) {
    super(`需后端：起盘端点不可用（${reason}）`);
    this.name = "MundaneChartUnavailableError";
  }
}

export interface MundaneChartPayload {
  chart: Record<string, unknown>;
  [key: string]: unknown;
}

interface NativeChartEnvelope {
  result?: MundaneChartPayload | null;
}

export async function fetchChart(
  params: Record<string, unknown> | object | null | undefined,
  _opts?: { cache?: boolean },
): Promise<{ Result: MundaneChartPayload } | null> {
  const res = await calculateChartNative<NativeChartEnvelope>({
    kind: "astrology",
    name: "世俗盘",
    params: (params && typeof params === "object" ? params : {}) as Record<string, unknown>,
    fullAstrology: true,
    chartDefaults: "derived",
  });
  const result = res && res.result;
  if (!result || !result.chart) throw new MundaneChartUnavailableError("原生起盘未返回星盘");
  return { Result: result };
}
