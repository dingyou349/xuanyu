import { useEffect, useMemo, useRef, useState } from "react";
import type { Chart } from "../../types";
import { setDeckAspectChart } from "../deck/astroAspectSource";
import { hasAstroDataPoint } from "./AstroMobileDataDeck";
import type { AstroPlainTab } from "./AstroPlainDeck";
import { pulseAnchorElement, useChartAnchorFocus } from "../../components/workbench/useChartAnchorFocus";
import { normalizeAstroAnchorBody, type AstroShownPoint } from "./astroStudioHelpers";

export function useAstroStudioFocus({
  chart,
  shown,
  phone,
  isPro,
  setSimpleTab,
}: {
  chart: Chart;
  shown: readonly AstroShownPoint[];
  phone: boolean;
  isPro: boolean;
  setSimpleTab: (tab: AstroPlainTab) => void;
}) {
  const wheelStageRef = useRef<HTMLDivElement>(null);
  const [wheelOutOfView, setWheelOutOfView] = useState(false);

  useEffect(() => {
    if (!phone) {
      setWheelOutOfView(false);
      return;
    }
    const node = wheelStageRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setWheelOutOfView(!entry.isIntersecting);
      },
      { threshold: 0.12 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [phone]);

  const scrollToWheel = () => {
    wheelStageRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  };

  const [selectedPlanetName, setSelectedPlanetName] = useState<string | null>(null);
  const [hoveredPlanetId, setHoveredPlanetId] = useState<string | null>(null);
  const [selectedAspectPair, setSelectedAspectPair] = useState<[string, string] | null>(null);
  const [hoveredAspectPair, setHoveredAspectPair] = useState<[string, string] | null>(null);
  const effectiveAspectPair = hoveredAspectPair ?? selectedAspectPair;

  const chartIdentity = `${chart.kind}:${chart.name || ""}`;
  const [reading, setReading] = useState<{ identity: string; id: string } | null>(null);
  const readingTrigger = useRef<HTMLElement | SVGElement | null>(null);
  const readingId =
    reading?.identity === chartIdentity && hasAstroDataPoint(chart, reading.id) ? reading.id : null;

  const inspectableIds = useMemo(() => {
    const ids: string[] = [];
    const seen = new Set<string>();
    const add = (id: string | undefined) => {
      if (!id || seen.has(id) || !hasAstroDataPoint(chart, id)) return;
      seen.add(id);
      ids.push(id);
    };
    for (const p of shown) add(p?.name);
    for (const axis of ["Asc", "MC", "Desc", "IC"]) add(axis);
    return ids;
  }, [chart, shown]);

  const openReading = (id: string, trigger?: HTMLElement | SVGElement) => {
    if (!hasAstroDataPoint(chart, id)) return false;
    if (trigger) readingTrigger.current = trigger;
    setSelectedAspectPair(null);
    setSelectedPlanetName(id);
    setReading({ identity: chartIdentity, id });
    return true;
  };

  const closeReading = () => {
    setReading(null);
    setSelectedPlanetName((selected) => (selected === readingId ? null : selected));
    readingTrigger.current?.focus({ preventScroll: true });
    readingTrigger.current = null;
  };

  const stepReadingPlanet = (delta: -1 | 1) => {
    if (!readingId || inspectableIds.length <= 1) return;
    const idx = inspectableIds.indexOf(readingId);
    if (idx < 0) return;
    const nextId = inspectableIds[(idx + delta + inspectableIds.length) % inspectableIds.length];
    setSelectedPlanetName(nextId);
    setReading({ identity: chartIdentity, id: nextId });
  };

  useEffect(() => {
    setDeckAspectChart(chart);
  }, [chart]);

  useEffect(() => {
    setSelectedAspectPair(null);
    setHoveredAspectPair(null);
    setSelectedPlanetName(null);
  }, [chartIdentity]);

  useChartAnchorFocus(["astrology", "astrochart", "natal", "aspects", "dignities"], (anchor) => {
    if (anchor.entityType === "aspect" && anchor.entityKey?.includes("-")) {
      const [rawLeft, rawRight] = anchor.entityKey.split("-");
      const left = normalizeAstroAnchorBody(rawLeft) || rawLeft;
      const right = normalizeAstroAnchorBody(rawRight) || rawRight;
      if (left && right) {
        setReading(null);
        setSelectedPlanetName(null);
        setSelectedAspectPair([left, right]);
        if (!isPro) setSimpleTab("aspects");
        requestAnimationFrame(() => pulseAnchorElement(wheelStageRef.current));
        return;
      }
    }
    const planetId = normalizeAstroAnchorBody(anchor.entityKey || anchor.highlightText || anchor.label);
    if (planetId) {
      setSelectedAspectPair(null);
      setSelectedPlanetName(planetId);
      if (hasAstroDataPoint(chart, planetId)) setReading({ identity: chartIdentity, id: planetId });
      if (!isPro) setSimpleTab("planets");
      requestAnimationFrame(() => {
        const root = wheelStageRef.current;
        const target = root?.querySelector(`[data-planet-id="${planetId}"], [data-planet="${planetId}"]`) || root;
        pulseAnchorElement(target);
      });
      return;
    }
    if (anchor.techniqueKey === "aspects" && !isPro) setSimpleTab("aspects");
    requestAnimationFrame(() => pulseAnchorElement(wheelStageRef.current));
  });

  return {
    wheelStageRef,
    wheelOutOfView,
    scrollToWheel,
    selectedPlanetName,
    setSelectedPlanetName,
    hoveredPlanetId,
    setHoveredPlanetId,
    selectedAspectPair,
    setSelectedAspectPair,
    setHoveredAspectPair,
    effectiveAspectPair,
    readingId,
    setReading,
    inspectableIds,
    openReading,
    closeReading,
    stepReadingPlanet,
  };
}
