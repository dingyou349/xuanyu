import {
  DAY_BOUNDARY_AFTER23,
  DAY_BOUNDARY_AFTER24,
  LATE_ZI_HOUR_NEXT_DAY,
  LATE_ZI_HOUR_TODAY,
  normalizeDayBoundary,
  normalizeLateZiHourMode,
} from "../yizhangjing/dayBoundary.js";
import {
  ZERI_SNAPSHOT_EXPLAIN_ROWS_DEFAULT,
  ZERI_SNAPSHOT_EXPLAIN_ROWS_MAX,
  ZERI_SNAPSHOT_EXPLAIN_ROWS_MIN,
  ZERI_SNAPSHOT_MAX_ROWS_DEFAULT,
  ZERI_SNAPSHOT_MAX_ROWS_MAX,
  ZERI_SNAPSHOT_MAX_ROWS_MIN,
  normalizeZeriSnapshotExplainRows,
  normalizeZeriSnapshotMaxRows,
} from "../zeri/zeriSnapshotPrefs.js";

export const GLOBAL_SETUP_STORAGE_KEY = "globalSetup";
/** 设置写入后广播，供其它页面（工作台 / AI 面板）自行刷新说明文案。 */
export const GLOBAL_SETTINGS_EVENT = "xuanyu:global-settings-changed";

export type DayBoundary = "after23" | "after24";
export type LateZiHourMode = "nextDay" | "today";
export type GlobalWheelVisualStyle = "astrolabe" | "celestial_dark" | "classical";

export const LEGACY_WHEEL_VISUAL_KEY = "xuanyu.astro.wheelVisualStyle.v1";
export const WHEEL_VISUAL_EVENT = "xuanyu:astro-wheel-visual-change";
const WHEEL_VISUAL_VALUES: readonly GlobalWheelVisualStyle[] = ["astrolabe", "celestial_dark", "classical"];

export function normalizeWheelVisualStyle(raw: unknown): GlobalWheelVisualStyle {
  return typeof raw === "string" && (WHEEL_VISUAL_VALUES as readonly string[]).includes(raw)
    ? (raw as GlobalWheelVisualStyle)
    : "astrolabe";
}

export interface GlobalSettings {
  /** 日界点：23 点算第二天（默认）/ 24 点算第二天。 */
  dayBoundary: DayBoundary;
  /** 晚子时·时柱起干：次日日干起子时（默认）/ 今日日干起子时。 */
  lateZiHourMode: LateZiHourMode;
  /** 择日九宿主 + 天星 AI 快照「最多列出 N 段」。 */
  zeriSnapshotMaxRows: number;
  /** 该快照「前 N 段附判读树」，0 = 不附。 */
  zeriSnapshotExplainRows: number;
  /** 全站西洋星盘统一视觉皮肤：天球仪（默认）/ 星曜暗盘 / 古典细线。 */
  wheelVisualStyle: GlobalWheelVisualStyle;
}

export const GLOBAL_SETTINGS_LIMITS = {
  zeriSnapshotMaxRows: {
    min: ZERI_SNAPSHOT_MAX_ROWS_MIN as number,
    max: ZERI_SNAPSHOT_MAX_ROWS_MAX as number,
    fallback: ZERI_SNAPSHOT_MAX_ROWS_DEFAULT as number,
  },
  zeriSnapshotExplainRows: {
    min: ZERI_SNAPSHOT_EXPLAIN_ROWS_MIN as number,
    max: ZERI_SNAPSHOT_EXPLAIN_ROWS_MAX as number,
    fallback: ZERI_SNAPSHOT_EXPLAIN_ROWS_DEFAULT as number,
  },
} as const;

const GLOBAL_SETTINGS_DEFAULTS: GlobalSettings = {
  dayBoundary: DAY_BOUNDARY_AFTER23,
  lateZiHourMode: LATE_ZI_HOUR_NEXT_DAY,
  zeriSnapshotMaxRows: ZERI_SNAPSHOT_MAX_ROWS_DEFAULT,
  zeriSnapshotExplainRows: ZERI_SNAPSHOT_EXPLAIN_ROWS_DEFAULT,
  wheelVisualStyle: "astrolabe",
};

