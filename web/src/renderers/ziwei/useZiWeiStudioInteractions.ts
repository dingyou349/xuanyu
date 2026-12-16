import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseYearFromDateStr } from "../../ai/original/eastern/dateStrSafe";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import {
  findAnchorElementByText,
  pulseAnchorElement,
  useChartAnchorFocus,
} from "../../components/workbench/useChartAnchorFocus";
import type { StudioViewMode } from "../../hooks/useStudioPreferences";
import { ZWEngineOptions } from "../../platform/zeri/ziweiOptions.js";
import type { Chart } from "../../types";
import { DI_ZI, getPalaceCenterPct, type ZiWeiHouseData } from "./ziweiConstants";
import type { SiHuaTable } from "./ziweiDisplayOverrides";
import {
  buildDaxianItems,
  buildLiunianItems,
  emptyLuckSel,
  getLayerSihua,
  luckDeepestMingIndex,
  luckLabelLayers,
  luckSelectDaxian,
  luckSelectLiunian,
  type LuckSelection,
} from "./ziweiLuck";
import { buildZiWeiOverlayState } from "./ziweiOverlayState";
import type { ZiWeiPlainTab } from "./ZiWeiPlainDeck";
import type { ZiWeiSchoolOptions } from "./ziweiSettingsConfig";
import type { SelectedZiWeiStar } from "./ZiWeiStarInspectorCard";
import { ZIWEI_PALACE_ANCHOR_RULES, ZIWEI_STAR_NAMES } from "./ziweiStudioHelpers";
import type { ZiWeiProTab } from "./ZiWeiStudioProDeck";
import type { ZiWeiChartLike, ZiWeiChartParamsLike, ZiWeiTaiSuiRelative } from "./ziweiTypes";

export interface UseZiWeiStudioInteractionsArgs {
  chart: Chart;
  phone: boolean;
  isVisible: boolean;
  viewMode: StudioViewMode;
  setPlainTab: (tab: ZiWeiPlainTab) => void;
  setRightTab: (tab: ZiWeiProTab) => void;
  onRecalculate?(updatedParams?: ZiWeiChartParamsLike, updatedName?: string): void;
  activeChart: ZiWeiChartLike;
  normalizedHouses: ZiWeiHouseData[];
  houseByZi: Map<number, ZiWeiHouseData>;
  displayHouses: ZiWeiHouseData[];
  displayHouseByZi: Map<number, ZiWeiHouseData>;
  activeSiHuaMap: SiHuaTable;
  schoolOptions: ZiWeiSchoolOptions;
  overlayExtras: Record<string, unknown>;
}

