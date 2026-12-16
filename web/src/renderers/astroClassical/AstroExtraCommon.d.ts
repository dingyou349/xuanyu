/**
 * 类型声明：vendored 原版 `components/astro/AstroExtraCommon.js`（落盘为 .jsx，含 JSX 语法）。
 * 只声明古典页面板消费的导出；实现见 AstroExtraCommon.jsx（正文与原版逐字一致，来源见其文件头）。
 */
import type { CSSProperties, ReactNode } from "react";

export function unwrapResult(data: any): any;
export function symbolWithMeaning(id: string, showAstroMeaning?: any, category?: string): ReactNode;
export function planetName(id: string): string;
export const astroSymbolStyle: CSSProperties;
export function astroSymbol(id: string): ReactNode;
export function astroSymbolList(ids: string[], separator?: string): ReactNode;
export function signName(id: string): string;
export function fmtNum(value: any, digits?: number): string;
export function fmtDegree(item: any): string;
export function transitOrbDefault(): number;
export function natalClassicalParams(params: any): Record<string, any>;
export function chartParams(chartObj: any): Record<string, any>;
export const LOAD_RETRY_PARK_MS: number;
export function parkLoadFailure(inst: any, key: string): void;
export function clearLoadFailure(inst: any): void;
export function loadParked(inst: any, key: string): boolean;
export function chartRequestKey(chartObj: any, extra?: string): string;
export function paramsRequestKey(params: any): string;
export const cardStyle: CSSProperties;
export const gridStyle: CSSProperties;
export function SmallTable<Row extends object = Record<string, unknown>>(props: {
  columns: Array<{ key: string; title: ReactNode; render?: (value: unknown, row: Row, idx?: number) => ReactNode }>;
  rows: Row[];
  rowKey?: (row: Row, idx: number) => string | number;
  rowStyle?: (row: Row, idx: number) => CSSProperties | undefined;
  rowRef?: (node: HTMLTableRowElement | null, row: Row, idx: number) => void;
  scrollX?: boolean;
}): ReactNode;
