import { useEffect, type ComponentProps } from "react";
import { IosLargeTitleHeader } from "../../components/shared/IosLargeTitleHeader";
import { MobileTechniquesPage } from "../../MobileTechniquesPage";
import { usesDeviceBrowserCalculation } from "../../platform/apiTransport";
import { warmBrowserCalculationEngine } from "../../platform/browserCalculation";
import { scheduleProfileTop5Prewarm } from "../../techniquePrewarm";
import type { UserProfile } from "../../profile/profileManager";
import { prefetchQuickAccessWorkspaces } from "../../routes/routePrefetch";
import { ChartProfileStrip } from "./ChartProfileStrip";
import { WanxiangQuickAccessBar } from "./WanxiangQuickAccessBar";
import "./wanxiang.css";

export function WanxiangPage({
  mobile,
  directory,
  activeProfile,
  activeChartLabel,
  onReturnToChart,
  onSwitchProfile,
  onOpenCustomInput,
  onNavigatePage: _onNavigatePage,
  onQuickCast: _onQuickCast,
  onOpenAi: _onOpenAi,
  onOpenAbout: _onOpenAbout,
  onOpenLegal: _onOpenLegal,
}: {
  mobile: boolean;
  directory: Omit<ComponentProps<typeof MobileTechniquesPage>, "ref">;
  activeProfile?: UserProfile;
  activeChartLabel?: string;
  onReturnToChart?: () => void;
  onSwitchProfile?: () => void;
  onOpenCustomInput?: () => void;
  onNavigatePage: (page: string) => void;
  onQuickCast: () => void;
  onOpenAi: () => void;
  onOpenAbout?: () => void;
  onOpenLegal?: () => void;
}) {
  useEffect(() => {
    let idleId: number | undefined;
    let timerId: number | undefined;
    const warm = () => {
      if (document.visibilityState === "hidden") return;
      prefetchQuickAccessWorkspaces(4);
      if (usesDeviceBrowserCalculation()) {
        void warmBrowserCalculationEngine({ allowDownload: true });
      }
    };
    if (typeof window.requestIdleCallback === "function") {
      idleId = window.requestIdleCallback(warm, { timeout: 600 });
    } else {
      timerId = window.setTimeout(warm, 180);
    }
    return () => {
      if (idleId !== undefined) window.cancelIdleCallback?.(idleId);
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, []);

  useEffect(() => scheduleProfileTop5Prewarm(activeProfile), [activeProfile]);

  return (
    <div className={`xy-wx-page xy-home${mobile ? " xy-mobile-home" : ""}`}>
      <IosLargeTitleHeader title="排盘" subtitle="古今术数技法库" />
      {activeProfile && (
        <div className="xy-wx-console">
          <ChartProfileStrip
            profile={activeProfile}
            activeChartLabel={activeChartLabel}
            onReturnToChart={onReturnToChart}
            onSwitchProfile={onSwitchProfile}
            onOpenCustomInput={onOpenCustomInput}
          />
        </div>
      )}

      <WanxiangQuickAccessBar onSelectTarget={directory.onSelectTarget} />

      <MobileTechniquesPage {...directory} />
    </div>
  );
}