export function useZiWeiStudioInteractions({
  chart,
  phone,
  isVisible,
  viewMode,
  setPlainTab,
  setRightTab,
  onRecalculate,
  activeChart,
  normalizedHouses,
  houseByZi,
  displayHouses,
  displayHouseByZi,
  activeSiHuaMap,
  schoolOptions,
  overlayExtras,
}: UseZiWeiStudioInteractionsArgs) {
  const luckStorageKey = useMemo(() => {
    const p = chart?.params;
    return `xuanyu.ziwei.luck:${String(p?.date ?? activeChart.birth ?? "")}|${String(p?.time ?? "")}|${String(p?.gender ?? "")}`;
  }, [chart?.params, activeChart.birth]);
  const [selectedStar, setSelectedStar] = useState<SelectedZiWeiStar | null>(null);
  const [selectedLimitIdx, setSelectedLimitIdx] = useState<number | null>(null);
  const [luckSel, setLuckSel] = useState<LuckSelection>(() => {
    if (typeof sessionStorage === "undefined" || !normalizedHouses.length) return emptyLuckSel();
    try {
      const raw = sessionStorage.getItem(luckStorageKey);
      if (!raw) return emptyLuckSel();
      const saved = JSON.parse(raw) as { daxianId?: string; liunianYear?: number };
      const birth = activeChart.birth || chart?.params?.date;
      const luckChart = { ...activeChart, birth, houses: normalizedHouses };
      let next = emptyLuckSel();
      if (saved.daxianId) {
        const dx = buildDaxianItems(luckChart).find((item) => item.id === saved.daxianId);
        if (dx) {
          next = luckSelectDaxian(luckChart, dx, next);
          if (saved.liunianYear) {
            const ln = buildLiunianItems(luckChart, dx).find((item) => item.year === saved.liunianYear);
            if (ln) next = luckSelectLiunian(luckChart, ln, next);
          }
        }
      }
      return next;
    } catch {
      return emptyLuckSel();
    }
  });
  const [luckNotice, setLuckNotice] = useState("");
  const [taijiIdx, setTaijiIdx] = useState<number | null>(null);
  const [mobilePalaceDetailOpen, setMobilePalaceDetailOpen] = useState(false);

  useEffect(() => {
    if (typeof sessionStorage === "undefined") return;
    try {
      if (!luckSel.daxian && !luckSel.liunian) {
        sessionStorage.removeItem(luckStorageKey);
      } else {
        sessionStorage.setItem(
          luckStorageKey,
          JSON.stringify({
            daxianId: luckSel.daxian?.id ?? undefined,
            liunianYear: luckSel.liunian?.year ?? undefined,
          }),
        );
      }
    } catch {
      /* ignore quota errors */
    }
  }, [luckStorageKey, luckSel.daxian, luckSel.liunian]);

  const [selectedZi, setSelectedZi] = useState<number>(() => {
    const lifeIdx = normalizedHouses.findIndex((h) => h.isLife);
    if (lifeIdx >= 0) {
      const ziChar = normalizedHouses[lifeIdx].ganzi?.slice(-1);
      const zIdx = DI_ZI.indexOf(ziChar);
      return zIdx >= 0 ? zIdx : 0;
    }
    return 0;
  });

  useEffect(() => {
    if (normalizedHouses.length > 0) {
      const lifeIdx = normalizedHouses.findIndex((h) => h.isLife);
      if (lifeIdx >= 0) {
        const ziChar = normalizedHouses[lifeIdx].ganzi?.slice(-1);
        const zIdx = DI_ZI.indexOf(ziChar);
        if (zIdx >= 0) setSelectedZi(zIdx);
      }
    }
  }, [normalizedHouses]);

  const alignLuckToToday = () => {
    const year = new Date().getFullYear();
    const birth = activeChart.birth || chart?.params?.date;
    const birthYear = parseYearFromDateStr(String(birth || ""));
    const age = year - birthYear + 1;
    const luckChart = { ...activeChart, birth, houses: normalizedHouses };
    const daxian = buildDaxianItems(luckChart).find((item) => item.start! <= age && age <= item.end!);
    if (!Number.isFinite(birthYear) || !daxian) {
      setLuckNotice("今天不在任何大限范围内");
      return;
    }
    let next = luckSelectDaxian(luckChart, daxian, luckSel);
    const liunian = buildLiunianItems(luckChart, daxian).find((item) => item.year === year);
    if (liunian) next = luckSelectLiunian(luckChart, liunian, next);
    setLuckNotice("");
    setLuckSel(next);
    if (viewMode === "plain") setPlainTab("fortune");
    else setRightTab("luck");
  };

  const sangheDuiGong = useMemo(
    () => ({
      dui: (selectedZi + 6) % 12,
      san1: (selectedZi + 4) % 12,
      san2: (selectedZi + 8) % 12,
    }),
    [selectedZi],
  );

  const centerPos = getPalaceCenterPct(selectedZi);
  const duiPos = getPalaceCenterPct(sangheDuiGong.dui);
  const san1Pos = getPalaceCenterPct(sangheDuiGong.san1);
  const san2Pos = getPalaceCenterPct(sangheDuiGong.san2);

  const currentHouse = houseByZi.get(selectedZi);
  const displayCurrentHouse = displayHouseByZi.get(selectedZi) ?? currentHouse;

  const taiSuiRelatives = useMemo<ZiWeiTaiSuiRelative[]>(() => {
    const raw = (schoolOptions as Record<string, unknown>).taiSuiRelatives;
    return Array.isArray(raw) ? (raw as ZiWeiTaiSuiRelative[]) : [];
  }, [schoolOptions]);

  const overlayState = useMemo(() => {
    if (typeof schoolOptions.brightnessSource === "string") {
      (ZWEngineOptions as Record<string, unknown>).brightnessSource = schoolOptions.brightnessSource;
    }
    (ZWEngineOptions as Record<string, unknown>).taiSuiRelatives = taiSuiRelatives;
    return buildZiWeiOverlayState({
      chart: { ...activeChart, houses: displayHouses },
      extras: overlayExtras,
      taijiIdx,
      taiSuiRelatives,
    });
  }, [activeChart, displayHouses, overlayExtras, taijiIdx, taiSuiRelatives, schoolOptions.brightnessSource]);

  const handleSelectStar = (star: SelectedZiWeiStar) => {
    setMobilePalaceDetailOpen(false);
    setSelectedStar(star);
  };

  const handleSelectZi = (ziIdx: number) => {
    if (overlayExtras.huoPan === true) {
      setTaijiIdx((prev) => (prev === ziIdx ? null : ziIdx));
    }
    setSelectedZi(ziIdx);
    if (phone) setMobilePalaceDetailOpen(true);
  };

  const houseIndexToZi = useCallback(
    (houseIdx: number): number => {
      const h = displayHouses[houseIdx];
      const ziChar = h?.ganzi?.slice(-1);
      const zIdx = ziChar ? DI_ZI.indexOf(ziChar) : -1;
      return zIdx >= 0 ? zIdx : houseIdx;
    },
    [displayHouses],
  );

  const selectedHouseIndex = useMemo(() => {
    const idx = displayHouses.findIndex((h) => DI_ZI.indexOf(h.ganzi?.slice(-1)) === selectedZi);
    return idx >= 0 ? idx : selectedZi;
  }, [displayHouses, selectedZi]);

  const luckMingIdx = useMemo(() => luckDeepestMingIndex(luckSel), [luckSel]);
  const activeLuckLabels = useMemo(() => luckLabelLayers(luckSel), [luckSel]);
  const deepestActiveLayer =
    luckSel.liushi || luckSel.liuri || luckSel.liuyue || luckSel.liunian || luckSel.daxian || null;
  const activeLuckSihua = useMemo(() => {
    if (!deepestActiveLayer || !deepestActiveLayer.gan) return [];
    return getLayerSihua({ ...activeChart, houses: normalizedHouses }, deepestActiveLayer.gan, activeSiHuaMap);
  }, [deepestActiveLayer, activeChart, normalizedHouses, activeSiHuaMap]);

  const handleAskAiPrompt = useCallback(
    (prompt: string) => {
      dispatchOracleAsk({
        label: `紫微 · ${displayCurrentHouse?.name || "命盘"}`,
        prompt,
        technique: "ziwei",
        anchor: displayCurrentHouse?.name || "命宫",
      });
    },
    [displayCurrentHouse?.name],
  );

  useEffect(() => {
    if (!isVisible) return;
    const onRecalcEvent = () => {
      if (Object.values(luckSel).some(Boolean) || selectedLimitIdx !== null) {
        setLuckSel(emptyLuckSel());
        setSelectedLimitIdx(null);
        setLuckNotice("");
      } else {
        onRecalculate?.();
      }
    };
    window.addEventListener("xuanyu:recalculate-chart", onRecalcEvent);
    return () => window.removeEventListener("xuanyu:recalculate-chart", onRecalcEvent);
  }, [isVisible, luckSel, selectedLimitIdx, onRecalculate]);

  const boardFrameRef = useRef<HTMLDivElement>(null);

  useChartAnchorFocus(["ziwei", "sihua"], (anchor) => {
    const hint = `${anchor.entityKey ?? ""} ${anchor.highlightText ?? ""} ${anchor.label ?? ""}`;
    const matchedPalaceRule = ZIWEI_PALACE_ANCHOR_RULES.find((rule) =>
      rule.patterns.some((pat) => hint.includes(pat)),
    );
    const matchedStar = ZIWEI_STAR_NAMES.find((star) => hint.includes(star));

    let targetHouse: ZiWeiHouseData | undefined;
    if (matchedPalaceRule) {
      targetHouse = displayHouses.find((h) => {
        if (matchedPalaceRule.key === "ming") return h.isLife;
        if (matchedPalaceRule.key === "shen") return h.isBody;
        return matchedPalaceRule.patterns.some((pat) => String(h.name || "").includes(pat));
      });
    }
    if (!targetHouse && matchedStar) {
      targetHouse = displayHouses.find((h) => {
        const allStars = [...(h.starsMain || []), ...(h.starsAssist || []), ...(h.starsEvil || [])];
        return allStars.some((s) => s.name === matchedStar);
      });
    }
    if (targetHouse) {
      const ziChar = targetHouse.ganzi?.slice(-1);
      const zIdx = ziChar ? DI_ZI.indexOf(ziChar) : -1;
      if (zIdx >= 0) setSelectedZi(zIdx);
    }
    if (anchor.entityType === "daxian" || anchor.entityType === "liunian") {
      if (viewMode === "plain") setPlainTab("fortune");
      else setRightTab("luck");
    } else if (anchor.techniqueKey === "sihua" && viewMode === "pro") {
      setRightTab("info");
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const frame = boardFrameRef.current;
        const selectedCell = frame?.querySelector(".ziwei-house-cell.selected-palace");
        const starEl =
          matchedStar && selectedCell
            ? findAnchorElementByText(selectedCell, matchedStar, "span, button")
            : null;
        pulseAnchorElement(starEl || selectedCell || frame);
      });
    });
  });

  return {
    selectedZi,
    setSelectedZi,
    selectedStar,
    setSelectedStar,
    selectedLimitIdx,
    setSelectedLimitIdx,
    luckSel,
    setLuckSel,
    luckNotice,
    setLuckNotice,
    mobilePalaceDetailOpen,
    setMobilePalaceDetailOpen,
    alignLuckToToday,
    sangheDuiGong,
    centerPos,
    duiPos,
    san1Pos,
    san2Pos,
    displayCurrentHouse,
    overlayState,
    handleSelectStar,
    handleSelectZi,
    houseIndexToZi,
    selectedHouseIndex,
    luckMingIdx,
    activeLuckLabels,
    activeLuckSihua,
    handleAskAiPrompt,
    boardFrameRef,
  };
}
