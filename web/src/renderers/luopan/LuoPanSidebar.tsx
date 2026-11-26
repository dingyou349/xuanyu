import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Input as ShadcnInput } from "@/components/ui/input";
import React from "react";
import { XQSelect } from "../../components/xq-ui/XQSelect";

export interface LuoPanSidebarProps {
  leftTab: "base" | "naqi_rules";
  setLeftTab: (tab: "base" | "naqi_rules") => void;
  hasFloorPlan: boolean;
  setHasFloorPlan: (v: boolean) => void;
  setMarkers: React.Dispatch<React.SetStateAction<any[]>>;
  unitDoorNorth: string;
  setUnitDoorNorth: (v: string) => void;
  entryDoorAngle: string;
  setEntryDoorAngle: (v: string) => void;
  markerType: string;
  setMarkerType: (v: string) => void;
  handleAddMarker: () => void;
  handleClearMarkers: () => void;
  handleExportPng: () => void;
  handleExportSvg: () => void;
  onOpenEngine: () => void;
}

/**
 * 简化几何画布左栏（非原版判定）。
 *
 * - 角度输入一律空值起步：显示「未设置」而不是 58.5 / 120.0 示例值；
 * - 删除无效的「盘面样式」下拉与「矩形旋转」滑块（本画布没有对应渲染/几何实现）；
 * - 「放置标记」进入点击放置模式，不再无坐标随机落点。
 */
