import {
  resolveViewportBucket,
  saveRuntimeBlueprint,
  type AutoSkeletonBlueprint,
  type AutoSkeletonNode,
  type SkeletonNodeKind,
  type SkeletonRadiusHint,
} from "./autoSkeletonBlueprint";

const MAX_SURFACES = 18;
const MAX_LEAVES = 56;
const MAX_CAPTURE_HEIGHT = 920;
const MIN_CAPTURE_HEIGHT = 240;
const MAX_SETTLED_CAPTURES = 3;

interface BoxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

function isTransparent(color: string | undefined): boolean {
  if (!color) return true;
  if (color === "transparent" || color === "rgba(0, 0, 0, 0)") return true;
  const alphaMatch = /rgba?\([^,]+,[^,]+,[^,]+,\s*([0-9.]+)\s*\)/.exec(color);
  return Boolean(alphaMatch && Number(alphaMatch[1]) < 0.04);
}

function hasVisibleBorder(style: CSSStyleDeclaration): boolean {
  const widths = [
    parseFloat(style.borderTopWidth) || 0,
    parseFloat(style.borderRightWidth) || 0,
    parseFloat(style.borderBottomWidth) || 0,
    parseFloat(style.borderLeftWidth) || 0,
  ];
  if (Math.max(...widths) <= 0) return false;
  return !isTransparent(style.borderTopColor) || !isTransparent(style.borderBottomColor);
}

function parseRadiusHint(style: CSSStyleDeclaration, w: number, h: number): SkeletonRadiusHint {
  const raw = parseFloat(style.borderTopLeftRadius) || 0;
  if (raw >= Math.min(w, h) * 0.45 && Math.min(w, h) <= 64) return "full";
  if (raw >= 12) return "lg";
  if (raw >= 7) return "md";
  return "sm";
}

function rectIoU(a: AutoSkeletonNode, b: AutoSkeletonNode): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  if (x2 <= x1 || y2 <= y1) return 0;
  const inter = (x2 - x1) * (y2 - y1);
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}

function isNearDuplicate(list: AutoSkeletonNode[], candidate: AutoSkeletonNode, threshold = 0.65): boolean {
  return list.some((item) => rectIoU(item, candidate) >= threshold);
}

function hasDirectReadableText(el: Element): boolean {
  for (let child = el.firstChild; child; child = child.nextSibling) {
    if (child.nodeType === 3 && (child.nodeValue?.trim().length ?? 0) > 0) {
      return true;
    }
  }
  return false;
}

function shouldSkipSubtree(el: Element, style: CSSStyleDeclaration): boolean {
  if (style.display === "none" || style.visibility === "hidden" || parseFloat(style.opacity) === 0) return true;
  if (style.position === "fixed") return true;
  if (el.hasAttribute("data-skeleton-ignore") || el.hasAttribute("data-skeleton-hide")) return true;
  const role = el.getAttribute("role");
  if (role === "dialog" || role === "tooltip" || role === "alertdialog") return true;
  if (el.getAttribute("aria-hidden") === "true" && el.tagName !== "SVG" && el.tagName !== "CANVAS") return true;
  if (el.hasAttribute("hidden")) return true;
  if (el.getAttribute("data-testid") === "technique-skeleton") return true;
  if (el.getAttribute("data-xy-skeleton") === "true") return true;
  if (el.classList.contains("xy-sr-only") || el.classList.contains("sr-only")) return true;
  return false;
}

