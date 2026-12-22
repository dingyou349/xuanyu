/**
 * HarmonyOS 一多双维断点（宽 × 高宽比）+ Apple iOS 27 / iPadOS Size Class
 * + W3C Device Posture / Viewport Segments 统一折叠屏布局引擎。
 *
 * 严格依据实时窗口尺寸、高宽比与物理折痕分段推导布局状态，绝不硬编码设备型号或 UA。
 */

export type HarmonyWidthBp = "xs" | "sm" | "md" | "lg" | "xl" | "xxl";
export type HarmonyAspectBp = "sm" | "md" | "lg";
export type AppleSizeClass = "compact" | "regular";
export type FoldPosture = "continuous" | "book" | "tabletop";
export type FoldNavMode = "mobile-compact" | "mobile" | "rail" | "rail-collapsible" | "sidebar";

export type FoldFormFactor =
  | "cover-square"
  | "phone"
  | "phone-wide"
  | "compact-landscape"
  | "fold-inner-portrait"
  | "fold-inner-landscape"
  | "trifold-wide"
  | "desktop";

export interface ViewportSegmentRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface FoldSegmentMetrics {
  orientation: "horizontal" | "vertical";
  firstSize: number;
  secondSize: number;
  hingeSize: number;
  hingeOffset: number;
}

export interface FoldViewportState {
  width: number;
  height: number;
  aspectRatio: number;
  widthBp: HarmonyWidthBp;
  aspectBp: HarmonyAspectBp;
  sizeClass: AppleSizeClass;
  formFactor: FoldFormFactor;
  navMode: FoldNavMode;
  posture: FoldPosture;
  segments: FoldSegmentMetrics | null;
  /** True when height is tight (<= 500px) and chrome should condense. */
  shortViewport: boolean;
  /** True when unfolded into dual-column-capable foldable/tablet range (600–1279px). */
  isFoldableRailTier: boolean;
}

export interface ComputeFoldViewportInput {
  width: number;
  height: number;
  devicePosture?: string | null;
  viewportSegments?: readonly ViewportSegmentRect[] | null;
  horizontalSegmentsMatch?: boolean;
  verticalSegmentsMatch?: boolean;
  foldedMediaMatch?: boolean;
  previewPosture?: "book" | "tabletop" | null;
  previewHingePx?: number;
}

export function classifyHarmonyWidthBp(width: number): HarmonyWidthBp {
  if (width < 320) return "xs";
  if (width < 600) return "sm";
  if (width < 840) return "md";
  if (width < 1080) return "lg";
  if (width < 1440) return "xl";
  return "xxl";
}

/**
 * HarmonyOS 纵向断点定义（窗口高宽比 height / width）：
 * - sm: < 0.8（横向扁平窗口，如横屏手机、iPhone Duo 横屏、三折叠全展开、桌面宽屏）
 * - md: [0.8, 1.2)（类方形窗口，如 Pura X 外屏 326×326、Mate X 双折叠展开态 760×820）
 * - lg: >= 1.2（纵向修长窗口，如直板手机、Pura X 16:10 阔内屏 440×707、iPhone Duo 竖屏 669×867）
 */
export function classifyHarmonyAspectBp(width: number, height: number): HarmonyAspectBp {
  const safeW = Math.max(1, width);
  const ratio = height / safeW;
  if (ratio < 0.8) return "sm";
  if (ratio < 1.2) return "md";
  return "lg";
}

function deriveSegmentMetrics(
  width: number,
  height: number,
  segments?: readonly ViewportSegmentRect[] | null,
): FoldSegmentMetrics | null {
  if (!segments || segments.length < 2) return null;
  const first = segments[0];
  const second = segments[1];
  const horizontalSplit = Math.abs(second.left - first.left) >= Math.abs(second.top - first.top);
  if (horizontalSplit) {
    const ordered = first.left <= second.left ? [first, second] : [second, first];
    const hingeOffset = ordered[0].left + ordered[0].width;
    const hingeSize = Math.max(0, ordered[1].left - hingeOffset);
    return {
      orientation: "horizontal",
      firstSize: Math.max(120, Math.round(ordered[0].width)),
      secondSize: Math.max(120, Math.round(ordered[1].width)),
      hingeSize: Math.round(hingeSize),
      hingeOffset: Math.round(hingeOffset),
    };
  }
  const ordered = first.top <= second.top ? [first, second] : [second, first];
  const hingeOffset = ordered[0].top + ordered[0].height;
  const hingeSize = Math.max(0, ordered[1].top - hingeOffset);
  return {
    orientation: "vertical",
    firstSize: Math.max(120, Math.round(ordered[0].height)),
    secondSize: Math.max(120, Math.round(ordered[1].height)),
    hingeSize: Math.round(hingeSize),
    hingeOffset: Math.round(hingeOffset),
  };
}

