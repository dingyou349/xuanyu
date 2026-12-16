export type QimenOverlayOptions = {
  showJiGan: boolean;
  showTianQin: boolean;
  tuiYanView: "off" | "fan" | "zhuan";
  tuiYanGong: string;
  showJianChu: boolean;
};

export interface QimenCellOverlayData {
  jiTianGan?: string;
  jiDiGan?: string;
  tianQin?: boolean;
  tuiYanTags?: string[];
}

type Rows = [string, string][];
export interface QimenOverlayPan {
  jiGan?: { gan: string; diNum: number; tianNum: number; show: boolean; tianQin: boolean };
  tuiYan?: {
    view: "fan" | "zhuan";
    gong: string;
    gongLabel: string;
    start: number;
    fan: { up: { num: number; gan: string }[]; down: { num: number; gan: string }[]; fuyin: boolean } | null;
    zhuan: { kong: { from: number; to: number }[]; daFuyin: boolean; startXianTian: number } | null;
  };
}

export const QIMEN_OVERLAY_DEFAULTS: QimenOverlayOptions;
export const TUIYAN_VIEW_OPTIONS: { value: QimenOverlayOptions["tuiYanView"]; label: string }[];
export const TUIYAN_GONG_OPTIONS: { value: string; label: string }[];
export function normalizeQimenOverlayOptions(options?: Record<string, unknown>): Partial<QimenOverlayOptions>;
export function jiGanRows(ji?: QimenOverlayPan["jiGan"]): Rows;
export function tuiYanRows(tuiYan?: QimenOverlayPan["tuiYan"]): { title: string; rows: Rows; note: string } | null;
export function jiGanLines(ji?: QimenOverlayPan["jiGan"]): string[];
export function tuiYanLines(tuiYan?: QimenOverlayPan["tuiYan"]): string[];
export function anGanLines(anGan?: Record<string, string> | null, anZhi?: Record<string, string> | null, label?: string): string[];
