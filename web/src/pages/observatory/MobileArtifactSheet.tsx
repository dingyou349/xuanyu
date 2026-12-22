import { useEffect, useRef, useState, type ReactNode, type TouchEvent as ReactTouchEvent } from "react";
import { ArrowUpRight, Loader2, Maximize2, Minimize2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAgentObservatoryCoordinatorContext } from "../../ai/hub/coordinatorContext";
import { Icon } from "../../design/icons";
import { haptic } from "../../mobile/mobileHaptics";
import type { MobileArtifactSnap } from "../../mobile/mobileHomeBridge";
import type { ObservatoryStageMode } from "./DualCoreObservatory";
import "./mobile-artifact-sheet.css";

const CORE_TECHNIQUE_SWITCHER: readonly { key: string; kind: string; label: string }[] = [
  { key: "natal", kind: "astrology", label: "西洋占星" },
  { key: "bazi", kind: "bazi", label: "四柱八字" },
  { key: "ziwei", kind: "ziwei", label: "紫微斗数" },
  { key: "qizheng", kind: "qizhengkin", label: "七政四余" },
  { key: "vedic", kind: "india", label: "印度占星" },
];

export interface MobileArtifactSheetProps {
  open: boolean;
  snap: MobileArtifactSnap;
  stageMode: ObservatoryStageMode;
  hasChart: boolean;
  activeChartLabel?: string;
  onSnapChange: (snap: MobileArtifactSnap) => void;
  onSelectStageMode: (mode: ObservatoryStageMode) => void;
  onOpenFullStudio: () => void;
  onClose: () => void;
  children: ReactNode;
}

const STAGE_TABS: readonly { mode: ObservatoryStageMode; icon: "sparkle" | "technique" | "grid" | "solsticeDial" | "planetariumDome"; label: string }[] = [
  { mode: "plain", icon: "sparkle", label: "白话" },
  { mode: "chart", icon: "technique", label: "实盘" },
  { mode: "overview", icon: "grid", label: "多维" },
  { mode: "dial", icon: "solsticeDial", label: "浑天" },
  { mode: "dome", icon: "planetariumDome", label: "穹顶" },
];

/**
 * Claude Artifact / ChatGPT Canvas-style draggable Bottom Sheet for mobile `#home`:
 * - Half detent (~60dvh) for plain-language chart overview while keeping chat context visible.
 * - Full detent (~92dvh) for inspecting full technical charts, multi-dimension cockpit, dial, or 3D dome.
 * - Native handle drag to snap between half/full or swipe down to dismiss.
 */
