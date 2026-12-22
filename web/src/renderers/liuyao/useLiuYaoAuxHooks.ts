import { useEffect, useState } from "react";
import { dayBoundaryToAfter23NewDay, lateZiHourModeToBit } from "../../platform/yizhangjing/dayBoundary.js";
import {
  GLOBAL_SETTINGS_EVENT,
  GLOBAL_SETUP_STORAGE_KEY,
  readGlobalSettings,
  type GlobalSettings,
} from "../../shell/globalSettings";
import { getDoctrine, loadDoctrine } from "../../platform/liuyao/data/liuyaoDoctrineCache.js";
import { scheduleDeferredSideEffect } from "../../platform/deferredIdleWork";
import { pulseAnchorElement, useChartAnchorFocus } from "../../components/workbench/useChartAnchorFocus";
import { LIUYAO_YAO_ANCHOR_POS } from "./liuyaoBoardHelpers";
import { isRecord, type LiuYaoAnalysis, type LiuYaoDoctrineMap } from "./liuyaoTypes";

/** 面板取值 state：换盘时跟随新盘参数，避免旧盘选项回灌。 */
export function useParamState<T>(incoming: T, sourceKey: string): [T, (value: T) => void] {
  const [edit, setEdit] = useState<{ key: string; value: T }>();
  return [edit?.key === sourceKey ? edit.value : incoming, (value) => setEdit({ key: sourceKey, value })];
}

export function useGlobalDayBoundary(): { day: number; hour: number } {
  const [globalBoundary, setGlobalBoundary] = useState(() => {
    const global = readGlobalSettings();
    return { day: dayBoundaryToAfter23NewDay(global.dayBoundary), hour: lateZiHourModeToBit(global.lateZiHourMode) };
  });
  useEffect(() => {
    const update = (event: Event) => {
      if (event.type === "storage" && (event as StorageEvent).key !== GLOBAL_SETUP_STORAGE_KEY) return;
      const global = (event as CustomEvent<GlobalSettings>).detail || readGlobalSettings();
      const day = dayBoundaryToAfter23NewDay(global.dayBoundary);
      const hour = lateZiHourModeToBit(global.lateZiHourMode);
      setGlobalBoundary((previous) => (previous.day === day && previous.hour === hour ? previous : { day, hour }));
    };
    window.addEventListener(GLOBAL_SETTINGS_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(GLOBAL_SETTINGS_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);
  return globalBoundary;
}

export function useDoctrineCache(): LiuYaoDoctrineMap | null {
  const [doctrine, setDoctrineState] = useState<LiuYaoDoctrineMap | null>(() => {
    const cached: unknown = getDoctrine();
    return isRecord(cached) ? (cached as LiuYaoDoctrineMap) : null;
  });
  useEffect(() => {
    if (doctrine) return;
    let alive = true;
    const cancel = scheduleDeferredSideEffect(() => {
      loadDoctrine()
        .then((loaded: unknown) => {
          if (alive && isRecord(loaded)) setDoctrineState(loaded as LiuYaoDoctrineMap);
        })
        .catch(() => { /* 载入失败时暂不展示断语库内容 */ });
    }, 800);
    return () => {
      alive = false;
      cancel();
    };
  }, [doctrine]);
  return doctrine;
}

export function useLiuYaoYaoHotkeys(options: {
  enabled: boolean;
  blocked: boolean;
  onToggle: (position: number) => void;
}): void {
  const { enabled, blocked, onToggle } = options;
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (blocked || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || !/^[1-6]$/.test(event.key)) return;
      const target = event.target;
      if (target instanceof Element && target.closest('input, textarea, select, [role="combobox"], [role="textbox"], [role="dialog"], [role="menu"], [role="listbox"], [contenteditable]:not([contenteditable="false"])')) return;
      onToggle(Number(event.key));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });
}

export function useLiuYaoAnchorFocus(
  analysis: LiuYaoAnalysis | null,
  onSelectYaoPos: (pos: number) => void,
  onReturnReading: () => void,
): void {
  useChartAnchorFocus(["guazhan", "liuyao"], (anchor) => {
    const hint = `${anchor.entityKey ?? ""} ${anchor.highlightText ?? ""} ${anchor.label ?? ""}`.trim();
    let targetPos: number | null = null;
    for (const [token, pos] of Object.entries(LIUYAO_YAO_ANCHOR_POS)) {
      if (hint.includes(token)) { targetPos = pos; break; }
    }
    if (!targetPos && hint.includes("世")) {
      const shi = Number(analysis?.palaceType?.shi);
      if (Number.isInteger(shi) && shi >= 1 && shi <= 6) targetPos = shi;
    }
    if (!targetPos && hint.includes("应")) {
      const ying = Number(analysis?.palaceType?.ying);
      if (Number.isInteger(ying) && ying >= 1 && ying <= 6) targetPos = ying;
    }
    if (targetPos !== null) {
      onSelectYaoPos(targetPos);
      onReturnReading();
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const board = document.querySelector('[data-testid="liuyao-hexagram-board"]');
        const selectedYao =
          (targetPos ? board?.querySelector(`[aria-label*="第${targetPos}爻"], [data-selected="true"]`) : null) ||
          board?.querySelector('[data-selected="true"]') ||
          board;
        pulseAnchorElement(selectedYao);
      });
    });
  });
}
