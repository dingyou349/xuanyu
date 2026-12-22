import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronRight, RotateCcw, SlidersHorizontal, Sparkles, User } from "lucide-react";
import { MotionSharedPill } from "@/components/motion/MotionPrimitives";
import { AdaptiveDialog } from "@/components/ui/adaptive-dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DEFAULT_TECHNIQUE_KEYS, SUPPORTED_TECHNIQUES, extractChartTechniqueContext } from "../../aiTechniqueContext";
import { haptic } from "../../mobile/mobileHaptics";
import type { Chart } from "../../types";
import type { AgentTechniquePolicy } from "../agent/types";
import type { AiLocalMaterial, AiWorkspaceBundle } from "../aiWorkspaceStore";
import {
  AiTechniqueMountSettingsDrawer,
  type AiTechniqueMountSettingsTarget,
} from "../AiTechniqueMountSettingsDrawer";
import { sourceSignature } from "../sourceIdentity";
import { listTechniqueSnapshots, resolveTechniqueSnapshotForChart, TECHNIQUE_SNAPSHOT_EVENT } from "../techniqueSnapshots";
import { AgentHubTechniquePreviewTab } from "./AgentHubTechniquePreviewTab";
import { AgentHubTechniqueSelectTab } from "./AgentHubTechniqueSelectTab";
import { AgentHubTechniqueSourceTab } from "./AgentHubTechniqueSourceTab";
import type { useHubTechniqueComputation } from "./useHubTechniqueComputation";
import "./agent-technique-dialog.css";

export type TechniqueDialogTab = "select" | "source" | "preview";

export interface AgentHubTechniqueDialogProps {
  open: boolean;
  currentChart?: Chart | null;
  requiredSourceSignature?: string;
  selectedTechniques: string[];
  onApplyTechniques: (keys: string[]) => void;
  techniquePolicy?: AgentTechniquePolicy;
  onChangeTechniquePolicy?: (policy: AgentTechniquePolicy) => void;
  techCompute?: ReturnType<typeof useHubTechniqueComputation>;
  materials?: AiLocalMaterial[];
  bundles?: AiWorkspaceBundle[];
  selectedRefs?: Set<string>;
  missingRefs?: string[];
  sessionSystemPrompt?: string;
  onChangeRefs?: (ids: string[]) => void;
  onChangeSessionPrompt?: (text: string) => void;
  onBlurSessionPrompt?: () => void;
  onOpenLibrary?: () => void;
  sendPreviewNode?: ReactNode;
  onClose: () => void;
}

function isDefaultSelection(keys: readonly string[]): boolean {
  if (keys.length !== DEFAULT_TECHNIQUE_KEYS.length) return false;
  const set = new Set(keys);
  return DEFAULT_TECHNIQUE_KEYS.every((k) => set.has(k));
}