export function computeFoldViewportState(input: ComputeFoldViewportInput): FoldViewportState {
  const width = Math.max(240, Math.round(input.width || 0));
  const height = Math.max(240, Math.round(input.height || 0));
  const aspectRatio = Number((height / width).toFixed(3));
  const widthBp = classifyHarmonyWidthBp(width);
  const aspectBp = classifyHarmonyAspectBp(width, height);
  const sizeClass: AppleSizeClass = width >= 600 ? "regular" : "compact";
  const shortViewport = height <= 500;

  let formFactor: FoldFormFactor;
  if (width >= 1280) {
    formFactor = "desktop";
  } else if (width >= 1080) {
    formFactor = "trifold-wide";
  } else if (width >= 840) {
    formFactor = "fold-inner-landscape";
  } else if (width >= 600) {
    formFactor = height <= 500 || aspectBp === "sm" ? "compact-landscape" : "fold-inner-portrait";
  } else if (width <= 420 && height <= 420) {
    formFactor = "cover-square";
  } else if (height <= 500 && width > height) {
    formFactor = "compact-landscape";
  } else if (width >= 420) {
    formFactor = "phone-wide";
  } else {
    formFactor = "phone";
  }

  let navMode: FoldNavMode;
  if (width >= 1280) {
    navMode = "sidebar";
  } else if (width >= 1024) {
    navMode = "rail-collapsible";
  } else if (width >= 600) {
    navMode = "rail";
  } else if (formFactor === "cover-square" || formFactor === "compact-landscape") {
    navMode = "mobile-compact";
  } else {
    navMode = "mobile";
  }

  const hingeFallback = Math.max(0, Math.min(64, Math.round(input.previewHingePx ?? 24)));
  let segments = deriveSegmentMetrics(width, height, input.viewportSegments);
  let posture: FoldPosture = "continuous";

  if (input.previewPosture === "book") {
    posture = "book";
    const half = Math.max(160, Math.floor((width - hingeFallback) / 2));
    segments = {
      orientation: "horizontal",
      firstSize: half,
      secondSize: Math.max(160, width - half - hingeFallback),
      hingeSize: hingeFallback,
      hingeOffset: half,
    };
  } else if (input.previewPosture === "tabletop") {
    posture = "tabletop";
    const half = Math.max(140, Math.floor((height - hingeFallback) / 2));
    segments = {
      orientation: "vertical",
      firstSize: half,
      secondSize: Math.max(140, height - half - hingeFallback),
      hingeSize: hingeFallback,
      hingeOffset: half,
    };
  } else if (segments) {
    posture = segments.orientation === "horizontal" ? "book" : "tabletop";
  } else if (input.horizontalSegmentsMatch) {
    posture = "book";
    const half = Math.max(160, Math.floor((width - hingeFallback) / 2));
    segments = {
      orientation: "horizontal",
      firstSize: half,
      secondSize: Math.max(160, width - half - hingeFallback),
      hingeSize: hingeFallback,
      hingeOffset: half,
    };
  } else if (input.verticalSegmentsMatch) {
    posture = "tabletop";
    const half = Math.max(140, Math.floor((height - hingeFallback) / 2));
    segments = {
      orientation: "vertical",
      firstSize: half,
      secondSize: Math.max(140, height - half - hingeFallback),
      hingeSize: hingeFallback,
      hingeOffset: half,
    };
  } else if (input.devicePosture === "folded" || input.foldedMediaMatch) {
    posture = width >= height ? "book" : "tabletop";
    if (posture === "book") {
      const half = Math.max(160, Math.floor((width - hingeFallback) / 2));
      segments = {
        orientation: "horizontal",
        firstSize: half,
        secondSize: Math.max(160, width - half - hingeFallback),
        hingeSize: hingeFallback,
        hingeOffset: half,
      };
    } else {
      const half = Math.max(140, Math.floor((height - hingeFallback) / 2));
      segments = {
        orientation: "vertical",
        firstSize: half,
        secondSize: Math.max(140, height - half - hingeFallback),
        hingeSize: hingeFallback,
        hingeOffset: half,
      };
    }
  }

  return {
    width,
    height,
    aspectRatio,
    widthBp,
    aspectBp,
    sizeClass,
    formFactor,
    navMode,
    posture,
    segments,
    shortViewport,
    isFoldableRailTier: navMode === "rail" || navMode === "rail-collapsible",
  };
}

