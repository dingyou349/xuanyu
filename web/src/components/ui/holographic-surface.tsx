import { useEffect, type RefObject } from "react";
import { attachHolographicMotion, type HolographicMotionMode } from "@/design/holographicMotion";
import "./holographic-surface.css";

export function useHolographicMotion(scope: RefObject<HTMLElement | null>, mode: HolographicMotionMode = "card") {
  useEffect(() => {
    if (scope.current) return attachHolographicMotion(scope.current, mode);
  }, [scope, mode]);
}

export function HolographicLayers() {
  return (
    <span className="xy-holographic-effect" aria-hidden="true">
      <span className="xy-holographic-foil" />
      <span className="xy-holographic-glare" />
      <span className="xy-holographic-rim"><span /></span>
    </span>
  );
}