export function LuoPanSidebar({
  leftTab,
  setLeftTab,
  hasFloorPlan,
  setHasFloorPlan,
  setMarkers,
  unitDoorNorth,
  setUnitDoorNorth,
  entryDoorAngle,
  setEntryDoorAngle,
  markerType,
  setMarkerType,
  handleAddMarker,
  handleClearMarkers,
  handleExportPng,
  handleExportSvg,
  onOpenEngine,
}: LuoPanSidebarProps) {
  return (
    <aside data-workbench-settings="" className="fengshui-sidebar-panel">
      <RadioGroup<"base" | "naqi_rules"> liquidTabs className="sidebar-sub-tabs flex" aria-label="风水设置视图"
        value={leftTab} onValueChange={setLeftTab}>
        <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
          value="base"
          className={`sub-tab-btn ${leftTab === "base" ? "active" : ""}`}
        >
          基础
        </RadioGroupItem>
        <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
          value="naqi_rules"
          className={`sub-tab-btn ${leftTab === "naqi_rules" ? "active" : ""}`}
        >
          纳气盘
        </RadioGroupItem>
      </RadioGroup>

      {leftTab === "base" && (
        <div className="sidebar-tab-content">
          {/* 图片与房屋 */}
          <div className="fengshui-card-group">
            <span className="card-group-title">图片与房屋</span>
            <div className="fengshui-action-row">
              <ShadcnButton unstyled
                type="button"
                className="fengshui-pill-btn"
                onClick={() => setHasFloorPlan(true)}
              >
                上传户型图
              </ShadcnButton>
              <ShadcnButton unstyled
                type="button"
                className="fengshui-pill-btn"
                onClick={() => setMarkers([])}
                disabled={!hasFloorPlan}
              >
                清空标记
              </ShadcnButton>
            </div>
            <small className="hint-muted">
              本画布不做房屋框选/旋转；真实纳气盘请在引擎工作台框选房屋。
            </small>
            <ShadcnButton unstyled type="button" className="fengshui-pill-btn highlight" onClick={onOpenEngine}>
              打开纳气盘工作台
            </ShadcnButton>
          </div>

          {/* 角度与门向：仅作为标注参数，不参与本画布的吉凶计算 */}
          <div className="fengshui-card-group">
            <span className="card-group-title">角度与门向（仅标注参数）</span>
            <div className="field-group">
              <label htmlFor="fs-legacy-unit-north">单元门真北角度 (0-360°)</label>
              <ShadcnInput unstyled
                id="fs-legacy-unit-north"
                type="text"
                className="fengshui-input"
                value={unitDoorNorth}
                onChange={(e) => setUnitDoorNorth(e.target.value)}
                placeholder="未设置"
              />
            </div>
            <div className="field-group">
              <label htmlFor="fs-legacy-entry-door">入户门方向 (0-360°)</label>
              <ShadcnInput unstyled
                id="fs-legacy-entry-door"
                type="text"
                className="fengshui-input"
                value={entryDoorAngle}
                onChange={(e) => setEntryDoorAngle(e.target.value)}
                placeholder="未设置"
              />
            </div>
            <div className="angle-status-chip">
              单元门 <strong>{unitDoorNorth.trim() || "未设置"}</strong>
              {" · "}入户门 <strong>{entryDoorAngle.trim() || "未设置"}</strong>
            </div>
            <small className="hint-muted">
              本简化画布不按角度推算吉凶；真实盘旋转与判定请用引擎工作台。
            </small>
          </div>

          {/* 家具与设施标注 */}
          <div className="fengshui-card-group">
            <span className="card-group-title">家具与设施标注</span>
            <div className="field-group">
              <label>选择标记类型</label>
              <XQSelect ariaLabel="选择标记类型" value={markerType} onChange={setMarkerType}
                options={[
                  { value: "door_qi", label: "入户门 (气)" },
                  { value: "bedroom", label: "主卧 (纳气)" },
                  { value: "living", label: "客厅 (聚气)" },
                  { value: "kitchen", label: "厨房 (火位)" },
                  { value: "toilet", label: "卫生间 (水位)" },
                  { value: "balcony", label: "阳台 (纳气口)" },
                ]} />
            </div>
            <div className="fengshui-action-row">
              <ShadcnButton unstyled
                type="button"
                className="fengshui-pill-btn highlight"
                onClick={handleAddMarker}
                disabled={!hasFloorPlan}
              >
                放置标记
              </ShadcnButton>
              <ShadcnButton unstyled
                type="button"
                className="fengshui-pill-btn"
                onClick={handleClearMarkers}
                disabled={!hasFloorPlan}
              >
                清空标记
              </ShadcnButton>
            </div>
            <small className="hint-muted">
              点击「放置标记」后再点画布落点；本简化画布不支持拖动调整，坐标全部来自真实点击。
            </small>
          </div>

          {/* 本简化画布不提供的能力：明确禁用，不假装可选择 */}
          <div className="fengshui-card-group">
            <span className="card-group-title">请在引擎画布使用</span>
            <ShadcnButton unstyled type="button" className="fengshui-pill-btn" disabled title="本简化画布不支持切换盘面样式；盘面样式请在引擎画布选择">
              盘面样式（用引擎画布）
            </ShadcnButton>
            <ShadcnButton unstyled type="button" className="fengshui-pill-btn" disabled title="本简化画布标记为点击落点，无吸附/拖拽；吸附拖拽请在引擎画布使用">
              吸附 / 拖拽标记（用引擎画布）
            </ShadcnButton>
          </div>

          {/* 导出 */}
          <div className="fengshui-card-group">
            <span className="card-group-title">导出</span>
            <div className="fengshui-action-row">
              <ShadcnButton unstyled
                type="button"
                className="fengshui-pill-btn highlight"
                onClick={handleExportPng}
                disabled={!hasFloorPlan}
              >
                视图 PNG
              </ShadcnButton>
              <ShadcnButton unstyled
                type="button"
                className="fengshui-pill-btn"
                onClick={handleExportSvg}
                disabled={!hasFloorPlan}
              >
                矢量 SVG
              </ShadcnButton>
            </div>
            <small className="hint-muted">导出仅包含底图与几何标记，不含吉凶评级。</small>
          </div>
        </div>
      )}

      {leftTab === "naqi_rules" && (
        <div className="sidebar-tab-content">
          <div className="naqi-rules-article">
            <h6>三元九运纳气心法 (下元九运 2024-2043)</h6>
            <p className="naqi-rules-note" style={{ opacity: 0.75 }}>
              以下为玄空流派通说参考，非本盘判定结论；本盘吉凶需依坐向、元运与实测数据另行推算。
            </p>
            <p>
              <strong>● 正神离宫 (正南):</strong> 离为九运当令旺山，宜开门、开窗、设主卧，纳正神之生旺生气，主大发丁财、思维灵动。
            </p>
            <p>
              <strong>● 零神坎宫 (正北):</strong> 坎为九运当令向首，水归北方，宜见水、设卫生间、开水路纳零神之吉水，主催富贵、财源汇聚。
            </p>
            <p>
              <strong>● 水火既济法则:</strong> 南方离火纳气，北方坎水纳水，若南面纳水或北面纳气，即为“水里龙神上山、山上龙神下水”之大破败局。
            </p>
          </div>
        </div>
      )}
    </aside>
  );
}
