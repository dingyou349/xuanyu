import { useRef, useState } from "react";
import { TechniqueQuickFunctions } from "../../components/result/TechniqueQuickFunctions";
import type { QiMenSettingsHandle } from "./QiMenSettingsSidebar";

export function useQiMenQuickFunctions({ hasResult, canPlot, calculating = false }: {
  hasResult: boolean; canPlot: boolean; calculating?: boolean;
}) {
  const settingsRef = useRef<QiMenSettingsHandle>(null);
  const drawerSettingsRef = useRef<QiMenSettingsHandle>(null);
  const [savePending, setSavePending] = useState(false);
  const [error, setError] = useState("");
  const current = () => drawerSettingsRef.current ?? settingsRef.current;
  const quickFunctions = <>
    <TechniqueQuickFunctions kind="qimen" label="遁甲" save hasResult={hasResult && !savePending && !calculating}
      onSave={() => current()?.save()} actions={[
        { label: "起局", onClick: () => { setError(""); current()?.plot(); }, disabled: !canPlot || calculating },
        { label: "此刻起局", onClick: () => setError(current()?.plotNow() || ""), disabled: !canPlot || calculating },
      ]} />
    {error && <p role="alert" className="qimen-quick-error">{error}</p>}
  </>;
  return { settingsRef, drawerSettingsRef, setSavePending, quickFunctions };
}
