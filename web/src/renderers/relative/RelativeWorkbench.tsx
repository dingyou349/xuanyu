import "@/styles/modules/astro/astro-styles";
import { SynastryBoardContent, type SynastryBoardProps } from "./SynastryBoard";
import { RelativePairSelectorView, useRelativePairDraft } from "./RelativePairSelector";
import { useRelativeWorkbenchSettings } from "./RelativeSettingsSidebar";

/** Keeps the draft pair and the sidebar's chart settings on one calculation path without portals. */
export function RelativeWorkbench({ chart, theme, variant, onRecalculate, onOpenSingle }: SynastryBoardProps & {
  onRecalculate?: (params: Record<string, unknown>, name?: string) => void;
  onOpenSingle?: (settings: Record<string, unknown>) => void;
}) {
  const settings = useRelativeWorkbenchSettings(chart);
  const pairDraft = useRelativePairDraft({
    chart,
    settings: settings.params,
    disabled: !!settings.error,
    onRecalculate: onRecalculate
      ? (params, name) => {
          settings.recalculate();
          onRecalculate(params, name);
        }
      : undefined,
  });

  const compactPairSelector = onRecalculate ? <RelativePairSelectorView draft={pairDraft} compact /> : undefined;
  const fullPairSelector = onRecalculate ? <RelativePairSelectorView draft={pairDraft} /> : undefined;

  return (
    <div className="relative-workbench-root">
      <SynastryBoardContent
        chart={chart}
        theme={theme}
        variant={variant}
        relativeSettings={settings}
        onOpenSingle={onOpenSingle}
        onRecalculatePair={onRecalculate ? pairDraft.apply : undefined}
        compactPairSelector={compactPairSelector}
        fullPairSelector={fullPairSelector}
      />
    </div>
  );
}
