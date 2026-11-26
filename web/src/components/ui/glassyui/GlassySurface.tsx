import { useEffect, useState } from "react";
import { useGlassyEngine, type GlassyEngineKind } from "../../../vendor/glassyui/glassy-engine";
import { observeGlassySurface } from "./surface-budget";

function MeasuredSurface({ host, kind }: { host: HTMLElement; kind: GlassyEngineKind }) {
  return useGlassyEngine(host, kind);
}

/** The component's content stays in its original DOM; this only supplies the filter. */
export function GlassySurface({ host, kind }: { host: HTMLElement | null; kind: GlassyEngineKind }) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    setActive(false);
    return host ? observeGlassySurface(host, setActive) : undefined;
  }, [host]);
  return active && host ? <MeasuredSurface host={host} kind={kind} /> : null;
}
