import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";
import type { MarkerItem } from "./luopanConstants";

export interface LuoPanToolbarProps {
  customFloorPlanImg: string | null;
  hasFloorPlan: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  activeToolMode: "normal" | "door" | "place";
  setActiveToolMode: React.Dispatch<React.SetStateAction<"normal" | "door" | "place">>;
  handleAddMarker: () => void;
  setMarkers: React.Dispatch<React.SetStateAction<MarkerItem[]>>;
  handleClearMarkers: () => void;
  handleExportPng: () => void;
  onOpenEngine: () => void;
}

/**
 * 简化几何画布工具栏（非原版判定）。
 *
 * 历史问题（P4 已闭合）：
 * - 盘法下拉里的八宅/玄空飞星/综合廿四山在简化画布无绘制实现，选中后画布无任何变化 → 现改为禁用并指向真实工作台；
 * - 「框选房屋」只画一条参考虚线、不做几何计算 → 已移除；
 * - 「放置标记」无坐标时随机生成标记 → 现改为进入点击放置模式，坐标必须来自真实点击。
 */
export function LuoPanToolbar({
  customFloorPlanImg,
  hasFloorPlan,
  fileInputRef,
  activeToolMode,
  setActiveToolMode,
  handleAddMarker,
  setMarkers,
  handleClearMarkers,
  handleExportPng,
  onOpenEngine,
}: LuoPanToolbarProps) {
  return (
    <header className="fengshui-top-toolbar" role="toolbar" aria-label="户型标注工具栏（简化几何）">
      <div className="toolbar-actions-left">
        <ShadcnButton unstyled
          type="button"
          className="fengshui-btn-action"
          onClick={() => fileInputRef.current?.click()}
        >
          {customFloorPlanImg ? "更换户型图" : "上传户型图"}
        </ShadcnButton>
        <ShadcnButton unstyled
          type="button"
          className={`fengshui-btn-action ${activeToolMode === "place" ? "active" : ""}`}
          aria-pressed={activeToolMode === "place"}
          onClick={handleAddMarker}
          disabled={!hasFloorPlan}
          title="进入点击放置模式，再点画布落点"
        >
          {activeToolMode === "place" ? "点击画布放置" : "放置标记"}
        </ShadcnButton>
        <ShadcnButton unstyled
          type="button"
          className={`fengshui-btn-action ${activeToolMode === "door" ? "active" : ""}`}
          aria-pressed={activeToolMode === "door"}
          onClick={() => setActiveToolMode((m) => (m === "door" ? "normal" : "door"))}
          disabled={!hasFloorPlan}
          title="进入入户门标注模式，再点画布落点"
        >
          {activeToolMode === "door" ? "点击画布放置入户门" : "画入户门"}
        </ShadcnButton>
        <ShadcnButton unstyled
          type="button"
          className="fengshui-btn-action"
          onClick={() => setMarkers((prev) => prev.slice(0, -1))}
          disabled={!hasFloorPlan}
        >
          撤销
        </ShadcnButton>
        <ShadcnButton unstyled
          type="button"
          className="fengshui-btn-action"
          onClick={handleClearMarkers}
          disabled={!hasFloorPlan}
        >
          清空
        </ShadcnButton>
        <ShadcnButton unstyled
          type="button"
          className="fengshui-btn-action"
          onClick={handleExportPng}
          disabled={!hasFloorPlan}
        >
          导出 PNG
        </ShadcnButton>
      </div>

      <div className="toolbar-selector-mid">
        <span className="fengshui-legacy-mode">盘法：户型方位标注</span>
        <ShadcnButton unstyled type="button" className="fengshui-btn-action" onClick={onOpenEngine}>
          返回纳气主画布
        </ShadcnButton>
      </div>

      <div className="toolbar-notice-right">
        <span className="fengshui-tip-text">
          {customFloorPlanImg ? "底图已载入 · 本画布仅输出标记方位几何" : "请上传户型图开始；未上传时不会生成任何标记。"}
        </span>
      </div>
    </header>
  );
}
