import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEffect, useState, type ReactNode, type RefObject } from "react";
import { BaguaPanel, NaqiJudgePanel } from "./FengshuiEngineAnalysisPanels";
import type { FengshuiEngineInstance, FengshuiEngineVm } from "./fengshuiEngineTypes";

export function FengshuiEngineCanvasStage({
  engine,
  vm,
  canvasRef,
  isNaqi,
  phone,
  pickingCenterRef,
  renderScoreRing,
}: {
  engine: FengshuiEngineInstance | null;
  vm: FengshuiEngineVm | null;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  isNaqi: boolean;
  phone: boolean;
  pickingCenterRef: RefObject<boolean>;
  renderScoreRing: (score: number, grade: string) => ReactNode;
}) {
  const [tab, setTab] = useState<"canvas" | "analysis">("canvas");
  const [markerX, setMarkerX] = useState("");
  const [markerY, setMarkerY] = useState("");
  const dis = !vm?.imgLoaded;
  const imageWidth = Number(engine?.img?.naturalWidth || engine?.img?.width || 0);
  const imageHeight = Number(engine?.img?.naturalHeight || engine?.img?.height || 0);
  const markerPointValid =
    !dis &&
    imageWidth > 0 &&
    imageHeight > 0 &&
    markerX.trim() !== "" &&
    markerY.trim() !== "" &&
    Number.isFinite(Number(markerX)) &&
    Number.isFinite(Number(markerY)) &&
    Number(markerX) >= 0 &&
    Number(markerX) <= imageWidth &&
    Number(markerY) >= 0 &&
    Number(markerY) <= imageHeight;

  useEffect(() => {
    setMarkerX("");
    setMarkerY("");
  }, [engine?.img?.src]);

  return (
    <Tabs
      value={phone ? "canvas" : tab}
      onValueChange={(value) => {
        if (value === "canvas" || value === "analysis") setTab(value);
      }}
    >
      {!phone && (
        <TabsList fill={false} activateOnFocus aria-label="风水画布页签" className="mb-1.5 flex flex-wrap gap-1.5">
          <TabsTrigger value="canvas">完整画布</TabsTrigger>
          <TabsTrigger value="analysis">{isNaqi ? "完整判定" : "完整卦象"}</TabsTrigger>
        </TabsList>
      )}
      <TabsContent keepMounted value="canvas" role={phone ? "region" : undefined} aria-label={phone ? "风水画布" : undefined}>
        <div className="mb-1 flex flex-wrap items-center gap-1.5">
          <span className="text-xs">{isNaqi ? "气位（红） / 水位（蓝）" : "八卦阳宅 · 8 卦方位盘（盘心＝太极点）"}</span>
          <span className="flex-1" />
          <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" aria-pressed={Boolean(vm?.panMode)} disabled={dis} onClick={() => engine?.togglePan()}>平移</ShadcnButton>
          <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" aria-pressed={Boolean(vm?.snapEnabled)} disabled={dis} onClick={() => engine?.toggleSnap()}>吸附</ShadcnButton>
          <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => engine?.zoomOut()}>−</ShadcnButton>
          <span className="text-xs">{vm?.zoomPct ?? 100}%</span>
          <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => engine?.zoomIn()}>＋</ShadcnButton>
          <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => engine?.resetView()}>重置视图</ShadcnButton>
        </div>
        <div className="xuanyu-fengshui-canvas-host">
          <canvas
            ref={canvasRef}
            aria-label="风水户型图画布"
            onPointerDownCapture={(event) => {
              if (!pickingCenterRef.current || !engine) return;
              event.preventDefault();
              event.stopPropagation();
              pickingCenterRef.current = false;
              engine._onMouseDown({ clientX: event.clientX, clientY: event.clientY, button: 0, shiftKey: true });
            }}
            style={{ display: "block", width: "100%", height: "100%", touchAction: "none" }}
          />
          {dis && <div className="xuanyu-fengshui-canvas-hint">上传户型图后开始操作</div>}
        </div>
        <form
          aria-label="完整画布坐标放置标记"
          className="mt-1.5 flex flex-wrap items-end gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!engine || !markerPointValid) return;
            engine.handleKey({ key: "Escape" });
            engine.addMarkerAt({ x: Number(markerX), y: Number(markerY) });
            if (vm?.techMode === "naqi" && vm?.markerType === "stove") {
              engine.startStoveFacing(engine.selectedMarkerId);
            } else {
              engine.setStatus("标记已按原图坐标放置。");
              engine.emit();
            }
            setMarkerX("");
            setMarkerY("");
          }}
        >
          <span>{dis ? "上传户型图后输入原图坐标" : `原图左上角起（${imageWidth} × ${imageHeight} 像素）`}</span>
          <label>
            横向{" "}
            <ShadcnInput
              type="number"
              min={0}
              max={imageWidth}
              step="any"
              aria-label="完整画布横向坐标"
              disabled={dis}
              value={markerX}
              onChange={(event) => setMarkerX(event.target.value)}
              style={{ width: 80 }}
            />
          </label>
          <label>
            纵向{" "}
            <ShadcnInput
              type="number"
              min={0}
              max={imageHeight}
              step="any"
              aria-label="完整画布纵向坐标"
              disabled={dis}
              value={markerY}
              onChange={(event) => setMarkerY(event.target.value)}
              style={{ width: 80 }}
            />
          </label>
          <ShadcnButton variant="outline" size="xs" type="submit" className="pd-btn" disabled={!markerPointValid}>
            按原图坐标放置
          </ShadcnButton>
          <span className="text-xs">启用吸附时按房屋框线对齐</span>
        </form>
      </TabsContent>
      {!phone && (
        <TabsContent keepMounted value="analysis">
          {tab === "analysis" &&
            (isNaqi ? (
              <NaqiJudgePanel
                engine={engine}
                vm={vm}
                onStageAction={() => setTab("canvas")}
                renderScoreRing={renderScoreRing}
              />
            ) : (
              <BaguaPanel engine={engine} vm={vm} />
            ))}
        </TabsContent>
      )}
    </Tabs>
  );
}
