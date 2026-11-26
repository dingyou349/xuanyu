import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import React from "react";
import { ModuleSelector } from "../ModuleForm";
import { getAllThemeList, type ThemeId } from "../theme";
import type { ModuleDefinition, Kind, Session } from "../types";
import type { UserProfile } from "../profile/profileManager";

export interface AppHeaderProps {
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  page: string;
  techniqueHovered: boolean;
  techniqueDismissed: boolean;
  onMouseEnterTechnique: () => void;
  onMouseLeaveTechnique: () => void;
  onKeyDownTechnique: (e: React.KeyboardEvent) => void;
  onCloseTechniqueHover: () => void;
  modules: ModuleDefinition[];
  kind: Kind;
  theme: ThemeId;
  hasChart: boolean;
  customShortcuts: string[];
  onSaveCustomShortcuts: (kinds: string[]) => void;
  onOpenMobileSecondary: () => void;
  onSelectTechnique: (chosenKind: Kind) => void;
  onKindChange: (newKind: Kind) => void;
  catalogNotice?: string;
  activeProfile: UserProfile;
  onOpenProfileModal: () => void;
  onThemeChange: (theme: ThemeId) => void;
  session: Session | null;
  onNavigate: (page: string) => void;
  onOpenAuth: () => void;
}

const BREADCRUMB_MAP: Record<string, string> = {
  chart: "创建命盘",
  direction: "星运推运",
  history: "命盘档案",
  ai: "AI 解读",
  member: "会员中心",
  profile: "个人中心",
  techniques: "排盘门派与技法",
  astrodata: "名人星盘数据库",
  xuanshi: "中国玄学史",
};

export function AppHeader({
  sidebarCollapsed,
  onToggleSidebar,
  page,
  techniqueHovered,
  techniqueDismissed,
  onMouseEnterTechnique,
  onMouseLeaveTechnique,
  onKeyDownTechnique,
  onCloseTechniqueHover,
  modules,
  kind,
  theme,
  hasChart,
  customShortcuts,
  onSaveCustomShortcuts,
  onOpenMobileSecondary,
  onSelectTechnique,
  onKindChange,
  catalogNotice,
  activeProfile,
  onOpenProfileModal,
  onThemeChange,
  session,
  onNavigate,
  onOpenAuth,
}: AppHeaderProps) {
  return (
    <>
      <header className="topbar">
        <div className="topbar-left">
          <ShadcnButton unstyled
            type="button"
            className="topbar-sidebar-toggle-btn"
            onClick={onToggleSidebar}
            title={sidebarCollapsed ? "展开左侧导航栏" : "收起左侧导航栏"}
            aria-label={sidebarCollapsed ? "展开左侧导航栏" : "收起左侧导航栏"}
            aria-expanded={!sidebarCollapsed}
          >
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="14" height="14" rx="2.5" />
              <path d="M8 3v14" />
              {sidebarCollapsed ? <path d="M12 8l2 2-2 2" /> : <path d="M14 8l-2 2 2 2" />}
            </svg>
          </ShadcnButton>
          <a
            className="mobile-topbar-brand"
            href="#"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("chart");
            }}
            title="玄语 · 回到首页"
            aria-label="玄语首页"
          >
            <span className="mobile-brand-icon" aria-hidden="true">✦</span>
            <span className="mobile-brand-text">玄语</span>
          </a>
          <span className="breadcrumb">
            <span className="breadcrumb-prefix">个人星图 / </span>
            {BREADCRUMB_MAP[page] || "排盘"}
          </span>
        </div>

        {/* 水平居中排列的技法选择模块 (支持鼠标悬浮时自动展开，鼠标移开时自动收起，动画丝滑) */}
        <div className="topbar-center-dock" role="region" aria-label="排盘门派与技法导航">
          <div
            className={`topbar-technique-hover-container ${techniqueHovered ? "is-expanded" : ""} ${techniqueDismissed ? "is-dismissed" : ""}`}
            onMouseEnter={onMouseEnterTechnique}
            onMouseLeave={onMouseLeaveTechnique}
            onKeyDown={onKeyDownTechnique}
          >
            <ModuleSelector
              modules={modules}
              kind={kind}
              theme={theme}
              hasChart={hasChart}
              customShortcuts={customShortcuts}
              onSaveCustomShortcuts={onSaveCustomShortcuts}
              onCloseHover={onCloseTechniqueHover}
              onOpenMobileSecondary={onOpenMobileSecondary}
              onSelectTechnique={onSelectTechnique}
              onChange={onKindChange}
            />
            {catalogNotice && (
              <p role="status" className="help topbar-catalog-notice">
                {catalogNotice}
              </p>
            )}
          </div>
        </div>

        {/* PC端技法悬浮展开面板的柔和防穿透背景幕 */}
        {techniqueHovered && !techniqueDismissed && (
          <div
            className="technique-hover-backdrop"
            onClick={onCloseTechniqueHover}
            aria-hidden="true"
          />
        )}

        <div className="topbar-actions">
          <ShadcnButton unstyled
            type="button"
            className="desktop-profile-chip-btn"
            onClick={onOpenProfileModal}
            title="切换全局排盘档案"
            aria-label={`当前档案：${activeProfile.name}，点击切换档案`}
          >
            <span className="profile-chip-glyph"></span>
            <span className="profile-chip-name">{activeProfile.name}</span>
            <span className="profile-chip-arrow">▾</span>
          </ShadcnButton>

          <RadioGroup<ThemeId> className="theme-switcher-bar flex" aria-label="主题配色风格"
            value={theme} onValueChange={onThemeChange}>
            {getAllThemeList().map((t) => (
              <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
                key={t.id}
                value={t.id}
                className={`theme-pill ${theme === t.id ? "active" : ""}`}
                title={t.title}
              >
                <span className={`theme-dot dot-${t.id}`} aria-hidden="true" />
                <span className="theme-name">{t.name}</span>
              </RadioGroupItem>
            ))}
          </RadioGroup>

          <ShadcnButton unstyled type="button"
            className="quiet"
            onClick={() => (session ? onNavigate("profile") : onOpenAuth())}
          >
            {session?.user.displayName || "登录 / 注册"}{" "}
            <span aria-hidden="true">↗</span>
          </ShadcnButton>
        </div>
      </header>
    </>
  );
}

export default AppHeader;