function computeSignature(height: number, nodes: AutoSkeletonNode[]): string {
  const bucketH = Math.round(height / 40);
  const counts: Record<SkeletonNodeKind, number> = {
    surface: 0,
    wheel: 0,
    heading: 0,
    line: 0,
    pill: 0,
    block: 0,
  };
  let hash = 2166136261;
  for (const n of nodes) {
    counts[n.k] += 1;
    const code = `${n.k[0]}${Math.round(n.x / 4)}:${Math.round(n.y / 4)}:${Math.round(n.w / 5)}:${Math.round(n.h / 5)}`;
    for (let i = 0; i < code.length; i += 1) {
      hash ^= code.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
  }
  return `h${bucketH}-s${counts.surface}w${counts.wheel}t${counts.heading}b${counts.block}p${counts.pill}l${counts.line}-${(hash >>> 0).toString(36)}`;
}

/**
 * Pure, zero-privacy DOM geometry extractor (v2).
 * Never reads text content, input values, media URLs, or user attributes — only layout rects & styles.
 */
export function captureElementBlueprint(root: HTMLElement): AutoSkeletonBlueprint | null {
  if (typeof window === "undefined") return null;
  const rootRect = root.getBoundingClientRect();
  if (rootRect.width < 160 || rootRect.height < 120) return null;

  const captureW = rootRect.width;
  const captureH = Math.max(MIN_CAPTURE_HEIGHT, Math.min(MAX_CAPTURE_HEIGHT, Math.round(rootRect.height)));
  const rootBg = window.getComputedStyle(root).backgroundColor;

  const surfaces: AutoSkeletonNode[] = [];
  const leaves: AutoSkeletonNode[] = [];

  const toNode = (
    rect: BoxRect,
    k: SkeletonNodeKind,
    r?: SkeletonRadiusHint,
  ): AutoSkeletonNode | null => {
    const relX = rect.left - rootRect.left;
    const relY = rect.top - rootRect.top;
    if (relY >= captureH - 6 || relY + rect.height <= 2) return null;
    if (relX >= captureW - 4 || relX + rect.width <= 2) return null;

    const clampedX = Math.max(0, relX);
    const clampedY = Math.max(0, relY);
    const clampedW = Math.min(captureW - clampedX, rect.width - Math.max(0, -relX));
    const clampedH = Math.min(captureH - clampedY, rect.height - Math.max(0, -relY));
    if (clampedW < 12 || clampedH < 6) return null;

    return {
      x: round1((clampedX / captureW) * 100),
      y: round1((clampedY / captureH) * 100),
      w: round1((clampedW / captureW) * 100),
      h: round1((clampedH / captureH) * 100),
      k,
      ...(r && r !== "sm" ? { r } : {}),
    };
  };

  const pushLeaf = (node: AutoSkeletonNode | null, iouThreshold = 0.62) => {
    if (node && leaves.length < MAX_LEAVES && !isNearDuplicate(leaves, node, iouThreshold)) {
      leaves.push(node);
    }
  };

  const walk = (el: Element, depth: number) => {
    if (depth > 14 || (surfaces.length >= MAX_SURFACES && leaves.length >= MAX_LEAVES)) return;
    const style = window.getComputedStyle(el);
    if (shouldSkipSubtree(el, style)) return;

    const rect = el.getBoundingClientRect();
    if (rect.width < 12 || rect.height < 8) return;
    if (rect.top - rootRect.top >= captureH) return;

    const tag = el.tagName.toUpperCase();

    // 0. Explicit custom widget bone hook
    if (el.hasAttribute("data-skeleton-block")) {
      pushLeaf(toNode(rect, "block", parseRadiusHint(style, rect.width, rect.height)), 0.7);
      return;
    }

    // 1. Large square SVG / Canvas chart -> semantic circular "wheel" bone
    if ((tag === "SVG" || tag === "CANVAS") && rect.width >= 120 && rect.height >= 120) {
      const aspect = rect.width / rect.height;
      const isWheel = aspect >= 0.78 && aspect <= 1.28;
      pushLeaf(toNode(rect, isWheel ? "wheel" : "block", isWheel ? "full" : "md"), 0.72);
      return;
    }
    if (tag === "SVG") return;

    // 2. Images / avatars / media frames
    if ((tag === "IMG" || tag === "VIDEO") && rect.width >= 24 && rect.height >= 24) {
      const radius = parseRadiusHint(style, rect.width, rect.height);
      pushLeaf(toNode(rect, "block", radius), 0.72);
      return;
    }

    // 3. Table row -> single clean horizontal strip instead of noisy individual micro-cells
    if (tag === "TR" && rect.height >= 18 && rect.height <= 64 && rect.width >= 100) {
      const barRect: BoxRect = {
        left: rect.left + 8,
        top: rect.top + Math.max(4, (rect.height - 11) / 2),
        width: Math.max(24, rect.width - 16),
        height: 10,
      };
      pushLeaf(toNode(barRect, "line"), 0.7);
      return;
    }

    // 4. Interactive controls (button, input, select, textarea, tab)
    const role = el.getAttribute("role");
    const isInteractive = tag === "BUTTON" || tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA"
      || role === "tab" || role === "combobox" || role === "option";
    if (isInteractive && rect.width >= 36 && rect.height >= 20 && rect.height <= 62 && rect.width <= captureW * 0.75) {
      const radius = parseRadiusHint(style, rect.width, rect.height);
      const kind: SkeletonNodeKind = radius === "full" || (tag === "BUTTON" && rect.height <= 36 && rect.width <= 160)
        ? "pill"
        : "block";
      pushLeaf(toNode(rect, kind, radius), 0.7);
      return;
    }

    // 5. Layer 1: Distinct structural surface container (card, palace, panel, sidebar)
    const area = rect.width * rect.height;
    const isWholeRoot = rect.width >= captureW * 0.96 && rect.height >= captureH * 0.94;
    const distinctSurface = !isWholeRoot
      && area >= 7200
      && rect.width >= 104
      && rect.height >= 56
      && (hasVisibleBorder(style) || (!isTransparent(style.backgroundColor) && style.backgroundColor !== rootBg));

    if (distinctSurface && surfaces.length < MAX_SURFACES) {
      const radius = parseRadiusHint(style, rect.width, rect.height);
      const surfaceNode = toNode(rect, "surface", radius);
      if (surfaceNode && !isNearDuplicate(surfaces, surfaceNode, 0.76)) {
        surfaces.push(surfaceNode);
      }
    }

    // 6. Layer 2: Headings (strong tone) & clean body text leaf lines (base tone)
    const isMajorHeading = /^H[1-3]$/.test(tag) || (parseFloat(style.fontSize) >= 20 && hasDirectReadableText(el));
    const isMinorHeading = /^H[4-6]$/.test(tag);
    if ((isMajorHeading || isMinorHeading || hasDirectReadableText(el)) && rect.height >= 10 && rect.height <= 64 && rect.width >= 32) {
      const lineHeight = isMajorHeading
        ? Math.min(20, Math.max(13, Math.round(rect.height * 0.54)))
        : Math.min(11, Math.max(8, Math.round(rect.height * 0.44)));
      const lineW = Math.min(rect.width, captureW * (isMajorHeading ? 0.58 : 0.65));
      const lineRect: BoxRect = {
        left: rect.left,
        top: rect.top + Math.max(0, (rect.height - lineHeight) / 2),
        width: lineW,
        height: lineHeight,
      };
      pushLeaf(toNode(lineRect, isMajorHeading ? "heading" : "line"), 0.62);
      if (isMajorHeading || isMinorHeading || el.children.length === 0) return;
    }

    for (let child = el.firstElementChild; child; child = child.nextElementSibling) {
      walk(child, depth + 1);
    }
  };

  for (let child = root.firstElementChild; child; child = child.nextElementSibling) {
    walk(child, 0);
  }

  const nodes = [...surfaces, ...leaves];
  if (nodes.length < 3) return null;

  return {
    v: 2,
    h: captureH,
    sig: computeSignature(captureH, nodes),
    ts: Date.now(),
    nodes,
  };
}

/**
 * Self-healing passive DOM observer:
 * - Captures once initial layout settles;
 * - Watches async DOM/loading transitions via debounced MutationObserver so pages
 *   taking >450ms (async charts, deferred curation blocks, dynamic sub-views) always
 *   capture once real content mounts, and future page layout edits auto-update!
 * - Re-captures cleanly when viewport crosses mobile/tablet/desktop bucket.
 */
export function observeAndCaptureBlueprint(
  root: HTMLElement,
  key: string,
  settleMs = 450,
): () => void {
  if (typeof window === "undefined") return () => {};
  let disposed = false;
  let timerId: number | undefined;
  let idleId: number | undefined;
  let lastBucket = resolveViewportBucket();
  let settledCaptures = 0;

  const isStillLoading = () =>
    root.getAttribute("data-xy-skeleton") === "true"
    || root.getAttribute("aria-busy") === "true"
    || Boolean(root.querySelector('[data-testid="technique-skeleton"], [data-xy-skeleton="true"], [aria-busy="true"]'));

  const runCapture = () => {
    if (disposed || !root.isConnected) return;
    if (root.closest(".xy-observatory-chart-preview")) return;
    if (isStillLoading()) return;

    const bucket = resolveViewportBucket();
    const bp = captureElementBlueprint(root);
    if (!bp) return;

    saveRuntimeBlueprint(key, bucket, bp);
    settledCaptures += 1;
    if (settledCaptures >= MAX_SETTLED_CAPTURES) {
      mutationObserver?.disconnect();
    }
  };

  const schedule = (delay: number) => {
    if (disposed) return;
    if (timerId !== undefined) window.clearTimeout(timerId);
    timerId = window.setTimeout(() => {
      timerId = undefined;
      if (disposed) return;
      const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
      if (typeof ric === "function") {
        idleId = ric(runCapture, { timeout: 1200 });
      } else {
        runCapture();
      }
    }, delay);
  };

  const mutationObserver = typeof MutationObserver !== "undefined"
    ? new MutationObserver(() => {
      if (disposed || settledCaptures >= MAX_SETTLED_CAPTURES) return;
      schedule(650);
    })
    : undefined;
  mutationObserver?.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-xy-skeleton", "aria-busy", "hidden"],
  });

  const resizeObserver = typeof ResizeObserver !== "undefined"
    ? new ResizeObserver(() => {
      const nextBucket = resolveViewportBucket();
      if (nextBucket !== lastBucket) {
        lastBucket = nextBucket;
        settledCaptures = 0;
        schedule(500);
      }
    })
    : undefined;
  resizeObserver?.observe(root);

  schedule(settleMs);

  return () => {
    disposed = true;
    if (timerId !== undefined) window.clearTimeout(timerId);
    const cic = (window as unknown as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
    if (idleId !== undefined && typeof cic === "function") cic(idleId);
    mutationObserver?.disconnect();
    resizeObserver?.disconnect();
  };
}

// Expose extractor hook on window for `pnpm skeleton:seed` / `pnpm skeleton:check`.
if (typeof window !== "undefined") {
  (window as unknown as { __XY_CAPTURE_SKELETON__?: typeof captureElementBlueprint }).__XY_CAPTURE_SKELETON__ = captureElementBlueprint;
}
