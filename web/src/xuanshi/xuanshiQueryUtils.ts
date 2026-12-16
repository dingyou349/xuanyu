/**
 * Payload parsing and Traditional/Simplified script query helpers for XuanShi backend handlers.
 */

import { ensureScriptConverter, scriptQueryVariants } from "../locale/scriptMode";

export type XuanShiPayload = Record<string, unknown>;

export function asPayload(value: unknown): XuanShiPayload {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as XuanShiPayload)
    : {};
}

export function strField(payload: XuanShiPayload, ...keys: string[]): string {
  for (const key of keys) {
    const v = payload[key];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
}

export function rawStrField(payload: XuanShiPayload, ...keys: string[]): string {
  for (const key of keys) {
    const v = payload[key];
    if (typeof v === "string" && v) return v;
  }
  return "";
}

export function intField(payload: XuanShiPayload, fallback: number, ...keys: string[]): number {
  for (const key of keys) {
    const v = payload[key];
    if (v !== undefined && v !== null && v !== "") {
      const n = typeof v === "number" ? Math.trunc(v) : parseInt(String(v), 10);
      if (Number.isFinite(n)) return n;
    }
  }
  return fallback;
}

export function optIntField(payload: XuanShiPayload, ...keys: string[]): number | undefined {
  for (const key of keys) {
    const v = payload[key];
    if (v !== undefined && v !== null && v !== "") {
      const n = typeof v === "number" ? Math.trunc(v) : parseInt(String(v), 10);
      if (Number.isFinite(n)) return n;
    }
  }
  return undefined;
}

export function stringListField(payload: XuanShiPayload, arrayKey: string, singleKey?: string): string[] {
  const arrVal = payload[arrayKey];
  if (Array.isArray(arrVal)) {
    return arrVal.map((x) => String(x ?? "").trim()).filter(Boolean);
  }
  if (singleKey) {
    const altVal = payload[singleKey];
    if (Array.isArray(altVal)) {
      return altVal.map((x) => String(x ?? "").trim()).filter(Boolean);
    }
    const s = typeof altVal === "string" ? altVal.trim() : "";
    if (s && s !== "全部") return [s];
  }
  return [];
}

// Match the reference service's q + q_any contract while keeping the original
// field set and pagination for each endpoint.
export async function prepareQuery(payload: unknown): Promise<XuanShiPayload> {
  const p = asPayload(payload);
  const key = ["q", "keyword", "search_text", "query"].find(
    (name) => typeof p[name] === "string" && (p[name] as string).trim(),
  );
  if (!key && !Array.isArray(p.q_any)) return p;
  await ensureScriptConverter();
  if (key !== "q" || p.q_any !== undefined) return p;
  const qVal = typeof p.q === "string" ? p.q : "";
  const alts = scriptQueryVariants(qVal, { anyScript: true });
  return alts.length ? { ...p, q_any: alts } : p;
}

export function queryAlternatives(payload: XuanShiPayload, ...keys: string[]): string[] {
  const base = keys
    .map((key) => payload[key])
    .find((value): value is string => typeof value === "string" && Boolean(value.trim()));
  const extra: string[] = Array.isArray(payload.q_any)
    ? payload.q_any
        .map((value: unknown) => String(value ?? "").trim())
        .filter((value: string) => Boolean(value) && value.length <= 200)
    : [];
  const head = typeof base === "string" ? base.trim() : extra[0] || "";
  const generated = head && head.length <= 200 ? scriptQueryVariants(head, { anyScript: true }) : [];
  const alternatives: string[] = [head, ...extra, ...generated]
    .filter(Boolean)
    .map((value) => value.toLowerCase());
  return Array.from(new Set(alternatives)).slice(0, 6);
}

export const matchesAnyQuery = (text: string, alternatives: string[]) =>
  alternatives.some((query) => text.toLowerCase().includes(query));
