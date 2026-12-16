import { useRef, useState } from "react";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import type { QiMenSettingsHandle } from "./QiMenSettingsSidebar";

export function useQiMenQuickFunctions({
  hasResult,
  canPlot,
  calculating = false,
  onFallbackPlot,
  onFallbackPlotNow,
  onFallbackSave,
}: {
  hasResult: boolean;
  canPlot: boolean;
  calculating?: boolean;
  onFallbackPlot?: () => void;
  onFallbackPlotNow?: () => string | undefined;
  onFallbackSave?: () => void;
}) {
  const settingsRef = useRef<QiMenSettingsHandle>(null);
  const [savePending, setSavePending] = useState(false);
  const [error, setError] = useState("");

  const plot = () => {
    setError("");
    if (settingsRef.current) settingsRef.current.plot();
    else onFallbackPlot?.();
  };

  const plotNow = () => {
    const err = settingsRef.current ? settingsRef.current.plotNow() : onFallbackPlotNow?.();
    setError(err || "");
  };

  const save = () => {
    if (savePending) return;
    if (settingsRef.current) settingsRef.current.save();
    else onFallbackSave?.();
  };

  const quickFunctions = (
    <TechniqueQuickFunctions
      variant="inline"
      kind="qimen"
      label="遁甲"
      save
      hasResult={hasResult && !savePending && !calculating}
      onSave={save}
      actions={[
        { label: "起局", onClick: plot, disabled: !canPlot || calculating },
        { label: "此刻起局", onClick: plotNow, disabled: !canPlot || calculating },
      ]}
    />
  );

  return {
    settingsRef,
    savePending,
    setSavePending,
    quickError: error,
    plot,
    plotNow,
    save,
    quickFunctions,
  };
}
