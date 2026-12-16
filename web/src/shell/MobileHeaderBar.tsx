import { Compass, PanelLeft, Search, SquarePen } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { haptic } from "../mobile/mobileHaptics";
import { openMobileArtifactSheet } from "../mobile/mobileHomeBridge";
import "./mobile-header-bar.css";

export interface MobileHeaderBarProps {
  page: string;
  mobileRootTitle?: string;
  drawerOpen: boolean;
  hasLiveChart: boolean;
  profileName?: string;
  sampleProfile: boolean;
  onOpenDrawer: () => void;
  onOpenPalette?: () => void;
  onNewChat: () => void;
}

/**
 * Minimal 3-Slot Mobile Header Bar (Claude / ChatGPT mobile pattern):
 * Left = Drawer Toggle | Center = Context Pill or Space Title | Right = 原盘 Pill + New Chat (or Search + New Chat)
 */
export function MobileHeaderBar({
  page,
  mobileRootTitle,
  drawerOpen,
  hasLiveChart,
  profileName,
  sampleProfile,
  onOpenDrawer,
  onOpenPalette,
  onNewChat,
}: MobileHeaderBarProps) {
  const openChartSheet = () => {
    haptic("selection");
    openMobileArtifactSheet({
      mode: hasLiveChart ? "chart" : "plain",
      snap: hasLiveChart ? "full" : "half",
    });
  };

  return (
    <div className="xy-mobile-bar xy-mobile-bar-minimal" role="banner">
      <div className="xy-mobile-bar-left">
        <ShadcnButton
          variant="ghost"
          size="icon-lg"
          type="button"
          className="xy-mobile-drawer-trigger size-11 rounded-full"
          aria-label="打开导航侧栏"
          aria-expanded={drawerOpen}
          aria-controls="xy-mobile-study-drawer"
          onClick={() => {
            haptic("selection");
            onOpenDrawer();
          }}
        >
          <PanelLeft className="size-[20px]" aria-hidden="true" />
        </ShadcnButton>
      </div>

      <div className="xy-mobile-bar-center">
        {mobileRootTitle ? (
          <div className="xy-mobile-root-title">{mobileRootTitle}</div>
        ) : (
          <ShadcnButton
            variant="ghost"
            type="button"
            className="xy-mobile-center-pill min-h-11"
            aria-label="查看当前命盘与原盘速览"
            onClick={openChartSheet}
          >
            <span className="xy-mobile-brand-name">玄语</span>
            {!sampleProfile && profileName ? (
              <span className="xy-mobile-center-sub">· {profileName}</span>
            ) : null}
          </ShadcnButton>
        )}
      </div>

      <div className="xy-mobile-bar-actions">
        {page === "home" ? (
          <>
            <ShadcnButton
              variant="ghost"
              type="button"
              className={`xy-mobile-artifact-pill h-9 min-h-9 rounded-full border px-3${
                hasLiveChart
                  ? " has-live border-xy-accent/35 bg-xy-accent-soft text-xy-accent"
                  : " border-xy-hairline bg-xy-surface text-xy-text-secondary"
              }`}
              aria-label="查看我的原盘"
              onClick={openChartSheet}
            >
              <Compass className="size-4" aria-hidden="true" />
              <span>原盘</span>
              {hasLiveChart ? <span className="xy-mobile-artifact-dot" aria-hidden="true" /> : null}
            </ShadcnButton>
            <ShadcnButton
              variant="ghost"
              size="icon-lg"
              type="button"
              className="xy-mobile-new-chat size-11 rounded-full"
              aria-label="开始新问策"
              onClick={onNewChat}
            >
              <SquarePen className="size-[19px]" aria-hidden="true" />
            </ShadcnButton>
          </>
        ) : (
          <>
            {onOpenPalette ? (
              <ShadcnButton
                variant="ghost"
                size="icon-lg"
                type="button"
                className="xy-mobile-picker size-11 rounded-full"
                aria-label="打开灵枢指令盘：搜索技法与档案"
                onClick={() => {
                  haptic("selection");
                  onOpenPalette();
                }}
              >
                <Search className="size-[18px]" aria-hidden="true" />
              </ShadcnButton>
            ) : null}
            <ShadcnButton
              variant="ghost"
              size="icon-lg"
              type="button"
              className="xy-mobile-new-chat size-11 rounded-full"
              aria-label="开始新问策"
              onClick={onNewChat}
            >
              <SquarePen className="size-[19px]" aria-hidden="true" />
            </ShadcnButton>
          </>
        )}
      </div>
    </div>
  );
}
