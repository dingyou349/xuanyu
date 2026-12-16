import type { Chart } from "../types";
import { validatePcChart } from "../pc/contract";

/** A saved PC result has a complete primary response, not a chart summary. */
export function pairSourceChart(input: unknown): Chart {
  const rec = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  if (rec.calculationFormat !== "pc-v1") return input as Chart;
  validatePcChart(input as Parameters<typeof validatePcChart>[0]);
  const { calculationFormat: _format, ...metadata } = rec;
  const result = rec.result && typeof rec.result === "object" ? (rec.result as Record<string, unknown>) : {};
  const primary = result.primary && typeof result.primary === "object" ? (result.primary as Record<string, unknown>) : {};
  const primaryInput = primary.input && typeof primary.input === "object" ? (primary.input as Record<string, unknown>) : {};
  const primaryResp = primary.response && typeof primary.response === "object" ? (primary.response as Record<string, unknown>) : {};
  const params = rec.params && typeof rec.params === "object" ? (rec.params as Record<string, unknown>) : {};
  // PC parameters retain source coordinate spelling here; the calculator normalizes it.
  return {
    ...metadata,
    kind: "astrology",
    params: { ...primaryInput, ...params },
    result: primaryResp.Result,
  } as unknown as Chart;
}
