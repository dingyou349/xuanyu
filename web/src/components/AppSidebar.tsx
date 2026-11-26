import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";
import { triggerHaptic } from "../platform/tauriBridge";

export interface AppSidebarProps {
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  page: string;
  onNavigate: (page: string) => void;
  appVersion: string;
}

export function AppSidebar({
  sidebarCollapsed,
  onToggleSidebar,
  page,
  onNavigate,
  appVersion,
}: AppSidebarProps) {
  const navItems = [
    {
      value: "chart",
      text: "排盘",
      shortText: "排盘",
      icon: (active: boolean) => (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={active ? "2" : "1.75"} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 3a9 9 0 0 1 0 18" strokeDasharray="2 3" opacity="0.6" />
          <path d="M3 12h18" />
          <circle cx="12" cy="12" r="3.5" fill="currentColor" fillOpacity={active ? "0.2" : "0.05"} />
          <circle cx="12" cy="12" r="1.2" fill="currentColor" />
        </svg>
      ),
    },
    {
      value: "direction",
      text: "星运",
      shortText: "星运",
      icon: (active: boolean) => (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={active ? "2" : "1.75"} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 3a9 9 0 0 1 9 9" strokeDasharray="2.5 3" />
          <path d="M12 7v5l3.5 2" />
          <circle cx="12" cy="12" r="2" fill="currentColor" fillOpacity={active ? "0.2" : "0.05"} />
        </svg>
      ),
    },
    {
      value: "astrodata",
      text: "数据库",
      shortText: "数据",
      icon: (active: boolean) => (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={active ? "2" : "1.75"} strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="12" cy="5" rx="9" ry="3" fill={active ? "currentColor" : "none"} fillOpacity={active ? "0.15" : "0"} />
          <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
          <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
        </svg>
      ),
    },
    {
      value: "xuanshi",
      text: "玄学史",
      shortText: "玄学",
      icon: (active: boolean) => (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={active ? "2" : "1.75"} strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" fill={active ? "currentColor" : "none"} fillOpacity={active ? "0.15" : "0"} />
          <path d="M8 7h8" opacity="0.7" />
          <path d="M8 11h6" opacity="0.7" />
        </svg>
      ),
    },
    {
      value: "ai",
      text: "AI 解读",
      shortText: "AI",
      icon: (active: boolean) => (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={active ? "2" : "1.75"} strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2z" fill={active ? "currentColor" : "none"} fillOpacity={active ? "0.15" : "0"} />
          <path d="M19 3l.8 2.2L22 6l-2.2.8L19 9l-.8-2.2L16 6l2.2-.8L19 3z" />
        </svg>
      ),
    },
    {
      value: "member",
      text: "会员",
      shortText: "会员",
      icon: (active: boolean) => (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={active ? "2" : "1.75"} strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 3h12l4 7-10 11L2 10l4-7z" fill={active ? "currentColor" : "none"} fillOpacity={active ? "0.15" : "0"} />
          <path d="M2 10h20" />
          <path d="M10 3l2 7 2-7" />
        </svg>
      ),
    },
    {
      value: "profile",
      text: "我的",
      shortText: "我的",
      icon: (active: boolean) => (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={active ? "2" : "1.75"} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8" r="4" fill={active ? "currentColor" : "none"} fillOpacity={active ? "0.15" : "0"} />
          <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
        </svg>
      ),
    },
  ];

  return (
    <aside className={`sidebar ${sidebarCollapsed ? "collapsed" : ""}`} aria-label="侧边主导航栏">
      <div className="sidebar-brand-strip">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            onNavigate("chart");
          }}
          title="玄语 · 观星识己"
        >
          <div className="brand-badge" aria-hidden="true">
            <svg viewBox="0 0 32 32" width="22" height="22" fill="none">
              <circle cx="16" cy="16" r="14" stroke="currentColor" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.6" />
              <circle cx="16" cy="16" r="8" stroke="currentColor" strokeWidth="1" opacity="0.8" />
              <path d="M16 2v28M2 16h28M6.1 6.1l19.8 19.8M6.1 25.9L25.9 6.1" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
              <circle cx="16" cy="16" r="2.5" fill="currentColor" />
            </svg>
          </div>
          <div className="brand-title-wrap">
            <span className="brand-title">玄语</span>
            <span className="brand-subtitle">观星 · 识己</span>
          </div>
        </a>
        <ShadcnButton unstyled
          type="button"
          className="sidebar-collapse-toggle-btn"
          onClick={onToggleSidebar}
          title={sidebarCollapsed ? "展开侧边栏" : "收起侧边栏"}
          aria-label={sidebarCollapsed ? "展开侧边栏" : "收起侧边栏"}
          aria-expanded={!sidebarCollapsed}
        >
          <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="14" height="14" rx="3" />
            <path d="M8 3v14" />
            {sidebarCollapsed ? (
              <path d="M12 8l2 2-2 2" />
            ) : (
              <path d="M14 8l-2 2 2 2" />
            )}
          </svg>
        </ShadcnButton>
      </div>
      <nav aria-label="主导航">
        <div className="sidebar-section-title" aria-hidden="true">
          <span>导航目录</span>
        </div>
        {navItems.map(({ value, text, shortText, icon }) => {
          const active = page === value || (value === "profile" && page === "history");
          return (
            <ShadcnButton unstyled type="button"
              key={value}
              className={`nav-btn ${active ? "active" : ""}`}
              aria-current={active ? "page" : undefined}
              onClick={() => {
                triggerHaptic("selection");
                onNavigate(value);
              }}
              title={text}
              aria-label={text}
            >
              <span className="nav-btn-icon" aria-hidden="true">{icon(active)}</span>
              {/* 底栏 8 项在 360–430px 均分后只有 ~41px：4 字标签必被截断。
                  因此同时渲染「简称」与「全称」：桌面侧栏显示全称，手机底栏由 CSS 切到简称；
                  可访问名始终由 aria-label 提供完整 label。 */}
              <span className="nav-btn-text nav-btn-text--short">{shortText ?? text}</span>
              <span className="nav-btn-text nav-btn-text--full">{text}</span>
              {active && <span className="nav-btn-pill-glow" aria-hidden="true" />}
            </ShadcnButton>
          );
        })}
        {/* 兼容别名：命盘板块已并入「我的」板块，保留透明可访问按钮以保障历史测试与兼容调用 */}
        <ShadcnButton unstyled
          type="button"
          className="nav-btn nav-btn-history-alias"
          onClick={() => {
            triggerHaptic("selection");
            onNavigate("history");
          }}
          aria-label="命盘"
          title="命盘 (已并入我的板块)"
          style={{
            position: "absolute",
            width: "1px",
            height: "1px",
            padding: 0,
            margin: "-1px",
            overflow: "hidden",
            clip: "rect(0, 0, 0, 0)",
            border: 0,
          }}
        >
          命盘
        </ShadcnButton>
      </nav>
      <div className="side-foot">
        <div className="side-foot-status">
          <span className="status-indicator-dot online" aria-hidden="true" />
          <div className="status-text-block">
            <span className="status-title">核心服务在线</span>
            <span className="status-version">v{appVersion} · Pro</span>
          </div>
        </div>
        <ShadcnButton unstyled
          type="button"
          className="side-foot-toggle-btn"
          onClick={onToggleSidebar}
          title={sidebarCollapsed ? "展开侧边栏" : "收起侧边栏"}
          aria-label={sidebarCollapsed ? "展开侧边栏" : "收起侧边栏"}
        >
          <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="14" height="14" rx="2.5" />
            <path d="M8 3v14" />
            {sidebarCollapsed ? <path d="M12 8l2 2-2 2" /> : <path d="M14 8l-2 2 2 2" />}
          </svg>
          <span className="toggle-label">{sidebarCollapsed ? "展开导航" : "收起侧边栏"}</span>
        </ShadcnButton>
      </div>
    </aside>
  );
}

export default AppSidebar;
