/**
 * 温启「直接显示上次的盘」（对齐原版 utils/bootChartRestore.js `horosa_boot_chart_restore_v1`）。
 *
 * 原版把「出盘参数快照」落盘，启动时按快照重放 fetchByChartData；本端已有本地档案库
 * （src/archive），保存过的盘本就有完整记录 —— 因此本端存的是**档案指针**（localId），
 * 恢复走既有 `route.localId → archiveRepository.getLocal → show()` 同一条路径，
 * 零平行实现、无需重算、离线可恢复。
 *
 * 安全网（与原版同）：7 天窗、坏档当无快照、仅桌面壳（Tauri）、kill-switch
 * `horosa.perf.bootChartRestore`（默认开，写 "0" 关闭）。
 */
export const BOOT_RESTORE_KEY = "horosa.boot.lastChart.v1";
export const BOOT_RESTORE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const KILL_SWITCH_KEY = "horosa.perf.bootChartRestore";

export interface BootPointer {
  at: number;
  localId: string;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** 落盘「上次打开的本地面盘」指针（写失败静默：温启是增益功能，不阻断出盘）。 */
export function saveBootPointer(localId: string, now: number = Date.now()): boolean {
  if (!localId) return false;
  try {
    storage()?.setItem(BOOT_RESTORE_KEY, JSON.stringify({ at: now, localId }));
    return true;
  } catch {
    return false;
  }
}

/** 读指针：坏档/缺字段/超过 7 天 → null（并顺手清掉坏档）。 */
export function readBootPointer(now: number = Date.now()): BootPointer | null {
  const raw = (() => {
    try {
      return storage()?.getItem(BOOT_RESTORE_KEY) ?? null;
    } catch {
      return null;
    }
  })();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.localId !== "string" || !parsed.localId) return null;
    if (typeof parsed.at !== "number" || !Number.isFinite(parsed.at)) return null;
    if (now - parsed.at > BOOT_RESTORE_MAX_AGE_MS || parsed.at > now + 60_000) return null;
    return { at: parsed.at, localId: parsed.localId };
  } catch {
    clearBootPointer();
    return null;
  }
}

export function clearBootPointer(): void {
  try {
    storage()?.removeItem(BOOT_RESTORE_KEY);
  } catch {
    /* 忽略 */
  }
}

/** kill-switch：默认开；显式写 "0" 关闭（与原版 perfFlags 语义一致）。 */
export function bootChartRestoreEnabled(): boolean {
  try {
    return storage()?.getItem(KILL_SWITCH_KEY) !== "0";
  } catch {
    return true;
  }
}

/**
 * 是否应在启动时恢复：仅桌面壳 + 开关开 + 当前没有深链路由 + 指针在 7 天内。
 * 返回指针表示应恢复，null 表示不恢复。
 */
export function shouldRestoreBoot(opts: {
  isDesktop: boolean;
  hasRouteHash: boolean;
  now?: number;
}): BootPointer | null {
  if (!opts.isDesktop) return null;
  if (!bootChartRestoreEnabled()) return null;
  if (opts.hasRouteHash) return null;
  return readBootPointer(opts.now);
}
