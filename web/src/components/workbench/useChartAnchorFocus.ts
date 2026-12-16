import { useEffect, useMemo, useRef } from "react";
import type { ChartAnchorRef } from "../../ai/provenanceContracts";

export const CHART_FOCUS_ANCHOR_EVENT = "xuanyu:chart-focus-anchor";
const PENDING_ANCHOR_TTL_MS = 4000;
const PULSE_DURATION_MS = 1500;

interface PendingChartAnchor {
  anchor: ChartAnchorRef;
  expiresAt: number;
}

let pendingChartAnchor: PendingChartAnchor | null = null;

const pulseCleanupMap = new WeakMap<Element, () => void>();

function normalizeToken(value: string | undefined | null): string {
  return String(value ?? "").trim().toLowerCase();
}

function matchesAcceptedTechniques(
  anchor: ChartAnchorRef | null | undefined,
  acceptedTechniques: readonly string[],
): boolean {
  if (!anchor || acceptedTechniques.length === 0) return false;
  const accepted = new Set(acceptedTechniques.map(normalizeToken).filter(Boolean));
  if (accepted.has("*")) return true;
  const candidates = [
    anchor.kind,
    anchor.menuId,
    anchor.techniqueKey,
    anchor.subtabId,
  ]
    .map(normalizeToken)
    .filter(Boolean);
  return candidates.some((token) => accepted.has(token));
}

function readValidPendingAnchor(): ChartAnchorRef | null {
  if (!pendingChartAnchor) return null;
  if (Date.now() > pendingChartAnchor.expiresAt) {
    pendingChartAnchor = null;
    return null;
  }
  return pendingChartAnchor.anchor;
}

/**
 * 清除模块级 pending 盘面锚点（供测试或显式消费后清理）。
 */
export function clearPendingChartFocusAnchor(): void {
  pendingChartAnchor = null;
}

/**
 * 派发盘面高精度聚焦锚点。
 * 同时写入带 4 秒 TTL 的模块级 pending 槽位，确保从 `#ai` 跨页跳往 `#chart`
 * 或盘面懒加载晚 100-300ms 挂载时不会漏掉锚点。
 */
export function dispatchChartFocusAnchor(anchor: ChartAnchorRef): void {
  pendingChartAnchor = {
    anchor,
    expiresAt: Date.now() + PENDING_ANCHOR_TTL_MS,
  };
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<ChartAnchorRef>(CHART_FOCUS_ANCHOR_EVENT, { detail: anchor }),
  );
}

/**
 * 在盘面/工作台内消费匹配的 `ChartAnchorRef`。
 * - 挂载时若存在未过期且归属当前技法的 pending 锚点，立即重放并清除 pending；
 * - 后续收到 `xuanyu:chart-focus-anchor` 事件且匹配时同样消费并触发回调。
 */
