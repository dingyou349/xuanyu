import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Compass } from "lucide-react";
import React from "react";
import { BAGUA_8, MarkerItem } from "./luopanConstants";

export interface LuoPanStageProps {
  scale: number;
  setScale: React.Dispatch<React.SetStateAction<number>>;
  centerTab: "canvas" | "report";
  setCenterTab: (tab: "canvas" | "report") => void;
  hideTabs?: boolean;
  svgRef: React.RefObject<SVGSVGElement | null>;
  customFloorPlanImg: string | null;
  activeToolMode: "normal" | "door" | "place";
  handleSvgClick: (e: React.MouseEvent<SVGSVGElement>) => void;
  markers: MarkerItem[];
}

/**
 * 简化几何画布（严禁造假口径）。
 *
 * - 没有真实上传的户型图时不渲染任何底图，只显示明确空状态；
 * - 八卦宫位只标注罗盘方位几何，不给吉凶断语；
 * - 已移除「吸附」死开关与「综合廿四山罗盘」装饰叠层（简化画布不提供，能力在引擎画布/源码工作台）；
 * - 标记坐标按 340 逻辑坐标存储，覆盖层用百分比定位，320/375 宽度下仍与底图对齐。
 */
export function LuoPanStage({
  scale,
  setScale,
  centerTab,
  setCenterTab,
  hideTabs = false,
  svgRef,
  customFloorPlanImg,
  activeToolMode,
  handleSvgClick,
  markers,
}: LuoPanStageProps) {
  const center = 170;
  const hasFloorPlan = customFloorPlanImg !== null;
  const markerLeft = (x: number) => `${(x / 340) * 100}%`;
  const markerTop = (y: number) => `${(y / 340) * 100}%`;

  return (
    <>
      <header className="stage-top-strip">
        {!hideTabs && <RadioGroup<"canvas" | "report"> liquidTabs className="stage-tabs-left flex" aria-label="风水画布视图"
          value={centerTab} onValueChange={setCenterTab}>
          <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
            value="canvas"
            className={`stage-tab-btn ${centerTab === "canvas" ? "active" : ""}`}
          >
            画布
          </RadioGroupItem>
          <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
            value="report"
            className={`stage-tab-btn ${centerTab === "report" ? "active" : ""}`}
          >
            判定
          </RadioGroupItem>
        </RadioGroup>}

        {/* 图例只描述真实放置标记的类别色；没有户型底图时不显示 */}
        {hasFloorPlan && (
          <div className="stage-legend-mid">
            <span className="legend-tag qi">● 气类标记 (红)</span>
            <span className="legend-tag shui">● 水类标记 (蓝)</span>
            <span className="legend-tag neutral">● 观察标记</span>
            <span className="legend-note">仅类别，非吉凶</span>
          </div>
        )}

        <div className="stage-tools-right">
          <div className="zoom-ctrls">
            <ShadcnButton unstyled type="button" aria-label="缩小画布" onClick={() => setScale((s) => Math.max(50, s - 10))}>-</ShadcnButton>
            <span>{scale}%</span>
            <ShadcnButton unstyled type="button" aria-label="放大画布" onClick={() => setScale((s) => Math.min(200, s + 10))}>+</ShadcnButton>
          </div>
          <ShadcnButton unstyled
            type="button"
            className="tool-btn"
            onClick={() => setScale(100)}
          >
            重置缩放
          </ShadcnButton>
        </div>
      </header>

      <div className="stage-canvas-body">
        <div
          className="fengshui-interactive-viewport"
          style={{
            transform: `scale(${scale / 100})`,
            transformOrigin: "center center",
          }}
        >
          {!hasFloorPlan ? (
            <div
              className="floorplan-empty-state"
              role="status"
              aria-label="未上传户型图"
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                minHeight: 280,
                padding: 24,
                border: "1px dashed var(--xy-border-strong)",
                borderRadius: "var(--xy-radius-lg)",
                textAlign: "center",
                color: "var(--xy-text-secondary)",
              }}
            >
              <span aria-hidden="true" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", color: "var(--xy-accent)" }}>
                <Compass size={30} strokeWidth={1.6} />
              </span>
              <strong style={{ fontSize: 14, color: "var(--xy-accent)" }}>未上传户型图</strong>
              <p style={{ margin: 0, fontSize: 12, lineHeight: 1.7, maxWidth: 320 }}>
                当前没有真实户型底图。请点击「上传户型图」载入你的户型平面图后，
                再进行方位标注；本面板不会用模拟平面图代替。
              </p>
            </div>
          ) : (
            <div className="floorplan-board-grid">
              {/* 真实上传的户型图（没有上传时不会渲染本画布） */}
              <svg
                ref={svgRef}
                viewBox="0 0 340 340"
                className="blueprint-svg-layer"
                role="img"
                aria-label="户型图堪舆底图"
                onClick={handleSvgClick}
                style={{ cursor: activeToolMode === "normal" ? "pointer" : "crosshair", touchAction: "manipulation" }}
              >
                {/* Outer Frame */}
                <rect
                  x="10"
                  y="10"
                  width="320"
                  height="320"
                  fill="var(--xy-bg-deep)"
                  stroke="var(--xy-border-strong)"
                  strokeWidth="1.5"
                />

                <image
                  href={customFloorPlanImg}
                  x="10"
                  y="10"
                  width="320"
                  height="320"
                  preserveAspectRatio="xMidYMid meet"
                  opacity="0.85"
                />

                {/* Nine Palaces / Eight Trigrams Boundary Lines */}
                <line x1="116" y1="10" x2="116" y2="330" stroke="var(--xy-border-strong)" strokeOpacity="0.45" strokeDasharray="3 3" />
                <line x1="223" y1="10" x2="223" y2="330" stroke="var(--xy-border-strong)" strokeOpacity="0.45" strokeDasharray="3 3" />
                <line x1="10" y1="116" x2="330" y2="116" stroke="var(--xy-border-strong)" strokeOpacity="0.45" strokeDasharray="3 3" />
                <line x1="10" y1="223" x2="330" y2="223" stroke="var(--xy-border-strong)" strokeOpacity="0.45" strokeDasharray="3 3" />

                {/* Trigram Palace Names & Directions (仅方位几何，吉凶判词不在本画布) */}
                {BAGUA_8.map((g) => {
                  const a = (g.degree - 90) * (Math.PI / 180);
                  const tx = center + Math.cos(a) * 110;
                  const ty = center + Math.sin(a) * 110;

                  return (
                    <g key={g.name}>
                      <circle cx={tx} cy={ty} r="18" fill="var(--xy-accent-soft)" />
                      <text
                        x={tx}
                        y={ty + 3}
                        textAnchor="middle"
                        fill="var(--xy-accent)"
                        fontSize="11"
                        fontWeight="bold"
                      >
                        {g.name} ({g.dir})
                      </text>
                    </g>
                  );
                })}

                {/* True North Indicator Arrow */}
                <line x1={center} y1={center} x2={center} y2={20} stroke="var(--xy-seal)" strokeOpacity="0.85" strokeWidth="1.5" strokeDasharray="4 2" />
                <polygon points={`${center},15 ${center - 4},25 ${center + 4},25`} fill="var(--xy-seal)" />
                <text x={center + 10} y={26} fill="var(--xy-seal)" fontSize="9" fontWeight="bold">真北 (0°)</text>
              </svg>

              {/* Placed Markers Overlay：百分比定位，随响应式底图等比缩放 */}
              <div className="markers-layer-overlay">
                {markers.map((m) => (
                  <div
                    key={m.id}
                    className={`floorplan-marker-badge ${m.status}`}
                    style={{ left: markerLeft(m.x), top: markerTop(m.y) }}
                    title={`${m.type} · ${m.direction}（几何方位，非吉凶）`}
                  >
                    <span className="marker-dot" />
                    <span className="marker-label">{m.type}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
