import { navigateAppPath } from "../../routes/router";
import { Button as ShadcnButton } from "@/components/ui/button";
import { TrigramIcon } from "@/components/shared/HexagramIcon";
import React from "react";

export type FengshuiWorkspaceMode = "canvas" | "schools";

export interface LuoPanBottomDockProps {
  activeMode: FengshuiWorkspaceMode;
  onOpenWorkspace: (mode: FengshuiWorkspaceMode, school?: string) => void;
  onOpenGeometryReport: () => void;
}

/**
 * 风水快捷坞：全部指向真实可用的两模式工作台与对应流派。
 */
export function LuoPanBottomDock({
  activeMode,
  onOpenWorkspace,
  onOpenGeometryReport,
}: LuoPanBottomDockProps) {
  return (
    <footer className="fengshui-bottom-dock" role="toolbar" aria-label="风水快捷坞">
      <span className="dock-badge">快捷入口 ✦</span>
      <ShadcnButton unstyled
        type="button"
        className={`dock-pill ${activeMode === "canvas" ? "active" : ""}`}
        onClick={() => onOpenWorkspace("canvas", "naqi")}
      >
        ☯ 纳气盘法
      </ShadcnButton>
      <ShadcnButton unstyled
        type="button"
        className={`dock-pill ${activeMode === "schools" ? "active" : ""}`}
        onClick={() => onOpenWorkspace("schools", "bazhai")}
      >
        <TrigramIcon trigram="Kun" size={14} /> 八宅大游年
      </ShadcnButton>
      <ShadcnButton unstyled
        type="button"
        className={`dock-pill ${activeMode === "schools" ? "active" : ""}`}
        onClick={() => onOpenWorkspace("schools", "xuankong")}
      >
        ✦ 玄空飞星
      </ShadcnButton>
      <ShadcnButton unstyled
        type="button"
        className={`dock-pill ${activeMode === "schools" ? "active" : ""}`}
        onClick={() => onOpenWorkspace("schools", "luopan")}
      >
        综合罗经
      </ShadcnButton>
      <ShadcnButton unstyled
        type="button"
        className={`dock-pill ${activeMode === "canvas" ? "active" : ""}`}
        onClick={onOpenGeometryReport}
      >
        方位标注摘要
      </ShadcnButton>
      <ShadcnButton unstyled
        type="button"
        className="dock-pill highlight"
        onClick={() => {
          navigateAppPath("/ai");
        }}
      >
        灵枢问策
      </ShadcnButton>
    </footer>
  );
}