export function useChartAnchorFocus(
  acceptedTechniques: readonly string[],
  onFocus: (anchor: ChartAnchorRef) => void,
): void {
  const onFocusRef = useRef(onFocus);
  onFocusRef.current = onFocus;

  const acceptedKey = useMemo(
    () => acceptedTechniques.map(normalizeToken).filter(Boolean).join("|"),
    [acceptedTechniques],
  );

  const acceptedList = useMemo(
    () => (acceptedKey ? acceptedKey.split("|") : []),
    [acceptedKey],
  );

  useEffect(() => {
    if (typeof window === "undefined" || acceptedList.length === 0) return;

    const pending = readValidPendingAnchor();
    if (pending && matchesAcceptedTechniques(pending, acceptedList)) {
      pendingChartAnchor = null;
      onFocusRef.current(pending);
    }

    const handleEvent = (event: Event) => {
      const detail = (event as CustomEvent<ChartAnchorRef>).detail;
      if (!detail || !matchesAcceptedTechniques(detail, acceptedList)) return;
      if (pendingChartAnchor && pendingChartAnchor.anchor === detail) {
        pendingChartAnchor = null;
      } else if (matchesAcceptedTechniques(pendingChartAnchor?.anchor, acceptedList)) {
        pendingChartAnchor = null;
      }
      onFocusRef.current(detail);
    };

    window.addEventListener(CHART_FOCUS_ANCHOR_EVENT, handleEvent);
    return () => window.removeEventListener(CHART_FOCUS_ANCHOR_EVENT, handleEvent);
  }, [acceptedList]);
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/**
 * 平滑滚动定位目标盘面元素并施加 1.5s 朱砂（`--xy-seal`）脉冲高亮框，随后自动复原。
 * 在 `prefers-reduced-motion: reduce` 下自动退化为瞬时滚动与静态边框，无抖动。
 */
export function pulseAnchorElement(
  selectorOrEl: string | Element | null | undefined,
): void {
  if (typeof document === "undefined" || !selectorOrEl) return;
  const el =
    typeof selectorOrEl === "string"
      ? document.querySelector(selectorOrEl)
      : selectorOrEl;
  if (!el || !(el instanceof HTMLElement || el instanceof SVGElement)) return;

  const reduced = prefersReducedMotion();

  if (typeof el.scrollIntoView === "function") {
    try {
      const rect = typeof el.getBoundingClientRect === "function" ? el.getBoundingClientRect() : null;
      const inEmbeddedPreview = Boolean(el.closest?.(".xy-observatory-chart-preview"));
      const isTallBoard = Boolean(rect && rect.height > Math.min(260, (window.innerHeight || 900) * 0.42));
      if (inEmbeddedPreview && isTallBoard) {
        // 整盘切入内嵌实盘时保持顶部工具栏与盘面上沿完整可见，避免滚动裁切顶栏或第一行宫位
        const host = el.closest?.(".xy-obs-chart-host");
        if (host && host.scrollTop > 0) {
          host.scrollTo?.({ top: 0, behavior: reduced ? "auto" : "smooth" });
        }
      } else {
        el.scrollIntoView({
          behavior: reduced ? "auto" : "smooth",
          block: inEmbeddedPreview || isTallBoard ? "nearest" : "center",
          inline: "nearest",
        });
      }
    } catch {
      /* ignore non-layout environments */
    }
  }

  const prevCleanup = pulseCleanupMap.get(el);
  if (prevCleanup) prevCleanup();

  const styleTarget = el.style;
  const prevOutline = styleTarget.outline;
  const prevOutlineOffset = styleTarget.outlineOffset;
  const prevBoxShadow = styleTarget.boxShadow;
  const prevBorderRadius = styleTarget.borderRadius;
  const prevAttr = el.getAttribute("data-xy-anchor-pulse");

  el.setAttribute("data-xy-anchor-pulse", "true");
  styleTarget.outline = "2px solid var(--xy-seal, #b23a2c)";
  styleTarget.outlineOffset = "2px";
  styleTarget.boxShadow =
    "0 0 0 4px color-mix(in srgb, var(--xy-seal, #b23a2c) 24%, transparent)";
  if (!prevBorderRadius) {
    styleTarget.borderRadius = "var(--xy-radius-sm, 6px)";
  }

  let animation: Animation | null = null;
  if (!reduced && typeof el.animate === "function") {
    try {
      animation = el.animate(
        [
          {
            boxShadow:
              "0 0 0 1px color-mix(in srgb, var(--xy-seal, #b23a2c) 38%, transparent)",
          },
          {
            boxShadow:
              "0 0 0 7px color-mix(in srgb, var(--xy-seal, #b23a2c) 28%, transparent)",
          },
          {
            boxShadow:
              "0 0 0 3px color-mix(in srgb, var(--xy-seal, #b23a2c) 16%, transparent)",
          },
        ],
        { duration: 750, iterations: 2, easing: "ease-out" },
      );
    } catch {
      animation = null;
    }
  }

  let timerId = 0;
  const cleanup = () => {
    if (timerId) window.clearTimeout(timerId);
    try {
      animation?.cancel();
    } catch {
      /* ignore */
    }
    if (prevAttr === null) el.removeAttribute("data-xy-anchor-pulse");
    else el.setAttribute("data-xy-anchor-pulse", prevAttr);
    styleTarget.outline = prevOutline;
    styleTarget.outlineOffset = prevOutlineOffset;
    styleTarget.boxShadow = prevBoxShadow;
    styleTarget.borderRadius = prevBorderRadius;
    pulseCleanupMap.delete(el);
  };

  timerId = window.setTimeout(cleanup, PULSE_DURATION_MS);
  pulseCleanupMap.set(el, cleanup);
}

/**
 * 在指定容器内按文本片段查找最匹配的交互元素，供盘面无显式 data 属性时辅助脉冲定位。
 */
export function findAnchorElementByText(
  root: ParentNode | null | undefined,
  needle: string | undefined | null,
  selector = "button, [role='button'], [data-branch], td, tr",
): Element | null {
  const clean = String(needle ?? "").trim();
  if (!root || !clean) return null;
  const candidates = root.querySelectorAll(selector);
  for (const node of candidates) {
    const text = node.textContent?.trim() || "";
    if (text && text.includes(clean)) {
      return node;
    }
  }
  return null;
}
