import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SynastryBoardContent, type SynastryBoardProps } from "../SynastryBoard";
import { RelativePairSelector, type RelativePairSelectorHandle } from "./RelativePairSelector";
import { useRelativeWorkbenchSettings } from "./RelativeSettingsSidebar";
import { useCompactViewport } from "../../pages/home/useCompactViewport";

/** Keeps the draft pair and the sidebar's chart settings on one calculation path. */
export function RelativeWorkbench({ chart, theme, variant, onRecalculate, onOpenSingle }: SynastryBoardProps & {
  onRecalculate?: (params: any, name?: string) => void;
  onOpenSingle?: (settings: Record<string, unknown>) => void;
}) {
  const settings = useRelativeWorkbenchSettings(chart);
  const selector = useRef<RelativePairSelectorHandle>(null);
  const desktopHost = useRef<HTMLDivElement>(null);
  const phone = useCompactViewport("(max-width: 767px)");
  const [selectorTarget] = useState<HTMLElement | null>(() => typeof document === "undefined" ? null : document.createElement("div"));
  useLayoutEffect(() => {
    if (!phone && desktopHost.current && selectorTarget && selectorTarget.parentNode !== desktopHost.current)
      desktopHost.current.appendChild(selectorTarget);
  }, [phone, selectorTarget]);
  const pairSelector = onRecalculate && <RelativePairSelector ref={selector} chart={chart} settings={settings.params}
    disabled={!!settings.error} onRecalculate={(params, name) => {
      settings.recalculate();
      onRecalculate(params, name);
    }} />;
  return <div className="relative-workbench-root">
    {onRecalculate && <div className="relative-pair-host" ref={desktopHost} />}
    {selectorTarget ? createPortal(pairSelector, selectorTarget) : pairSelector}
    <SynastryBoardContent chart={chart} theme={theme} variant={variant} relativeSettings={settings}
      onOpenSingle={onOpenSingle} onRecalculatePair={onRecalculate ? () => selector.current?.apply() : undefined}
      mobilePairSelector={phone && onRecalculate ? <div ref={(node) => {
        if (node && selectorTarget && selectorTarget.parentNode !== node) node.appendChild(selectorTarget);
      }} /> : undefined} />
  </div>;
}
