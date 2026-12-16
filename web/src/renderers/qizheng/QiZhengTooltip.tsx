import { useBoundedFloating } from "@/components/shared/floatingPosition";
import { useRef } from "react";
import { createPortal } from "react-dom";

type TooltipInfo = { x: number; y: number; text: string };

/** All four Guolao wheels share the same viewport-aware, non-interactive tooltip. */
export function QiZhengTooltip({ info }: { info: TooltipInfo }) {
  const element = useRef<HTMLDivElement>(null);
  const position = useBoundedFloating(element, info, { margin: 8, gapX:14, gapY:16, flipX:true, flipY:true }, info.text);

  if (typeof document === "undefined" || !document.body) return null;
  return createPortal(
    <div ref={element} className="xuanyu-guolao-moira-tooltip" role="tooltip"
      style={{ position: "fixed", left: position.left, top: position.top, zIndex: "var(--xy-z-tooltip)", pointerEvents: "none" }}>
      {info.text}
    </div>, document.body,
  );
}
