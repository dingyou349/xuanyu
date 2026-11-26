import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";

type WorkspaceTab = "engine" | "three" | "remainder" | "geometry";

export interface LuoPanBottomDockProps {
  activeTab: WorkspaceTab;
  onOpenWorkspace: (tab: WorkspaceTab, school?: string) => void;
  onOpenGeometryReport: () => void;
}

/**
 * 风水快捷坞：所有按钮都指向真实可用的工作台/页签。
 * 简化画布不提供的旧盘法，不再以「切换 method」冒充功能，而是直接打开对应真实面板并选定流派。
 */
export function LuoPanBottomDock({
  activeTab,
  onOpenWorkspace,
  onOpenGeometryReport,
}: LuoPanBottomDockProps) {
  return (
    <footer className="fengshui-bottom-dock" role="toolbar" aria-label="风水快捷坞">
      <span className="dock-badge">快捷入口 ✦</span>
      <ShadcnButton unstyled
        type="button"
        className={`dock-pill ${activeTab === "engine" ? "active" : ""}`}
        onClick={() => onOpenWorkspace("engine", "naqi")}
      >
        ☯ 纳气盘法
      </ShadcnButton>
      <ShadcnButton unstyled
        type="button"
        className={`dock-pill ${activeTab === "three" ? "active" : ""}`}
        onClick={() => onOpenWorkspace("three", "bazhai")}
      >
        ☷ 八宅吉凶（完整技法）
      </ShadcnButton>
      <ShadcnButton unstyled
        type="button"
        className={`dock-pill ${activeTab === "engine" ? "active" : ""}`}
        onClick={() => onOpenWorkspace("engine", "xuankong")}
      >
        ✦ 玄空飞星（理气）
      </ShadcnButton>
      <ShadcnButton unstyled
        type="button"
        className={`dock-pill ${activeTab === "remainder" ? "active" : ""}`}
        onClick={() => onOpenWorkspace("remainder", "luopan")}
      >
         二十四山（罗盘）
      </ShadcnButton>
      <ShadcnButton unstyled
        type="button"
        className={`dock-pill ${activeTab === "geometry" ? "active" : ""}`}
        onClick={onOpenGeometryReport}
      >
        简化几何报告
      </ShadcnButton>
      <ShadcnButton unstyled
        type="button"
        className="dock-pill highlight"
        onClick={() => {
          window.location.hash = "#ai";
        }}
      >
         AI助手
      </ShadcnButton>
    </footer>
  );
}
