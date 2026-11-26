import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useRef, useState } from "react";
import { TechniqueGlassDialog } from "../components/TechniqueGlassDialog";
import type { DateTime } from "./dateTime";
import { PlanetariumTimeEditor } from "./timeEditor";

interface PlanetariumTimeControlProps {
  time: DateTime;
  onChange: (time: DateTime, confirmed: boolean) => void;
}

/** Keep the dialog inside the fullscreen sky when the browser is in fullscreen. */
export function PlanetariumTimeControl({ time, onChange }: PlanetariumTimeControlProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const fullscreen = typeof document === "undefined" ? null : document.fullscreenElement
    || (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement;
  const portalContainer = fullscreen && typeof HTMLElement !== "undefined" && fullscreen instanceof HTMLElement
    && trigger.current && fullscreen.contains(trigger.current) ? fullscreen : undefined;

  return <>
    <ShadcnButton unstyled ref={trigger} type="button" className={`planetarium-time-display${open ? " is-editing" : ""}`}
      aria-label={`修改观测时间，当前 ${time.format("YYYY-MM-DD HH:mm:ss")}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
      {time.format("YYYY-MM-DD HH:mm:ss")}
    </ShadcnButton>
    <TechniqueGlassDialog open={open} label="调整观测时间" className="planetarium-modal-dialog planetarium-time-dialog"
      backdropClassName="planetarium-modal-overlay" onClose={() => setOpen(false)} container={portalContainer}>
      <PlanetariumTimeEditor time={time} onChange={onChange} onClose={() => setOpen(false)} />
    </TechniqueGlassDialog>
  </>;
}
