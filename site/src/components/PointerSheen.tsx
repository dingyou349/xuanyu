import { useCallback, useRef } from "react";
import type { HTMLAttributes, PointerEvent, ReactNode, Ref } from "react";

/**
 * 桌面指针柔和微光：仅在鼠标/触控笔设备上更新局部 CSS 变量，
 * 呈现极轻光学表面折光，零重排且不干扰触控体验。
 */
function usePointerSheen<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const rafRef = useRef<number | null>(null);
  const pendingRef = useRef<{ x: number; y: number } | null>(null);

  const onPointerMove = useCallback((event: PointerEvent<T>) => {
    if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
    const node = ref.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    pendingRef.current = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      const point = pendingRef.current;
      const current = ref.current;
      if (!point || !current) return;
      current.style.setProperty("--sheen-x", `${point.x.toFixed(1)}px`);
      current.style.setProperty("--sheen-y", `${point.y.toFixed(1)}px`);
      current.setAttribute("data-sheen-active", "true");
    });
  }, []);

  const onPointerLeave = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    ref.current?.removeAttribute("data-sheen-active");
  }, []);

  return { ref, onPointerMove, onPointerLeave };
}

interface ObsidianPlateProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  codexFrame?: boolean;
  containerRef?: Ref<HTMLDivElement>;
}

export function ObsidianPlate({ children, className = "", codexFrame = false, containerRef, ...rest }: ObsidianPlateProps) {
  const { ref, onPointerMove, onPointerLeave } = usePointerSheen<HTMLDivElement>();
  const setNode = useCallback(
    (node: HTMLDivElement | null) => {
      ref.current = node;
      if (typeof containerRef === "function") containerRef(node);
      else if (containerRef && "current" in containerRef) (containerRef as { current: HTMLDivElement | null }).current = node;
    },
    [ref, containerRef],
  );
  return (
    <div
      ref={setNode}
      className={`xy-obsidian-plate${codexFrame ? " xy-codex-frame" : ""} ${className}`.trim()}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      {...rest}
    >
      {children}
    </div>
  );
}
