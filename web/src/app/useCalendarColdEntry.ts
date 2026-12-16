import { useEffect, useRef, type MutableRefObject } from "react";
import type { Route } from "../routes/appRoute";

/**
 * 黄历是纯本地实算历法（无需经纬度前置排盘），冷启动或跨页进入 #chart/calendar* 时直达今日实算盘面
 * （未指定子页签时默认进入「老黄历」）；若用户刚从黄历结果页主动点击修改时空坐标进入 step="input"，
 * 则保留编辑表单不强跳。
 */
export function useCalendarColdEntry(params: {
  page: string;
  activeMenuId?: string;
  step: "input" | "result";
  route: MutableRefObject<Route>;
  calculating: boolean;
  hasPcChart: boolean;
  hasCalendarResult: boolean;
  chartKind?: string;
  subtabId?: string;
  rememberedSubtabId?: string;
  autoStartTechnique: (targetKind: string, menuId?: string, subtabId?: string) => void;
}) {
  const {
    page,
    activeMenuId,
    step,
    route,
    calculating,
    hasPcChart,
    hasCalendarResult,
    subtabId,
    autoStartTechnique,
  } = params;
  const startedRef = useRef<string | null>(null);
  const wasOnCalendarResultRef = useRef(false);

  useEffect(() => {
    const onCalendarResult = page === "chart" && activeMenuId === "calendar" && step === "result" && hasCalendarResult;
    if (
      page !== "chart" ||
      activeMenuId !== "calendar" ||
      step !== "input" ||
      route.current.step === "result" ||
      Boolean(route.current.viewId) ||
      calculating ||
      hasPcChart
    ) {
      if (activeMenuId !== "calendar" || onCalendarResult) {
        startedRef.current = null;
      }
      wasOnCalendarResultRef.current = onCalendarResult;
      return;
    }

    // 仅当上一帧正停留在黄历结果页、用户主动切入输入表单修改时空坐标时，才保留表单不自动跳转。
    if (wasOnCalendarResultRef.current) {
      return;
    }

    // 显式子页签优先（如 #chart/calendar/tongshu），裸进 #chart/calendar 默认直达「老黄历」
    const requestedSubtab = route.current.subtab ?? "huangli";
    const autoKey = `calendar:${requestedSubtab}`;
    if (startedRef.current === autoKey) return;
    startedRef.current = autoKey;
    autoStartTechnique("calendar", "calendar", requestedSubtab);
  }, [
    page,
    activeMenuId,
    step,
    route,
    calculating,
    hasPcChart,
    hasCalendarResult,
    subtabId,
    autoStartTechnique,
  ]);
}
