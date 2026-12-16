import { useCallback, useEffect, useMemo, useState, type RefObject } from "react";
import {
  findAnchorElementByText,
  pulseAnchorElement,
  useChartAnchorFocus,
} from "../../../components/workbench/useChartAnchorFocus";
import { getBaZiLuckList, type FlowSelection } from "../BaZiLuckFlowPanel";
import type { BaZiOpt } from "../settings/baziSettingsConstants";
import type {
  BaZiLuckListItem,
  BaZiPillarLike,
  BaZiResultInput,
  BaZiYearFlowItem,
} from "../baziTypes";

interface FlatTimelineEntry {
  luckIdx: number;
  yearIdx: number;
  luckId: string;
  luck: BaZiLuckListItem;
  year: BaZiYearFlowItem | null;
}

export interface UseBaZiStudioTimelineResult {
  luckList: BaZiLuckListItem[];
  safeLuckIdx: number;
  selectedYearIdx: number;
  setSelectedYearIdx: React.Dispatch<React.SetStateAction<number>>;
  selectLuckIndex: (idx: number) => void;
  flowSelection: FlowSelection | null;
  setFlowSelection: React.Dispatch<React.SetStateAction<FlowSelection | null>>;
  activeLuck: BaZiLuckListItem | null;
  activeYear: BaZiYearFlowItem | null;
  isTimelineModified: boolean;
  handleStepYear: (delta: -1 | 1) => void;
  handleResetToCurrent: () => void;
  resolvedLuckTarget: BaZiPillarLike;
  resolvedYearTarget: BaZiPillarLike;
}

