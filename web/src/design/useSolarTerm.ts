import { useEffect, useState } from "react";
import {
  SOLAR_TERM_PREF_EVENT,
  applySolarTermTheme,
  readEffectiveSolarTerm,
  readSolarTermPref,
  type SolarTermPreference,
  type SolarTermState,
} from "./solarTerms";

export type SolarTermHookValue = SolarTermState & {
  /** 当前生效的时令偏好（auto / pinned / quiet）。 */
  preference: SolarTermPreference;
};

/**
 * 全站共享的时令状态：分钟级重算 + 页面可见性恢复 + 偏好变更广播。
 * 交节时刻与七十二候都是实算的，跨节气或切换偏好时界面会自己刷新。
 */
export function useSolarTerm(): SolarTermHookValue {
  const [state, setState] = useState<SolarTermHookValue>(() => {
    const preference = readSolarTermPref();
    return { ...readEffectiveSolarTerm(new Date(), preference), preference };
  });

  useEffect(() => {
    let cancelled = false;
    const paint = () => {
      if (cancelled) return;
      const preference = readSolarTermPref();
      const next = readEffectiveSolarTerm(new Date(), preference);
      applySolarTermTheme(next, document.documentElement, { mode: preference.mode });
      setState({ ...next, preference });
    };
    paint();
    const timer = window.setInterval(paint, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") paint();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(SOLAR_TERM_PREF_EVENT, paint);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(SOLAR_TERM_PREF_EVENT, paint);
    };
  }, []);

  return state;
}
