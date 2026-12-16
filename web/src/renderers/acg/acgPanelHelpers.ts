import { useEffect, useState } from "react";
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import * as AstroText from "../astroClassical/astroText.js";
import { ACG_ANGLE_CONST } from "../../platform/acg";

export interface AcgPanelProps {
  chart?: unknown;
  sourceChart?: unknown;
  dateStr?: string;
  timeStr?: string;
  zone?: string;
  lon?: number | string;
  lat?: number | string;
  referenceLayout?: boolean;
  active?: boolean;
}

export interface MundaneEvent {
  kind: string;
  jd: number;
  date: string;
  time: string;
  zone: string;
}

export const ACG_LINE_SOURCE_NOTE =
  "行星线按当前出生时地实时计算；数据不完整或暂未完成时将提示暂无数据。";
export const ACG_POINT_SOURCE_NOTE =
  "落点分析按地图所选位置实时计算；暂无对应数据时将提示暂无数据。";

export const MUNDANE_EVENT_ROUTE = "/location/acgevent";
export const MUNDANE_EVENTS: ReadonlyArray<readonly [string, string]> = [
  ["solar_eclipse", "下次日食"], ["lunar_eclipse", "下次月食"],
  ["newmoon", "下次新月"], ["fullmoon", "下次满月"],
  ["aries_ingress", "春分入境"], ["cancer_ingress", "夏至入境"],
  ["libra_ingress", "秋分入境"], ["capricorn_ingress", "冬至入境"],
];
export const MUNDANE_EVENT_LABEL: Record<string, string> = Object.fromEntries(
  MUNDANE_EVENTS.map(([k, cn]) => [k, cn]),
);

export const acgGlyph = (key: string): string =>
  (AstroText.AstroMsg && (AstroText.AstroMsg as Record<string, string>)[key]) || "";

export function unwrapAcgRpcResult(response: unknown): unknown {
  if (response && typeof response === "object" && !Array.isArray(response) && "Result" in response) {
    const wrapped = (response as Record<string, unknown>).Result;
    if (wrapped !== undefined) return wrapped;
  }
  return response;
}

export function isRealMundaneEvent(value: unknown): value is MundaneEvent {
  const obj = value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
  if (!obj) return false;
  if (typeof obj.kind !== "string" || !obj.kind) return false;
  if (typeof obj.date !== "string" || !/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(obj.date)) return false;
  if (typeof obj.time !== "string" || !/^\d{2}:\d{2}:\d{2}$/.test(obj.time)) return false;
  if (typeof obj.jd !== "number" || !Number.isFinite(obj.jd)) return false;
  return true;
}

export function mappingAngle(angle: string): "mc" | "ic" | "asc" | "desc" {
  if (ACG_ANGLE_CONST.mc === angle) return "mc";
  if (ACG_ANGLE_CONST.ic === angle) return "ic";
  if (ACG_ANGLE_CONST.asc === angle) return "asc";
  return "desc";
}

export function useNativeAcg(hostData: unknown, params: Record<string, unknown> | null) {
  const [state, setState] = useState<{ data: Record<string, unknown> | null; error: string | null; pending: boolean }>({
    data: null, error: null, pending: false,
  });
  useEffect(() => {
    if (hostData || !params) {
      setState({ data: null, error: null, pending: false });
      return undefined;
    }
    let cancelled = false;
    setState({ data: null, error: null, pending: true });
    invokeUniversalBackendRpc<unknown>("/location/acg", params)
      .then((response) => {
        if (cancelled) return;
        const payload = unwrapAcgRpcResult(response);
        if (payload && typeof payload === "object" && !Array.isArray(payload)) {
          setState({ data: payload as Record<string, unknown>, error: null, pending: false });
        } else {
          setState({ data: null, error: "暂未取到 ACG 结果", pending: false });
        }
      })
      .catch((reason) => {
        if (cancelled) return;
        setState({ data: null, error: reason instanceof Error ? reason.message : String(reason), pending: false });
      });
    return () => { cancelled = true; };
  }, [hostData, params]);
  return state;
}
