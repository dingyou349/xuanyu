import { ChevronDown, Compass, MessageCirclePlus, PanelLeft, Search, User } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { armSharedMorphOrigin } from "../design/sharedElementMorph";
import { haptic } from "../mobile/mobileHaptics";
import {
  openMobileArtifactSheet,
  requestOpenMobileModelSheet,
} from "../mobile/mobileHomeBridge";
import { useMobileScrollProgress } from "./useMobileScrollProgress";
import "./mobile-header-bar.css";

export interface MobileHeaderBarProps {
  page: string;
  mobileRootTitle?: string;
  drawerOpen: boolean;
  hasLiveChart: boolean;
  activeModelLabel?: string;
  profileName?: string;
  sampleProfile: boolean;
  hideSearchAction?: boolean;
  onOpenDrawer: () => void;
  onOpenPalette?: () => void;
  onOpenArchive?: () => void;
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
  activeModelLabel,
  profileName,
  sampleProfile,
  hideSearchAction = false,
  onOpenDrawer,
  onOpenPalette,
  onOpenArchive,
  onNewChat,
}: MobileHeaderBarProps) {
  const openChartSheet = () => {
    haptic("selection");
    openMobileArtifactSheet({
      mode: hasLiveChart ? "chart" : "plain",
      snap: "half",
    });
  };

  useMobileScrollProgress(page);

  const compactModelName = (activeModelLabel || "").replace(/^[^/]+\//, "").trim();

  return (
    <div className="xy-mobile-bar xy-mobile-bar-minimal" role="banner">
      <div className="xy-mobile-bar-left">
        <ShadcnButton
          variant="ghost"
          size="icon-lg"
          type="button"
          className="xy-mobile-drawer-trigger xy-ios-glass-orb size-10 rounded-full"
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
        ) : page === "home" ? (
          <ShadcnButton
            variant="ghost"
            type="button"
            className="xy-mobile-center-pill xy-ios-glass-pill min-h-10"
            aria-label={compactModelName ? `切换模型与命主，当前模型 ${compactModelName}` : "切换模型与命主"}
            onClick={() => {
              haptic("selection");
              requestOpenMobileModelSheet();
            }}
          >
            <span className="xy-mobile-model-pill-text">
              <span className="xy-mobile-model-name">{compactModelName || "玄语"}</span>
              {!sampleProfile && profileName ? (
                <span className="xy-mobile-center-sub">{profileName}</span>
              ) : null}
            </span>
            <ChevronDown className="size-3.5 shrink-0 text-xy-text-muted" aria-hidden="true" />
          </ShadcnButton>
        ) : (
          <ShadcnButton
            variant="ghost"
            type="button"
            className="xy-mobile-center-pill xy-ios-glass-pill min-h-10"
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
              className={`xy-mobile-artifact-pill xy-ios-glass-pill h-9 min-h-9 rounded-full border-0 px-3${
                hasLiveChart
                  ? " has-live text-xy-accent"
                  : " text-xy-text-secondary"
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
              className="xy-mobile-new-chat xy-ios-glass-orb size-10 rounded-full"
              aria-label="开始新问策"
              title="开始新问策"
              onClick={onNewChat}
            >
              <MessageCirclePlus className="size-[19px]" aria-hidden="true" />
            </ShadcnButton>
          </>
        ) : (
          <>
            {onOpenPalette && !hideSearchAction ? (
              <ShadcnButton
                variant="ghost"
                size="icon-lg"
                type="button"
                className="xy-mobile-picker xy-ios-glass-orb size-10 rounded-full"
                aria-label="打开灵枢指令盘：搜索技法与档案"
                onClick={(event) => {
                  haptic("selection");
                  armSharedMorphOrigin(event.currentTarget, ".xy-cmd-dialog");
                  onOpenPalette();
                }}
              >
                <Search className="size-[18px]" aria-hidden="true" />
              </ShadcnButton>
            ) : null}
            {onOpenArchive && hideSearchAction && page !== "profile" ? (
              <ShadcnButton
                variant="ghost"
                size="icon-lg"
                type="button"
                className="xy-mobile-archive-orb xy-ios-glass-orb size-10 rounded-full"
                aria-label="打开档案与命盘存档"
                title="档案"
                onClick={() => {
                  haptic("selection");
                  onOpenArchive();
                }}
              >
                <User className="size-[18px]" aria-hidden="true" />
              </ShadcnButton>
            ) : null}
            <ShadcnButton
              variant="ghost"
              size="icon-lg"
              type="button"
              className="xy-mobile-new-chat xy-ios-glass-orb size-10 rounded-full"
              aria-label="开始新问策"
              title="开始新问策"
              onClick={onNewChat}
            >
              <MessageCirclePlus className="size-[19px]" aria-hidden="true" />
            </ShadcnButton>
          </>
        )}
      </div>
    </div>
  );
}