export function MobileArtifactSheet({
  open,
  snap,
  stageMode,
  hasChart,
  activeChartLabel,
  onSnapChange,
  onSelectStageMode,
  onOpenFullStudio,
  onClose,
  children,
}: MobileArtifactSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const dragRef = useRef<{ startY: number; lastY: number; active: boolean } | null>(null);
  const [dragDeltaY, setDragDeltaY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const coordinator = useAgentObservatoryCoordinatorContext();

  const handleQuickSwitchTechnique = (techKey: string, kind: string) => {
    if (!coordinator) return;
    haptic("selection");
    const orch = coordinator.snapshot.orchestration;
    const hasCached = Boolean(
      orch?.projection.secondaryCharts[kind] || orch?.projection.primaryChart?.kind === kind,
    );
    if (hasCached) {
      coordinator.focusStageTarget({ kind, switchToChart: true });
      return;
    }
    void coordinator.hydrateOverviewTechnique(techKey).then(() => {
      coordinator.focusStageTarget({ kind, switchToChart: true });
    });
  };

  useEffect(() => {
    if (!open) return;
    const onRouteChange = () => onClose();
    window.addEventListener("popstate", onRouteChange);
    return () => {
      window.removeEventListener("popstate", onRouteChange);
    };
  }, [onClose, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setDragDeltaY(0);
      setIsDragging(false);
      if (!dialog.open) {
        if (typeof dialog.showModal === "function") {
          try {
            dialog.showModal();
          } catch {
            dialog.setAttribute("open", "");
          }
        } else {
          dialog.setAttribute("open", "");
        }
      }
    } else if (dialog.open) {
      if (typeof dialog.close === "function") {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
    }
  }, [open]);

  const handleDragStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (event.touches.length !== 1) return;
    const t = event.touches[0];
    if (!t) return;
    dragRef.current = { startY: t.clientY, lastY: t.clientY, active: true };
    setIsDragging(true);
  };

  const handleDragMove = (event: ReactTouchEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || !drag.active) return;
    const t = event.touches[0];
    if (!t) return;
    const dy = t.clientY - drag.startY;
    drag.lastY = t.clientY;
    // Slight resistance when pulling above full detent
    const clamped = snap === "full" && dy < 0 ? dy * 0.2 : dy;
    setDragDeltaY(clamped);
  };

  const handleDragEnd = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || !drag.active) {
      setIsDragging(false);
      setDragDeltaY(0);
      return;
    }
    const dy = dragDeltaY;
    setIsDragging(false);
    setDragDeltaY(0);

    if (dy < -54 && snap === "half") {
      haptic("selection");
      onSnapChange("full");
      return;
    }
    if (dy > 110) {
      haptic("light");
      if (snap === "full" && dy < 220) {
        onSnapChange("half");
      } else {
        onClose();
      }
    }
  };

  const sheetTitle =
    stageMode === "plain"
      ? "我的原盘 · 白话速览"
      : stageMode === "chart"
        ? activeChartLabel
          ? `实时盘面 · ${activeChartLabel}`
          : "实时盘面"
        : stageMode === "overview"
          ? "多维概览"
          : stageMode === "dial"
            ? "浑天观象"
            : "3D 穹顶";

  return (
    <dialog
      ref={dialogRef}
      className={`xy-artifact-sheet-dialog${open ? " is-open" : ""}${isDragging ? " is-dragging" : ""}`}
      data-snap={snap}
      aria-label={sheetTitle}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (sheetRef.current && !sheetRef.current.contains(event.target as Node)) {
          onClose();
        }
      }}
    >
      <section
        ref={sheetRef}
        className="xy-artifact-sheet"
        data-snap={snap}
        style={isDragging ? { transform: `translate3d(0, ${Math.round(dragDeltaY)}px, 0)` } : undefined}
      >
        <div
          className="xy-artifact-sheet-grab"
          onTouchStart={handleDragStart}
          onTouchMove={handleDragMove}
          onTouchEnd={handleDragEnd}
          onTouchCancel={handleDragEnd}
          aria-hidden="true"
        >
          <span className="xy-artifact-sheet-pill" />
        </div>

        <header
          className="xy-artifact-sheet-head"
          onTouchStart={handleDragStart}
          onTouchMove={handleDragMove}
          onTouchEnd={handleDragEnd}
          onTouchCancel={handleDragEnd}
        >
          <div className="xy-artifact-sheet-title-wrap">
            <h2 className="xy-artifact-sheet-title">{sheetTitle}</h2>
          </div>

          <div className="xy-artifact-sheet-actions">
            {stageMode !== "plain" ? (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                motionPreset="none"
                className="xy-artifact-studio-btn"
                onClick={() => {
                  haptic("selection");
                  onClose();
                  onOpenFullStudio();
                }}
              >
                <span>精研</span>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              motionPreset="none"
              className="xy-artifact-icon-btn"
              aria-label={snap === "full" ? "收至半屏" : "展开全屏"}
              onClick={() => {
                haptic("selection");
                onSnapChange(snap === "full" ? "half" : "full");
              }}
            >
              {snap === "full" ? (
                <Minimize2 className="size-4" aria-hidden="true" />
              ) : (
                <Maximize2 className="size-4" aria-hidden="true" />
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              motionPreset="none"
              className="xy-artifact-icon-btn"
              aria-label="关闭原盘抽屉"
              onClick={() => {
                haptic("light");
                onClose();
              }}
            >
              <X className="size-[18px]" aria-hidden="true" />
            </Button>
          </div>
        </header>

        <div className="xy-artifact-sheet-tabs">
          <Tabs
            value={stageMode}
            onValueChange={(next) => {
              const mode = next as ObservatoryStageMode;
              onSelectStageMode(mode);
            }}
            className="w-full"
          >
            <TabsList variant="segmented" shape="pill" fill className="xy-artifact-mode-list" aria-label="原盘视图切换">
              {STAGE_TABS.map((tab) => (
                <TabsTrigger key={tab.mode} value={tab.mode} className="xy-artifact-mode-trigger">
                  <Icon name={tab.icon} size={13} />
                  <span>{tab.label}</span>
                  {tab.mode === "chart" && hasChart ? (
                    <span className="xy-artifact-mode-dot" aria-hidden="true" />
                  ) : null}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          {stageMode === "chart" && coordinator ? (
            <div className="xy-artifact-tech-strip" data-prevent-edge-drawer="true">
              <Tabs
                value={coordinator.activeStageKind}
                onValueChange={(nextKind) => {
                  const found = CORE_TECHNIQUE_SWITCHER.find((item) => item.kind === nextKind);
                  if (found) handleQuickSwitchTechnique(found.key, found.kind);
                }}
                className="w-full"
              >
                <TabsList
                  variant="sub-segmented"
                  shape="pill"
                  className="xy-artifact-tech-list"
                  aria-label="五大核心技法快速切换"
                >
                  {CORE_TECHNIQUE_SWITCHER.map((item) => {
                    const isHydrating =
                      coordinator.hydratingKeys.includes(item.key) ||
                      coordinator.hydratingKeys.includes(item.kind);
                    return (
                      <TabsTrigger
                        key={item.key}
                        value={item.kind}
                        className="xy-artifact-tech-pill"
                      >
                        {isHydrating ? (
                          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                        ) : null}
                        <span>{item.label}</span>
                      </TabsTrigger>
                    );
                  })}
                </TabsList>
              </Tabs>
            </div>
          ) : null}
        </div>

        <div className="xy-artifact-sheet-body">{children}</div>
      </section>
    </dialog>
  );
}
