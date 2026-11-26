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

export async function fetchChart(params: any, _opts?: { cache?: boolean }): Promise<{ Result: any } | null> {
  const res: any = await calculateChartNative({
    kind: "astrology",
    name: "世俗盘",
    params: params || {},
    fullAstrology: true,
    chartDefaults: "derived",
  });
  const result = res && res.result;
  if (!result || !result.chart) throw new MundaneChartUnavailableError("原生起盘未返回星盘");
  return { Result: result };
}

export default { fetchChart };
