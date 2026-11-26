import type { OptionValue } from "../types";
import { GEOMANCY_ENTROPY_BYTES, MANTIC_ENTROPY_BYTES, newEntropySeed, WUZHAO_ENTROPY_BYTES } from "./castRandom";
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from "./yizhangjing/dayBoundary.js";

const CALENDAR_KINDS = new Set(["jinkou", "wangji", "wuzhao", "taixuan", "shenyishu"]);
const SEEDED_KINDS = new Set(["taixuan", "jingjue"]);

export function usesRandomWuzhaoCast(mode: unknown, manual: unknown, autoCoins: unknown) {
  return (["day", "hour", "minute", "tang"].includes(String(mode)) && manual !== true) ||
    mode === "dunhuang" || (mode === "qian" && autoCoins === true);
}

export function hasManticCastOptions(kind: string) {
  return kind === "geomancy" || CALENDAR_KINDS.has(kind) || SEEDED_KINDS.has(kind);
}

export function newManticSeed() {
  return newEntropySeed(MANTIC_ENTROPY_BYTES);
}

function boundaryFlag(value: OptionValue | undefined, fallback: 0 | 1) {
  if (value === undefined) return fallback === 1;
  return value !== false && value !== 0 && value !== "0" && value !== "false";
}

/** Materialize reference workbench defaults once, before calculating or caching a new chart. */
export function manticCastOptions(kind: string, options: Record<string, OptionValue>) {
  if (!hasManticCastOptions(kind)) return options;
  if (kind === "geomancy") {
    const method = options.castMethod ?? (options.castNumbers === undefined ? "rng" : "numbers");
    if (options.seed === undefined && ["rng", "dice", "coins", "sand", "tablets"].includes(String(method))) {
      return { ...options, castMethod: method, seed: newEntropySeed(GEOMANCY_ENTROPY_BYTES) };
    }
    return options;
  }
  const wuzhaoRandom = kind === "wuzhao" && usesRandomWuzhaoCast(options.mode, options.manual, options.qianAuto);
  return {
    ...options,
    ...(CALENDAR_KINDS.has(kind) ? {
      after23NewDay: boundaryFlag(options.after23NewDay, defaultAfter23NewDay()),
      lateZiHourUseNextDay: boundaryFlag(options.lateZiHourUseNextDay, defaultLateZiHourUseNextDay()),
    } : {}),
    ...(SEEDED_KINDS.has(kind) && options.seed === undefined ? { seed: newManticSeed() } : {}),
    ...(wuzhaoRandom && options.castSeed === undefined ? { castSeed: newEntropySeed(WUZHAO_ENTROPY_BYTES) } : {}),
  };
}
