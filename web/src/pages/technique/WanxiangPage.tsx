import { useRef, type ComponentProps } from "react";
import { MobileTechniquesPage, type TechniqueLibraryHandle } from "../../MobileTechniquesPage";
import type { UserProfile } from "../../profile/profileManager";
import { ChartProfileStrip } from "./ChartProfileStrip";
import { WanxiangIntentHub } from "./WanxiangIntentHub";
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
  onQuickCast,
  onOpenAi,
  onOpenAbout,
  onOpenLegal,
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
  const library = useRef<TechniqueLibraryHandle>(null);

  return (
    <div className={`xy-wx-page xy-home${mobile ? " xy-mobile-home" : ""}`}>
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

      <WanxiangIntentHub
        onSelectTarget={directory.onSelectTarget}
        onQuickCast={onQuickCast}
        onOpenAi={onOpenAi}
        onBrowseLibrary={() => library.current?.browse()}
      />

      <MobileTechniquesPage {...directory} ref={library} />

      {(onOpenAbout || onOpenLegal) && (
        <footer className="xy-footer" aria-label="关于玄语">
          <div className="xy-footer-links">
            {onOpenAbout && <button type="button" onClick={onOpenAbout}>开源致谢</button>}
            {onOpenLegal && <button type="button" onClick={onOpenLegal}>法律与隐私</button>}
          </div>
        </footer>
      )}
    </div>
  );
}
