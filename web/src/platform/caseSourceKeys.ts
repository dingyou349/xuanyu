import { canonicalSourceValue, sourceSignature } from "../ai/sourceIdentity";

export const SMALL_DIVINATION_KEYS = ["xiaoliuren", "xiaochengtu", "feigong"] as const;
export type SmallDivinationKey = (typeof SMALL_DIVINATION_KEYS)[number];

type ChartIdentityLike = {
  id?: unknown;
  name?: unknown;
  calculatedAt?: unknown;
  result?: unknown;
} | null | undefined;

export function smallDivinationSourceKey(chart: ChartIdentityLike): string {
  return canonicalSourceValue([sourceSignature(chart), chart?.id, chart?.calculatedAt, chart?.result]);
}

export function sanshiCaseSourceKey(chart: ChartIdentityLike): string {
  return canonicalSourceValue([sourceSignature(chart), chart?.id, chart?.name, chart?.calculatedAt, chart?.result]);
}

export function taiyiCaseSourceKey(chart: ChartIdentityLike): string {
  return canonicalSourceValue([sourceSignature(chart), chart?.id, chart?.name, chart?.calculatedAt, chart?.result]);
}

export function huangjiCaseSourceKey(chart: ChartIdentityLike): string {
  return canonicalSourceValue([sourceSignature(chart), chart?.id, chart?.name, chart?.calculatedAt, chart?.result]);
}

export function guiceWorkspaceSourceKey(chart: { id?: unknown; calculatedAt?: unknown; result?: unknown }): string {
  return canonicalSourceValue([sourceSignature(chart), chart.id, chart.calculatedAt, chart.result]);
}