export function AgentHubTechniqueDialog({
  open,
  currentChart,
  requiredSourceSignature,
  selectedTechniques,
  onApplyTechniques,
  techniquePolicy,
  onChangeTechniquePolicy,
  techCompute,
  materials = [],
  bundles = [],
  selectedRefs,
  missingRefs = [],
  sessionSystemPrompt = "",
  onChangeRefs,
  onChangeSessionPrompt,
  onBlurSessionPrompt,
  onOpenLibrary,
  sendPreviewNode,
  onClose,
}: AgentHubTechniqueDialogProps) {
  const [activeTab, setActiveTab] = useState<TechniqueDialogTab>("select");
  const [settingsTarget, setSettingsTarget] = useState<AiTechniqueMountSettingsTarget | null>(null);
  const [snapshotTick, setSnapshotTick] = useState(0);
  const [clearedDraft, setClearedDraft] = useState(false);

  useEffect(() => {
    const bump = () => setSnapshotTick((n) => n + 1);
    window.addEventListener(TECHNIQUE_SNAPSHOT_EVENT, bump);
    window.addEventListener("xuanyu:ai-snapshot-changed", bump);
    return () => {
      window.removeEventListener(TECHNIQUE_SNAPSHOT_EVENT, bump);
      window.removeEventListener("xuanyu:ai-snapshot-changed", bump);
    };
  }, []);

  const effectiveSelf = techCompute?.effectiveSelfChart ?? currentChart ?? null;
  const effectivePartner = techCompute?.effectivePartnerChart ?? null;
  useEffect(() => {
    setClearedDraft(false);
  }, [effectiveSelf?.id, effectiveSelf?.recordType]);
  const displayTechniques = clearedDraft ? [] : selectedTechniques;
  const fallbackReqSig = requiredSourceSignature ?? (effectiveSelf ? sourceSignature(effectiveSelf) : undefined);
  const snapshots = snapshotTick >= 0 ? listTechniqueSnapshots() : undefined;
  const fallbackContext = useMemo(
    () =>
      extractChartTechniqueContext(effectiveSelf, selectedTechniques, {
        includeMountedSnapshots: true,
        requiredSourceSignature: fallbackReqSig,
        snapshots,
      }),
    [effectiveSelf, fallbackReqSig, selectedTechniques, snapshots],
  );
  const techniqueContext = techCompute?.techniqueContext ?? fallbackContext;
  const previewLayers = techCompute?.previewLayers ?? [];

  const policyMode: "auto" | "custom" = techniquePolicy?.mode ?? "custom";
  const quickSelf =
    (effectiveSelf as { aiSource?: { namespace?: string } } | null)?.aiSource?.namespace === "quick"
      ? effectiveSelf
      : null;

  const readySelectedCount = useMemo(() => {
    if (!effectiveSelf) return 0;
    const statusMap = new Map(previewLayers.map((l) => [l.key, l.status]));
    const selectedSet = new Set(displayTechniques);
    let count = 0;
    for (const t of SUPPORTED_TECHNIQUES) {
      if (!selectedSet.has(t.key)) continue;
      const st = statusMap.get(t.key) ?? statusMap.get(`technique:${t.key}`) ?? (t.originalKey ? techCompute?.directedStatusMap?.[t.originalKey] : undefined);
      if (st === "ready" || !t.originalKey || resolveTechniqueSnapshotForChart(t.originalKey, effectiveSelf)) {
        count += 1;
      }
    }
    return count;
  }, [displayTechniques, effectiveSelf, previewLayers, techCompute?.directedStatusMap]);

  const handleApply = (keys: string[]) => {
    setClearedDraft(keys.length === 0);
    onApplyTechniques(keys);
  };

  const toggleTechnique = (key: string) => {
    const exists = displayTechniques.includes(key);
    handleApply(
      exists ? displayTechniques.filter((item) => item !== key) : [...displayTechniques, key],
    );
  };

  const handleSetAuto = () => {
    haptic("selection");
    setClearedDraft(false);
    if (onChangeTechniquePolicy) {
      onChangeTechniquePolicy({ mode: "auto", customKeys: [] });
    } else {
      onApplyTechniques([...DEFAULT_TECHNIQUE_KEYS]);
    }
  };

  const handleSetCustom = () => {
    haptic("selection");
    setClearedDraft(false);
    const nextKeys = displayTechniques.length ? [...displayTechniques] : [...DEFAULT_TECHNIQUE_KEYS];
    if (onChangeTechniquePolicy) {
      onChangeTechniquePolicy({ mode: "custom", customKeys: nextKeys });
    } else {
      onApplyTechniques(nextKeys);
    }
  };

  const handleResetDefault = () => {
    haptic("light");
    handleSetAuto();
  };

  const canResetDefault = clearedDraft || policyMode === "custom" || !isDefaultSelection(displayTechniques);
  const refsCount = (selectedRefs?.size ?? 0) + (sessionSystemPrompt.trim() ? 1 : 0);
  const previewBadge = refsCount > 0 ? `${refsCount}` : previewLayers.length > 0 ? `${previewLayers.length}` : "";
  const sourceBadge = effectivePartner ? "合盘" : quickSelf ? "临时" : "";

  const subjectSummaryText = effectiveSelf
    ? `${effectiveSelf.recordType === "case" ? "事盘" : "命盘"} · ${effectiveSelf.name || "未命名"}${effectivePartner ? ` / ${effectivePartner.name || "对方"}` : ""}`
    : "通用问答（未选盘面）";

  const tabs: readonly { key: TechniqueDialogTab; label: string; badge?: string }[] = [
    { key: "select", label: "选技法", badge: String(displayTechniques.length) },
    { key: "source", label: "盘面与合盘", badge: sourceBadge || undefined },
    { key: "preview", label: "资料与预览", badge: previewBadge || undefined },
  ];

  const subHeader = (
    <div className="xy-tech-dlg-subheader">
      <div className="xy-tech-dlg-top-row">
        <button
          type="button"
          className="xy-tech-dlg-subject-chip"
          onClick={() => {
            haptic("selection");
            setActiveTab("source");
          }}
          title="点击切换本人命盘、合盘对象或起课时间"
        >
          <User className="size-3.5 shrink-0 text-xy-text-muted" aria-hidden="true" />
          <span className="xy-tech-dlg-subject-name truncate">{subjectSummaryText}</span>
          <ChevronRight className="size-3 shrink-0 text-xy-text-muted" aria-hidden="true" />
        </button>

        <div className="xy-tech-dlg-policy-seg" role="group" aria-label="合参策略模式">
          <button
            type="button"
            className={`xy-tech-dlg-policy-btn${policyMode === "auto" ? " is-active" : ""}`}
            aria-pressed={policyMode === "auto"}
            onClick={handleSetAuto}
          >
            {policyMode === "auto" && <MotionSharedPill layoutId="xy-tech-dlg-policy-pill" />}
            <Sparkles className="relative z-[1] size-3" aria-hidden="true" />
            <span className="relative z-[1]">智能自动</span>
          </button>
          <button
            type="button"
            className={`xy-tech-dlg-policy-btn${policyMode === "custom" ? " is-active" : ""}`}
            aria-pressed={policyMode === "custom"}
            onClick={handleSetCustom}
          >
            {policyMode === "custom" && <MotionSharedPill layoutId="xy-tech-dlg-policy-pill" />}
            <SlidersHorizontal className="relative z-[1] size-3" aria-hidden="true" />
            <span className="relative z-[1]">手动固定</span>
          </button>
        </div>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(next) => {
          haptic("selection");
          setActiveTab(next as TechniqueDialogTab);
        }}
        className="gap-0"
      >
        <TabsList variant="line" fill aria-label="合参设置分区" className="xy-tech-dlg-tabs">
          {tabs.map((tab) => (
            <TabsTrigger key={tab.key} value={tab.key} className="xy-tech-dlg-tab">
              <span>{tab.label}</span>
              {tab.badge && <span className="xy-tech-dlg-tab-count">{tab.badge}</span>}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  );

  const footer = (
    <div className="xy-tech-dlg-footer">
      <div className="xy-tech-dlg-footer-meta">
        <span>
          {clearedDraft ? "已清空" : policyMode === "auto" ? "自动" : "手动"} · <strong>{displayTechniques.length} 门</strong>
        </span>
        {effectiveSelf && displayTechniques.length > 0 && (
          <span className="text-xy-text-muted">
            {techCompute?.computing ? "计算中…" : `已就绪 ${readySelectedCount}/${displayTechniques.length}`}
          </span>
        )}
      </div>
      <div className="xy-tech-dlg-footer-actions">
        {canResetDefault && (
          <Button type="button" variant="ghost" size="sm" onClick={handleResetDefault}>
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span>恢复默认</span>
          </Button>
        )}
        <Button type="button" variant="default" size="sm" onClick={onClose}>
          完成
        </Button>
      </div>
    </div>
  );

  return (
    <>
      <AdaptiveDialog
        presentation="auto"
        open={open}
        title="技法与排盘设置"
        width={780}
        popupClassName="xy-tech-dlg-popup"
        subHeader={subHeader}
        footer={footer}
        guardUnsaved={Boolean(settingsTarget)}
        onGuardedDismiss={() => setSettingsTarget(null)}
        onClose={onClose}
      >
        <div role="tabpanel" aria-label="选技法" hidden={activeTab !== "select"}>
          <AgentHubTechniqueSelectTab
            currentChart={effectiveSelf}
            selectedTechniques={displayTechniques}
            policyMode={policyMode}
            previewLayers={previewLayers}
            directedStatus={techCompute?.directedStatusMap}
            onToggleTechnique={toggleTechnique}
            onApplyTechniques={handleApply}
            onClearAll={() => handleApply([])}
            onOpenTechniqueSettings={setSettingsTarget}
          />
        </div>

        <div role="tabpanel" aria-label="盘面与合盘" hidden={activeTab !== "source"}>
          <AgentHubTechniqueSourceTab
            currentChart={currentChart}
            effectiveSelf={effectiveSelf}
            effectivePartner={effectivePartner}
            requiredSourceSignature={requiredSourceSignature}
            selectedTechniques={displayTechniques}
            techCompute={techCompute}
            onToggleTechnique={toggleTechnique}
            onApplyTechniques={handleApply}
            onClearAll={() => handleApply([])}
            onReloadChart={() => {
              setSnapshotTick((n) => n + 1);
              techCompute?.retrySingle();
            }}
          />
        </div>

        <div role="tabpanel" aria-label="资料与预览" hidden={activeTab !== "preview"}>
          <AgentHubTechniquePreviewTab
            effectiveSelf={effectiveSelf}
            effectivePartner={effectivePartner}
            selectedTechniques={displayTechniques}
            techniqueContext={techniqueContext}
            previewLayers={previewLayers}
            previewLoading={techCompute?.computing}
            sourceLoading={techCompute?.sourcePending}
            materials={materials}
            bundles={bundles}
            selectedRefs={selectedRefs}
            missingRefs={missingRefs}
            sessionSystemPrompt={sessionSystemPrompt}
            onChangeRefs={onChangeRefs}
            onChangeSessionPrompt={onChangeSessionPrompt}
            onBlurSessionPrompt={onBlurSessionPrompt}
            onOpenLibrary={onOpenLibrary}
            onRetryPreview={() => {
              if (effectivePartner) techCompute?.retryPair();
              else techCompute?.retrySingle();
            }}
            onOpenTechniqueSettings={setSettingsTarget}
            sendPreviewNode={sendPreviewNode}
          />
        </div>

        <AiTechniqueMountSettingsDrawer
          target={settingsTarget}
          activeChart={effectiveSelf}
          partnerChart={effectivePartner}
          disabled={false}
          onClose={() => setSettingsTarget(null)}
        />
      </AdaptiveDialog>
    </>
  );
}
