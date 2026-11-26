// CalculationAdmission 的 TS 移植（backend/src/main/java/com/horosa/mobile/CalculationAdmission.java）。
// 语义：每 key 60 次 / 60s 固定窗口 + 全局并发上限 8（try-with-resources 许可）；超限一律 429。
import { apiErrors } from "../errors.js";

export const DEFAULT_ADMISSION_LIMIT = 60;
export const DEFAULT_ADMISSION_WINDOW_MS = 60_000;
export const DEFAULT_ADMISSION_MAX_KEYS = 10_000;
export const DEFAULT_ADMISSION_MAX_ACTIVE = 8;

export interface AdmissionPermit { release(): void; }

export interface CalculationAdmission {
  acquire(key: string): AdmissionPermit;
  /** 测试探针：当前活跃许可数。 */
  active(): number;
}

export interface AdmissionOptions {
  readonly limit?: number;
  readonly windowMs?: number;
  readonly maxKeys?: number;
  readonly maxActive?: number;
  readonly now?: () => number;
}

interface Window { until: number; count: number; }

export function createCalculationAdmission(options: AdmissionOptions = {}): CalculationAdmission {
  const limit = options.limit ?? DEFAULT_ADMISSION_LIMIT;
  const windowMs = options.windowMs ?? DEFAULT_ADMISSION_WINDOW_MS;
  const maxKeys = options.maxKeys ?? DEFAULT_ADMISSION_MAX_KEYS;
  const maxActive = options.maxActive ?? DEFAULT_ADMISSION_MAX_ACTIVE;
  const now = options.now ?? (() => Date.now());
  const windows = new Map<string, Window>();
  let active = 0;

  return {
    acquire(key: string): AdmissionPermit {
      const at = now();
      for (const [candidate, window] of windows) {
        if (window.until < at) windows.delete(candidate);
      }
      if (windows.size > maxKeys) throw apiErrors.calculationThrottled();
      const current = windows.get(key);
      if (current === undefined || current.until < at) {
        windows.set(key, { until: at + windowMs, count: 1 });
      } else {
        if (current.count >= limit) throw apiErrors.calculationThrottled();
        current.count += 1;
      }
      if (active >= maxActive) throw apiErrors.calculationThrottled();
      active += 1;
      let released = false;
      return {
        release(): void {
          if (released) return;
          released = true;
          active -= 1;
        },
      };
    },
    active(): number { return active; },
  };
}