function storage(): Storage | null {
  if (typeof localStorage === "undefined") return null;
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/** 读原始对象：解析失败 / 非对象一律当空对象，绝不抛错打断渲染。 */
export function readRawGlobalSetup(): Record<string, unknown> {
  const store = storage();
  if (!store) return {};
  try {
    const raw = store.getItem(GLOBAL_SETUP_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function readGlobalSettings(): GlobalSettings {
  const raw = readRawGlobalSetup();
  let visualRaw = raw.wheelVisualStyle;
  if (visualRaw === undefined) {
    const store = storage();
    if (store) {
      try {
        visualRaw = store.getItem(LEGACY_WHEEL_VISUAL_KEY) ?? undefined;
      } catch {
        /* ignore */
      }
    }
  }
  return {
    dayBoundary: normalizeDayBoundary(raw.dayBoundary),
    lateZiHourMode: normalizeLateZiHourMode(raw.lateZiHourMode),
    zeriSnapshotMaxRows: normalizeZeriSnapshotMaxRows(raw.zeriSnapshotMaxRows),
    zeriSnapshotExplainRows: normalizeZeriSnapshotExplainRows(raw.zeriSnapshotExplainRows),
    wheelVisualStyle: normalizeWheelVisualStyle(visualRaw),
  };
}

/**
 * 写设置（部分字段即可）：与已有对象合并，保留所有未知键，写完广播事件。
 * 返回值是合并并夹取之后的完整设置，调用方直接拿去 setState 即可。
 */
export function writeGlobalSettings(patch: Partial<GlobalSettings>): GlobalSettings {
  const current = readGlobalSettings();
  const next: GlobalSettings = {
    dayBoundary: normalizeDayBoundary(patch.dayBoundary ?? current.dayBoundary),
    lateZiHourMode: normalizeLateZiHourMode(patch.lateZiHourMode ?? current.lateZiHourMode),
    zeriSnapshotMaxRows: normalizeZeriSnapshotMaxRows(
      patch.zeriSnapshotMaxRows ?? current.zeriSnapshotMaxRows,
    ),
    zeriSnapshotExplainRows: normalizeZeriSnapshotExplainRows(
      patch.zeriSnapshotExplainRows ?? current.zeriSnapshotExplainRows,
    ),
    wheelVisualStyle: normalizeWheelVisualStyle(
      patch.wheelVisualStyle ?? current.wheelVisualStyle,
    ),
  };
  const store = storage();
  if (store) {
    try {
      store.setItem(GLOBAL_SETUP_STORAGE_KEY, JSON.stringify({ ...readRawGlobalSetup(), ...next }));
      store.setItem(LEGACY_WHEEL_VISUAL_KEY, next.wheelVisualStyle);
    } catch {
      // 隐私模式下配额为 0：设置只在本次会话生效，不抛错。
    }
  }
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent(GLOBAL_SETTINGS_EVENT, { detail: next }));
      if (patch.wheelVisualStyle !== undefined) {
        window.dispatchEvent(new Event(WHEEL_VISUAL_EVENT));
      }
    } catch {
      // CustomEvent 缺失（极老 WebView）时静默降级：各技法仍会在下次排盘直读存储。
    }
  }
  return next;
}

/** 恢复默认：只重置这四个键，同对象里的其它历史键保持不动。 */
export function resetGlobalSettings(): GlobalSettings {
  return writeGlobalSettings(GLOBAL_SETTINGS_DEFAULTS);
}

/** 一句话摘要（供弹窗说明 / 通知文案复用）。 */
export function globalSettingsSummary(settings: GlobalSettings = readGlobalSettings()): string {
  const boundary = settings.dayBoundary === DAY_BOUNDARY_AFTER24 ? "24 点算第二天" : "23 点算第二天";
  const lateZi = settings.lateZiHourMode === LATE_ZI_HOUR_TODAY ? "今日日干起子时" : "次日日干起子时";
  return (
    boundary +
    " · " +
    lateZi +
    " · 择日摘要 " +
    settings.zeriSnapshotMaxRows +
    " 段/" +
    settings.zeriSnapshotExplainRows +
    " 段推演脉络"
  );
}
