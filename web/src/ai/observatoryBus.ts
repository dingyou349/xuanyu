import { useEffect, useState } from "react";

const OBSERVATORY_FOCUS_EVENT = "xuanyu:observatory-focus";
const CHART_REVERSE_HIGHLIGHT_EVENT = "xuanyu:chart-reverse-highlight";

export interface ChartReverseHighlight {
  source: "chart" | "overview" | "plain" | "armillary";
  label: string;
  kind: string;
  terms: string[];
  promptHint: string;
  updatedAt: number;
}

let currentReverseHighlight: ChartReverseHighlight | null = null;

export function getChartReverseHighlight(): ChartReverseHighlight | null {
  return currentReverseHighlight;
}

export function publishChartReverseHighlight(next: ChartReverseHighlight | null): void {
  currentReverseHighlight = next;
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<ChartReverseHighlight | null>(CHART_REVERSE_HIGHLIGHT_EVENT, { detail: next }),
  );
}

export function clearChartReverseHighlight(): void {
  publishChartReverseHighlight(null);
}

export function useChartReverseHighlight(): ChartReverseHighlight | null {
  const [highlight, setHighlight] = useState<ChartReverseHighlight | null>(() => currentReverseHighlight);
  useEffect(() => {
    setHighlight(currentReverseHighlight);
    if (typeof window === "undefined") return undefined;
    const onEvent = (event: Event) => {
      setHighlight((event as CustomEvent<ChartReverseHighlight | null>).detail ?? null);
    };
    window.addEventListener(CHART_REVERSE_HIGHLIGHT_EVENT, onEvent);
    return () => window.removeEventListener(CHART_REVERSE_HIGHLIGHT_EVENT, onEvent);
  }, []);
  return highlight;
}

export interface ObservatoryFocusState {
  source: "armillary" | "chart" | "profile";
  label: string;
  detail?: string;
  promptHint: string;
  technique?: string;
  anchor?: string;
  isLiveScrub?: boolean;
  isLocked?: boolean;
  updatedAt: number;
}

let currentFocus: ObservatoryFocusState | null = null;

export function getObservatoryFocus(): ObservatoryFocusState | null {
  return currentFocus;
}

function publishObservatoryFocus(next: ObservatoryFocusState | null): void {
  currentFocus = next;
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<ObservatoryFocusState | null>(OBSERVATORY_FOCUS_EVENT, { detail: next }),
  );
}

export function clearObservatoryFocus(): void {
  publishObservatoryFocus(null);
}

function subscribeObservatoryFocus(
  listener: (next: ObservatoryFocusState | null) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const onEvent = (event: Event) => {
    listener((event as CustomEvent<ObservatoryFocusState | null>).detail ?? null);
  };
  window.addEventListener(OBSERVATORY_FOCUS_EVENT, onEvent);
  return () => window.removeEventListener(OBSERVATORY_FOCUS_EVENT, onEvent);
}

export function useObservatoryFocus(): ObservatoryFocusState | null {
  const [focus, setFocus] = useState<ObservatoryFocusState | null>(() => currentFocus);
  useEffect(() => {
    setFocus(currentFocus);
    return subscribeObservatoryFocus(setFocus);
  }, []);
  return focus;
}

/** 供 DualCoreObservatory 复用：右屏切换至实时盘面或 3D 穹顶时同步左侧灵枢焦点。 */
export function useObservatoryStageFocusSync(
  stageMode: "dial" | "dome" | "chart",
  hasChart: boolean,
  activeChartLabel?: string,
): void {
  useEffect(() => {
    if (stageMode === "chart" && hasChart && activeChartLabel) {
      publishObservatoryFocus({
        source: "chart",
        label: activeChartLabel,
        detail: "实盘同步中",
        promptHint: `请结合当前「${activeChartLabel}」盘面，为我梳理最值得关注的核心格局与当下重点。`,
        isLiveScrub: false,
        isLocked: true,
        updatedAt: Date.now(),
      });
      return;
    }
    if (!hasChart || stageMode === "dome") {
      clearObservatoryFocus();
    }
  }, [stageMode, hasChart, activeChartLabel]);
}

/** 供 LiveArmillaryDial 复用：拨转或锁定节气/二分二至时实时发布焦点至星台状态总线。 */
export function useArmillaryFocusSync(params: {
  profileName: string;
  scrubInfo: {
    term: { name: string; hexagram: string; pentads: readonly string[] };
    eclipticDeg: number;
    pentadIndex: 0 | 1 | 2;
    pentadLabel: string;
  } | null;
  lockedTerm: { name: string; hexagram: string } | null;
  lockedCardinal: { branch: string; cardinalTitle?: string; cardinalDetail?: string } | null;
  displayPentadText: string;
  displayEclipticDeg: number;
}): void {
  const { profileName, scrubInfo, lockedTerm, lockedCardinal, displayPentadText, displayEclipticDeg } = params;
  useEffect(() => {
    if (scrubInfo) {
      publishObservatoryFocus({
        source: "armillary",
        label: scrubInfo.term.name,
        detail: `${scrubInfo.pentadLabel} · ${scrubInfo.term.pentads[scrubInfo.pentadIndex]} · ${scrubInfo.term.hexagram}卦 · λ ${scrubInfo.eclipticDeg.toFixed(1)}°`,
        promptHint: `当前观象聚焦于${scrubInfo.term.name}（${scrubInfo.pentadLabel}·${scrubInfo.term.pentads[scrubInfo.pentadIndex]}，${scrubInfo.term.hexagram}卦当令，太阳黄经 ${scrubInfo.eclipticDeg.toFixed(1)}°）。请结合「${profileName}」的命盘坐标，为我解读此时令气机对我近期节奏的具体启示。`,
        technique: "astrology",
        anchor: scrubInfo.term.name,
        isLiveScrub: true,
        isLocked: false,
        updatedAt: Date.now(),
      });
      return;
    }
    if (lockedCardinal) {
      publishObservatoryFocus({
        source: "armillary",
        label: lockedCardinal.cardinalTitle ?? `${lockedCardinal.branch}位`,
        detail: lockedCardinal.cardinalDetail,
        promptHint: `当前观象锁定在「${lockedCardinal.cardinalTitle ?? lockedCardinal.branch}」（${lockedCardinal.cardinalDetail ?? ""}）。请结合「${profileName}」的命盘，解读此二分二至节点对我的象征意义。`,
        technique: "astrology",
        anchor: lockedCardinal.branch,
        isLiveScrub: false,
        isLocked: true,
        updatedAt: Date.now(),
      });
      return;
    }
    if (lockedTerm) {
      publishObservatoryFocus({
        source: "armillary",
        label: lockedTerm.name,
        detail: `${displayPentadText} · ${lockedTerm.hexagram}卦 · λ ${displayEclipticDeg.toFixed(1)}°`,
        promptHint: `当前观象锁定在${lockedTerm.name}（${displayPentadText}，${lockedTerm.hexagram}卦当令，太阳黄经 ${displayEclipticDeg.toFixed(1)}°）。请结合「${profileName}」的命盘坐标，为我解读此时令气机的具体启示。`,
        technique: "astrology",
        anchor: lockedTerm.name,
        isLiveScrub: false,
        isLocked: true,
        updatedAt: Date.now(),
      });
      return;
    }
    clearObservatoryFocus();
  }, [scrubInfo, lockedTerm, lockedCardinal, displayPentadText, displayEclipticDeg, profileName]);
}