export function parseFoldPreviewQuery(search: string): {
  previewPosture: "book" | "tabletop" | null;
  previewHingePx: number;
} {
  if (!search) return { previewPosture: null, previewHingePx: 24 };
  const params = new URLSearchParams(search);
  const rawPosture = params.get("fold_posture")?.trim().toLowerCase();
  const previewPosture = rawPosture === "book" || rawPosture === "tabletop" ? rawPosture : null;
  const rawHinge = Number(params.get("fold_hinge"));
  const previewHingePx = Number.isFinite(rawHinge) && rawHinge >= 0 ? Math.min(64, Math.round(rawHinge)) : 24;
  return { previewPosture, previewHingePx };
}

type BrowserNavigatorWithPosture = Navigator & {
  devicePosture?: {
    type?: string;
    addEventListener?: (type: string, cb: () => void) => void;
    removeEventListener?: (type: string, cb: () => void) => void;
  };
};

type BrowserVisualViewportWithSegments = VisualViewport & {
  segments?: readonly ViewportSegmentRect[];
};

type BrowserWindowWithSegments = Window & {
  getWindowSegments?: () => readonly ViewportSegmentRect[];
};

export function readLiveFoldViewportState(): FoldViewportState {
  if (typeof window === "undefined") {
    return computeFoldViewportState({ width: 1440, height: 900 });
  }
  const win = window as BrowserWindowWithSegments;
  const vv = window.visualViewport as BrowserVisualViewportWithSegments | null | undefined;
  const nav = navigator as BrowserNavigatorWithPosture;
  const width = window.innerWidth || document.documentElement.clientWidth || 1440;
  const height = window.innerHeight || document.documentElement.clientHeight || 900;
  const segments = vv?.segments ?? win.getWindowSegments?.() ?? null;
  const safeMatch = (q: string) => {
    try {
      return typeof window.matchMedia === "function" && window.matchMedia(q).matches;
    } catch {
      return false;
    }
  };
  const { previewPosture, previewHingePx } = parseFoldPreviewQuery(window.location?.search ?? "");

  return computeFoldViewportState({
    width,
    height,
    devicePosture: nav.devicePosture?.type ?? null,
    viewportSegments: segments,
    horizontalSegmentsMatch: safeMatch("(horizontal-viewport-segments: 2)"),
    verticalSegmentsMatch: safeMatch("(vertical-viewport-segments: 2)"),
    foldedMediaMatch: safeMatch("(device-posture: folded)"),
    previewPosture,
    previewHingePx,
  });
}

export function applyFoldViewportToDocument(state: FoldViewportState): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.bpW = state.widthBp;
  root.dataset.bpH = state.aspectBp;
  root.dataset.sizeClass = state.sizeClass;
  root.dataset.foldForm = state.formFactor;
  root.dataset.foldNav = state.navMode;
  root.dataset.foldPosture = state.posture;

  if (state.shortViewport) root.dataset.foldShort = "true";
  else delete root.dataset.foldShort;

  if (state.width >= 1600) root.dataset.viewportWide = "ultra";
  else delete root.dataset.viewportWide;

  if (state.width <= 360) root.dataset.viewportNarrow = "compact";
  else delete root.dataset.viewportNarrow;

  if (state.segments && state.segments.orientation === "horizontal") {
    root.style.setProperty("--xy-seg-left-w", `${state.segments.firstSize}px`);
    root.style.setProperty("--xy-seg-right-w", `${state.segments.secondSize}px`);
    root.style.setProperty("--xy-seg-hinge-w", `${state.segments.hingeSize}px`);
    root.style.removeProperty("--xy-seg-top-h");
    root.style.removeProperty("--xy-seg-bottom-h");
    root.style.removeProperty("--xy-seg-hinge-h");
  } else if (state.segments && state.segments.orientation === "vertical") {
    root.style.setProperty("--xy-seg-top-h", `${state.segments.firstSize}px`);
    root.style.setProperty("--xy-seg-bottom-h", `${state.segments.secondSize}px`);
    root.style.setProperty("--xy-seg-hinge-h", `${state.segments.hingeSize}px`);
    root.style.removeProperty("--xy-seg-left-w");
    root.style.removeProperty("--xy-seg-right-w");
    root.style.removeProperty("--xy-seg-hinge-w");
  } else {
    root.style.removeProperty("--xy-seg-left-w");
    root.style.removeProperty("--xy-seg-right-w");
    root.style.removeProperty("--xy-seg-hinge-w");
    root.style.removeProperty("--xy-seg-top-h");
    root.style.removeProperty("--xy-seg-bottom-h");
    root.style.removeProperty("--xy-seg-hinge-h");
  }
}
