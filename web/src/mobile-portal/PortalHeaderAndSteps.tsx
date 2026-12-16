import { Button as ShadcnButton } from "@/components/ui/button";
import { preferredScrollBehavior } from "@/design/motion";
import { Pencil, Sparkles } from "lucide-react";
import { PlanetIcon } from "../components/shared/PlanetIcon";
import { launchNoviceAiMentor } from "./cosmicSnapshot";

interface PortalHeaderAndStepsProps {
  chartName: string;
  zodiacText: string;
  activeProfileGender: "male" | "female";
  onOpenProfileManager?: () => void;
  onOpenEditCoordinates?: () => void;
  onSelectTechnique: (chosenKind: string) => void;
  onNavigateToAi?: () => void;
}

export function PortalHeaderAndSteps({
  chartName,
  zodiacText,
  activeProfileGender,
  onOpenProfileManager,
  onOpenEditCoordinates,
  onSelectTechnique,
  onNavigateToAi,
}: PortalHeaderAndStepsProps) {
  return (
    <>
      {/* 1. 顶部个人档案栏 */}
      <header className="mobile-portal-user-header">
        <div
          className="portal-user-info-group"
          onClick={onOpenProfileManager}
          style={{ cursor: onOpenProfileManager ? "pointer" : "default" }}
          title={onOpenProfileManager ? "点击管理或切换档案" : undefined}
        >
          <div className={`portal-user-avatar-wrap ${activeProfileGender}`}>
            <span className="portal-user-avatar-glyph" aria-hidden="true">
              {activeProfileGender === "female" ? (
                <PlanetIcon planet="Venus" size={16} />
              ) : (
                <Sparkles size={15} strokeWidth={1.8} />
              )}
            </span>
          </div>
          <div className="portal-user-text-meta">
            <div className="portal-user-name-row">
              <strong className="portal-user-name">{chartName || "自己-示例"}</strong>
              {onOpenProfileManager ? (
                <ShadcnButton
                  variant="pill"
                  size="compact"
                  type="button"
                  className="portal-profile-switch-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenProfileManager();
                  }}
                  title="切换全局排盘档案"
                  aria-label="切换排盘档案"
                >
                  <span>切换档案 ▾</span>
                </ShadcnButton>
              ) : (
                <ShadcnButton
                  variant="pill"
                  size="compact"
                  type="button"
                  className="portal-edit-badge-btn"
                  onClick={onOpenEditCoordinates}
                  title="编辑出生时空坐标"
                  aria-label="编辑时空参数"
                >
                  <span className="inline-flex items-center gap-1">
                    <Pencil size={12} aria-hidden="true" /> 编辑
                  </span>
                </ShadcnButton>
              )}
            </div>
            <span className="portal-user-zodiac-text">{zodiacText}</span>
          </div>
        </div>

        <div className="portal-header-action-group">
          {onOpenEditCoordinates && (
            <ShadcnButton
              variant="toolbar"
              size="icon-sm"
              type="button"
              className="portal-edit-coord-icon-btn"
              onClick={onOpenEditCoordinates}
              title="展开时空坐标参数"
              aria-label="编辑时空参数"
            >
              <Pencil size={14} aria-hidden="true" />
            </ShadcnButton>
          )}
          <ShadcnButton
            variant="toolbar"
            size="icon-sm"
            type="button"
            className="portal-bell-btn"
            onClick={() => onSelectTechnique("nongli")}
            title="查看今日黄历宜忌与天象节气"
            aria-label="天象消息"
          >
            <svg
              className="portal-bell-icon"
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 3.5a5.5 5.5 0 0 1 5.5 5.5v4l1.5 3H5l1.5-3v-4A5.5 5.5 0 0 1 12 3.5Z" />
              <path d="M10 19a2 2 0 0 0 4 0" />
            </svg>
          </ShadcnButton>
        </div>
      </header>

      {/* 1.5 新手三步极速启程引导条 */}
      <div className="portal-beginner-steps-bar" aria-label="新手三步快速引导">
        <ShadcnButton
          variant="pill"
          size="compact"
          type="button"
          className="beginner-step-chip"
          onClick={onOpenProfileManager || onOpenEditCoordinates}
        >
          <span className="step-num">1</span>
          <span>录入我的生辰</span>
        </ShadcnButton>
        <span className="step-arrow" aria-hidden="true">➔</span>
        <ShadcnButton
          variant="pill"
          size="compact"
          type="button"
          className="beginner-step-chip"
          onClick={() => {
            const el = document.getElementById("portal-scenario-guide");
            if (el) el.scrollIntoView({ behavior: preferredScrollBehavior(), block: "nearest" });
          }}
        >
          <span className="step-num">2</span>
          <span>按困惑选场景</span>
        </ShadcnButton>
        <span className="step-arrow" aria-hidden="true">➔</span>
        <ShadcnButton
          variant="seal"
          size="compact"
          type="button"
          className="beginner-step-chip highlight"
          onClick={() => launchNoviceAiMentor(onNavigateToAi)}
        >
          <span className="step-num">3</span>
          <span>AI 导师详批</span>
        </ShadcnButton>
      </div>
    </>
  );
}