export function useBaZiStudioTimeline({
  baziResult,
  baziOpt,
  boardStageRef,
}: {
  baziResult: BaZiResultInput;
  baziOpt: BaZiOpt;
  boardStageRef: RefObject<HTMLDivElement | null>;
}): UseBaZiStudioTimelineResult {
  const luckList = useMemo(
    () => getBaZiLuckList(baziResult, baziOpt.showXiaoyun, baziOpt.ageStyle),
    [baziResult, baziOpt.showXiaoyun, baziOpt.ageStyle],
  );
  const [selectedLuckId, setSelectedLuckId] = useState<string>("");
  const [selectedYearIdx, setSelectedYearIdx] = useState<number>(0);
  const [flowSelection, setFlowSelection] = useState<FlowSelection | null>(null);

  const selectLuckIndex = useCallback(
    (idx: number) => {
      setSelectedLuckId(luckList[idx]?.id || "");
      setSelectedYearIdx(0);
    },
    [luckList],
  );

  const defaultTimelineSelection = useMemo(() => {
    if (!luckList.length) return { luckIdx: 0, yearIdx: 0, luckId: "" };
    const nowYear = new Date().getFullYear();
    let idx = luckList.findIndex((item) =>
      item.type === "small"
        ? (item.subYears || []).some((y) => y?.year === nowYear)
        : Number.isInteger(item.startYear) && nowYear >= item.startYear && nowYear < item.startYear + 10,
    );
    if (idx < 0) idx = 0;
    const years = luckList[idx]?.subYears || [];
    const yIdx = years.findIndex((y) => y?.year === nowYear);
    return {
      luckIdx: idx,
      yearIdx: yIdx >= 0 ? yIdx : 0,
      luckId: luckList[idx]?.id || "",
    };
  }, [luckList]);

  const flatTimeline = useMemo<FlatTimelineEntry[]>(() => {
    const entries: FlatTimelineEntry[] = [];
    luckList.forEach((luck, luckIdx) => {
      const years = Array.isArray(luck?.subYears) ? luck.subYears : [];
      if (years.length === 0) {
        entries.push({ luckIdx, yearIdx: 0, luckId: luck.id || "", luck, year: null });
      } else {
        years.forEach((year, yearIdx) => {
          entries.push({ luckIdx, yearIdx, luckId: luck.id || "", luck, year });
        });
      }
    });
    return entries;
  }, [luckList]);

  // Reset timeline selection to current year when a new chart arrives
  useEffect(() => {
    setFlowSelection(null);
    if (!luckList.length) {
      setSelectedLuckId("");
      setSelectedYearIdx(0);
      return;
    }
    const nowYear = new Date().getFullYear();
    let idx = luckList.findIndex((item) =>
      item.type === "small"
        ? (item.subYears || []).some((y) => y?.year === nowYear)
        : Number.isInteger(item.startYear) && nowYear >= item.startYear && nowYear < item.startYear + 10,
    );
    if (idx < 0) idx = 0;
    const years = luckList[idx]?.subYears || [];
    const yIdx = years.findIndex((y) => y?.year === nowYear);
    setSelectedLuckId(luckList[idx]?.id || "");
    setSelectedYearIdx(yIdx >= 0 ? yIdx : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baziResult]);

  const safeLuckIdx = Math.max(
    0,
    luckList.findIndex((item) => item.id === selectedLuckId),
  );
  const activeLuck = luckList[safeLuckIdx] || null;
  const yearList = activeLuck?.subYears || [];
  const safeYearIdx = Math.min(Math.max(0, selectedYearIdx), Math.max(0, yearList.length - 1));
  const activeYear = yearList[safeYearIdx] || null;

  const currentFlatIdx = useMemo(() => {
    if (!flatTimeline.length) return 0;
    const found = flatTimeline.findIndex(
      (entry) => entry.luckIdx === safeLuckIdx && entry.yearIdx === safeYearIdx,
    );
    return found >= 0 ? found : 0;
  }, [flatTimeline, safeLuckIdx, safeYearIdx]);

  const isTimelineModified =
    luckList.length > 0 &&
    (safeLuckIdx !== defaultTimelineSelection.luckIdx ||
      safeYearIdx !== defaultTimelineSelection.yearIdx);

  const handleStepYear = useCallback(
    (delta: -1 | 1) => {
      if (!flatTimeline.length) return;
      const nextIdx = Math.max(0, Math.min(flatTimeline.length - 1, currentFlatIdx + delta));
      const target = flatTimeline[nextIdx];
      if (!target) return;
      setSelectedLuckId(target.luckId);
      setSelectedYearIdx(target.yearIdx);
      setFlowSelection(null);
    },
    [flatTimeline, currentFlatIdx],
  );

  const handleResetToCurrent = useCallback(() => {
    setSelectedLuckId(defaultTimelineSelection.luckId);
    setSelectedYearIdx(defaultTimelineSelection.yearIdx);
    setFlowSelection(null);
  }, [defaultTimelineSelection]);

  useChartAnchorFocus(["bazi", "dayun"], (anchor) => {
    const hint = `${anchor.entityKey ?? ""} ${anchor.highlightText ?? ""} ${anchor.label ?? ""}`;
    const ganziMatch = hint.match(/[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/);
    const yearMatch = hint.match(/\b(19\d{2}|20\d{2})\b/);
    const ganzi = ganziMatch?.[0];
    const targetYear = yearMatch ? Number(yearMatch[1]) : null;

    if (anchor.entityType === "dayun" || (anchor.techniqueKey === "dayun" && hint.includes("大运"))) {
      const matchedLuck = luckList.find((item) =>
        ganzi ? item.ganzi === ganzi || String(item.ganzi || "").includes(ganzi) : false,
      );
      if (matchedLuck) {
        setSelectedLuckId(matchedLuck.id || "");
        setSelectedYearIdx(0);
        setFlowSelection(null);
      }
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const luckZone = document.getElementById("bazi-zone-luck");
          const targetEl =
            findAnchorElementByText(luckZone, ganzi) ||
            luckZone?.querySelector(".is-selected, .is-active") ||
            luckZone;
          pulseAnchorElement(targetEl);
        });
      });
      return;
    }

    if (anchor.entityType === "liunian" || hint.includes("流年")) {
      let foundLuckId = "";
      let foundYearIdx = 0;
      for (const luck of luckList) {
        const years = Array.isArray(luck?.subYears) ? luck.subYears : [];
        const yIdx = years.findIndex((y) =>
          (ganzi && y?.ganzi === ganzi) || (targetYear !== null && Number(y?.year) === targetYear),
        );
        if (yIdx >= 0) {
          foundLuckId = luck.id || "";
          foundYearIdx = yIdx;
          break;
        }
      }
      if (foundLuckId) {
        setSelectedLuckId(foundLuckId);
        setSelectedYearIdx(foundYearIdx);
        setFlowSelection(null);
      }
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const luckZone = document.getElementById("bazi-zone-luck");
          const targetEl =
            findAnchorElementByText(luckZone, ganzi || (targetYear ? String(targetYear) : "")) ||
            luckZone?.querySelector(".is-selected, .is-active") ||
            luckZone;
          pulseAnchorElement(targetEl);
        });
      });
      return;
    }

    const pillarLabel = hint.includes("year_pillar") || hint.includes("年柱")
      ? "年柱"
      : hint.includes("month_pillar") || hint.includes("月柱")
        ? "月柱"
        : hint.includes("day_pillar") || hint.includes("日柱")
          ? "日柱"
          : hint.includes("hour_pillar") || hint.includes("时柱")
            ? "时柱"
            : null;

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const root = boardStageRef.current;
        if (pillarLabel && root) {
          const stemBtn = root.querySelector<HTMLElement>(`[aria-label^="${pillarLabel}天干"]`);
          if (stemBtn) {
            if (stemBtn.getAttribute("aria-pressed") !== "true") {
              stemBtn.click();
            }
            pulseAnchorElement(stemBtn);
            return;
          }
        }
        pulseAnchorElement(root);
      });
    });
  });

  const isSmallLuck = activeLuck?.type === "small" || flowSelection?.luckType === "small";
  const resolvedLuckTarget: BaZiPillarLike = isSmallLuck
    ? flowSelection?.luckPillar || activeYear?.smallPillar || activeYear?.pillar
    : flowSelection?.luckPillar || activeLuck?.pillar || activeLuck?.rawDirect || activeLuck;
  const resolvedYearTarget: BaZiPillarLike = isSmallLuck
    ? flowSelection?.yearPillar || activeYear?.liunianPillar || activeYear?.pillar
    : flowSelection?.yearPillar || activeYear?.pillar || activeYear?.rawDirect || activeYear;

  return {
    luckList,
    safeLuckIdx,
    selectedYearIdx,
    setSelectedYearIdx,
    selectLuckIndex,
    flowSelection,
    setFlowSelection,
    activeLuck,
    activeYear,
    isTimelineModified,
    handleStepYear,
    handleResetToCurrent,
    resolvedLuckTarget,
    resolvedYearTarget,
  };
}
