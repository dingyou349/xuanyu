import { useEffect, useMemo, useState, type ReactNode } from "react";
import { FieldRow } from "@/components/shared/FieldLayout";
import { AppModal } from "@/components/ui/adaptive-dialog";
import { Button } from "@/components/ui/button";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { DEFAULT_TECHNIQUE_KEYS, SUPPORTED_TECHNIQUES, extractChartTechniqueContext } from "../../aiTechniqueContext";
import type { Chart } from "../../types";
import type { AiLocalMaterial, AiWorkspaceBundle } from "../aiWorkspaceStore";
import { AiQuickMountForm } from "../AiQuickMountForm";
import { AiTechniqueMountSettingsDrawer, type AiTechniqueMountSettingsTarget } from "../AiTechniqueMountSettingsDrawer";
import { AiTechniqueSelector } from "../AiTechniqueSelector";
import { TIMEPOINT_BATCH_TECHNIQUES } from "../caseTechniqueComputation";
import { originalTechniqueLabel } from "../originalTechniqueRegistry";
import { pairOptionIsSelf, pairSourceKey } from "../pairSources";
import type { QuickMountMode } from "../quickMount";
import { RelocationTargetInputs } from "../RelocationTargetInput";
import { sourceSignature } from "../sourceIdentity";
import { listTechniqueSnapshots, TECHNIQUE_SNAPSHOT_EVENT } from "../techniqueSnapshots";
import { AgentHubMountRefsSection } from "./AgentHubMountRefsSection";
import type { useHubTechniqueComputation } from "./useHubTechniqueComputation";

export interface AgentHubTechniqueDialogProps {
  open: boolean;
  currentChart?: Chart | null;
  requiredSourceSignature?: string;
  selectedTechniques: string[];
  onApplyTechniques: (keys: string[]) => void;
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

export function AgentHubTechniqueDialog({
  open,
  currentChart,
  requiredSourceSignature,
  selectedTechniques,
  onApplyTechniques,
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
  const [category, setCategory] = useState<"all" | "western" | "eastern" | "vedic" | "divination">("all");
  const [settingsTarget, setSettingsTarget] = useState<AiTechniqueMountSettingsTarget | null>(null);
  const [snapshotTick, setSnapshotTick] = useState(0);
  const [quickMode, setQuickMode] = useState<QuickMountMode | null>(null);
  const [quickDirty, setQuickDirty] = useState(false);

  useEffect(() => {
    const bump = () => setSnapshotTick((n) => n + 1);
    window.addEventListener(TECHNIQUE_SNAPSHOT_EVENT, bump);
    window.addEventListener("xuanyu:ai-snapshot-changed", bump);
    return () => {
      window.removeEventListener(TECHNIQUE_SNAPSHOT_EVENT, bump);
      window.removeEventListener("xuanyu:ai-snapshot-changed", bump);
    };
  }, []);

  const displayedTechniques = useMemo(() => {
    if (category === "all") return SUPPORTED_TECHNIQUES;
    return SUPPORTED_TECHNIQUES.filter((item) => item.category === category);
  }, [category]);

  const effectiveSelf = techCompute?.effectiveSelfChart ?? currentChart ?? null;
  const effectivePartner = techCompute?.effectivePartnerChart ?? null;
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

  const toggleTechnique = (key: string) => {
    const exists = selectedTechniques.includes(key);
    onApplyTechniques(
      exists ? selectedTechniques.filter((item) => item !== key) : [...selectedTechniques, key],
    );
  };

  const applyPreset = (preset: "default" | "western" | "eastern" | "vedic" | "divination") => {
    if (preset === "default") {
      onApplyTechniques([...DEFAULT_TECHNIQUE_KEYS]);
      return;
    }
    onApplyTechniques(SUPPORTED_TECHNIQUES.filter((t) => t.category === preset).map((t) => t.key));
  };

  const choices = techCompute?.choices ?? [];
  const selfKey = techCompute?.selfKey ?? "";
  const partnerKey = techCompute?.partnerKey ?? "";
  const pendingLocalOption =
    Boolean(effectiveSelf && selfKey.startsWith("local:") && !choices.some((item) => item.key === selfKey));
  const quickSelf = (effectiveSelf as { aiSource?: { namespace?: string } } | null)?.aiSource?.namespace === "quick"
    ? effectiveSelf
    : null;
  const sourceLocked = Boolean(requiredSourceSignature);
  const showRelocation = selectedTechniques.includes("relocation") && Boolean(effectiveSelf && techCompute);

  return (
    <AppModal open={open} title="技法与排盘设置" width={820} onClose={onClose}>
      <div className="flex flex-col gap-3">
        {techCompute && (
          <div className="flex flex-col gap-2 rounded-lg border border-xy-hairline bg-xy-surface-sunken/40 p-2.5">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>本人命盘</>}>
                <ShadcnNativeSelect
                  className="ai-workspace-input"
                  aria-label="本人命盘"
                  value={selfKey}
                  disabled={techCompute.sourcePending || sourceLocked}
                  onChange={(event) => void techCompute.selectSource("self", event.target.value)}
                >
                  <option value="">不关联主体（通用问答）</option>
                  {choices.map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.label} · {item.recordType === "case" ? "事盘" : "命盘"} · {item.name}
                      {item.birth ? ` · ${item.birth}` : ""}
                    </option>
                  ))}
                  {quickSelf && effectiveSelf && (
                    <option value={quickSelf.recordType === "case" ? "quick:event" : "quick:natal"}>
                      临时 · {quickSelf.recordType === "case" ? "起课时间" : "命盘时间"} · {quickSelf.name}
                    </option>
                  )}
                  {pendingLocalOption && effectiveSelf && (
                    <option value={selfKey}>
                      本机 · {effectiveSelf.recordType === "case" ? "事盘" : "命盘"} · {effectiveSelf.name}
                    </option>
                  )}
                </ShadcnNativeSelect>
              </FieldRow>

              <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>合盘对方</>}>
                <ShadcnNativeSelect
                  className="ai-workspace-input"
                  aria-label="合盘对方"
                  value={partnerKey}
                  disabled={
                    techCompute.sourcePending ||
                    sourceLocked ||
                    !effectiveSelf ||
                    effectiveSelf.recordType === "case"
                  }
                  onChange={(event) => void techCompute.selectSource("partner", event.target.value)}
                >
                  <option value="">不关联对方（单盘）</option>
                  {choices
                    .filter(
                      (item) =>
                        item.recordType !== "case" && !pairOptionIsSelf(item, effectiveSelf, currentChart),
                    )
                    .map((item) => (
                      <option key={item.key} value={item.key}>
                        {item.label} · {item.name}
                        {item.birth ? ` · ${item.birth}` : ""}
                      </option>
                    ))}
                </ShadcnNativeSelect>
              </FieldRow>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={techCompute.sourcePending}
                onClick={() => void techCompute.refreshSources()}
              >
                刷新档案
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={techCompute.sourcePending || sourceLocked}
                onClick={() => {
                  setQuickDirty(false);
                  setQuickMode((prev) => (prev === "natal" ? null : "natal"));
                }}
              >
                命盘时间
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={techCompute.sourcePending || sourceLocked}
                onClick={() => {
                  setQuickDirty(false);
                  setQuickMode((prev) => (prev === "event" ? null : "event"));
                }}
              >
                起课时间
              </Button>
              {quickSelf && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={techCompute.sourcePending}
                    onClick={() => {
                      setQuickDirty(false);
                      setQuickMode(quickSelf.recordType === "case" ? "event" : "natal");
                    }}
                  >
                    编辑时间
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={techCompute.sourcePending || Boolean(techCompute.savingStage) || quickDirty}
                    onClick={() => void techCompute.saveQuickSource()}
                  >
                    {quickSelf.recordType === "case" ? "保存为事盘" : "保存为命盘"}
                  </Button>
                  {techCompute.savingStage === "calculating" && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => techCompute.cancelSaveQuick()}
                    >
                      取消保存
                    </Button>
                  )}
                  {quickSelf.recordType === "case" && (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={techCompute.sourcePending || quickDirty}
                      title={`选用${TIMEPOINT_BATCH_TECHNIQUES.map(originalTechniqueLabel).join("、")}；奇门需手动选择，其他式法的即时计算尚未接通。`}
                      onClick={() => {
                        onApplyTechniques([...new Set([...selectedTechniques, ...TIMEPOINT_BATCH_TECHNIQUES])]);
                      }}
                    >
                      一键选用可计算式法
                    </Button>
                  )}
                </>
              )}
            </div>
            {sourceLocked && (
              <p className="text-xs text-xy-text-secondary" role="status">
                使用当前星运盘（{effectiveSelf?.name || "当前排盘"}），暂不切换主体或合盘对象。
              </p>
            )}
            {quickMode && (
              <AiQuickMountForm
                key={quickMode}
                mode={quickMode}
                source={
                  effectiveSelf ??
                  ({
                    params: {
                      zone: "+08:00",
                      latitude: 26.076417371316914,
                      longitude: 119.31516153077507,
                      cityName: "默认地点（福州）",
                    },
                  } as Chart)
                }
                preserveSourceTime={Boolean(quickSelf)}
                disabled={techCompute.sourcePending}
                onApply={(chart) => {
                  techCompute.applyQuickChart(chart);
                  setQuickDirty(false);
                  setQuickMode(null);
                }}
                onCancel={() => {
                  setQuickDirty(false);
                  setQuickMode(null);
                }}
                onDirtyChange={setQuickDirty}
              />
            )}
            {techCompute.savingStage && (
              <p className="text-xs text-xy-text-secondary" role="status">
                {techCompute.savingStage === "calculating"
                  ? "正在计算盘面，完成后保存到本机…"
                  : "正在保存到本机档案…"}
              </p>
            )}
            {techCompute.saveNotice && (
              <p className="text-xs text-xy-text-secondary" role="status">
                {techCompute.saveNotice}
              </p>
            )}
            {effectiveSelf && (
              <p className="text-xs text-xy-text-secondary">
                已选主体：
                <strong className="font-medium text-xy-text">
                  {effectiveSelf.recordType === "case" ? "事盘" : "命盘"} · {effectiveSelf.name || "未命名"}
                </strong>
                {effectivePartner ? (
                  <>
                    {" "}
                    / 对方：
                    <strong className="font-medium text-xy-text">
                      {effectivePartner.name || "未命名"}
                    </strong>
                  </>
                ) : null}
              </p>
            )}
            {techCompute.sourceError && (
              <p className="text-xs text-xy-danger" role="alert">
                {techCompute.sourceError}
              </p>
            )}
            {techCompute.selfDstNotice && (
              <p className="text-xs text-xy-warning" role="status">
                {techCompute.selfDstNotice}
              </p>
            )}
            {techCompute.partnerDstNotice && (
              <p className="text-xs text-xy-warning" role="status">
                {techCompute.partnerDstNotice}
              </p>
            )}
          </div>
        )}

        {showRelocation && techCompute && (
          <div className="flex flex-col gap-2">
            <RelocationTargetInputs
              selfValue={techCompute.relocSelf}
              partnerValue={techCompute.relocPartner}
              selfOwner={techCompute.selfKey || sourceSignature(effectiveSelf!)}
              partnerOwner={techCompute.partnerKey || ""}
              hasPartner={Boolean(effectivePartner)}
              disabled={techCompute.sourcePending}
              onChangeSelf={techCompute.setRelocSelf}
              onChangePartner={techCompute.setRelocPartner}
              onDirtySelf={techCompute.setRelocSelfDirty}
              onDirtyPartner={techCompute.setRelocPartnerDirty}
            />
            {techCompute.relocDirty && (
              <p className="text-xs text-xy-warning" role="status">
                重置地点修改尚未应用，请点击「应用地点」或「取消修改」。
              </p>
            )}
          </div>
        )}

        <AiTechniqueSelector
          techniqueContext={techniqueContext}
          currentChart={effectiveSelf}
          selectedTechniques={selectedTechniques}
          techniqueCategory={category}
          setTechniqueCategory={setCategory}
          displayedTechniques={displayedTechniques}
          onToggleTechnique={toggleTechnique}
          onSelectAll={() => onApplyTechniques(SUPPORTED_TECHNIQUES.map((t) => t.key))}
          onSelectRecommended={() => onApplyTechniques([...DEFAULT_TECHNIQUE_KEYS])}
          onClearAll={() => onApplyTechniques([])}
          onLoadCurrentChart={() => {
            setSnapshotTick((n) => n + 1);
            techCompute?.retrySingle();
          }}
          onApplyPreset={applyPreset}
          directedStatus={techCompute?.directedStatusMap}
          previewLayers={previewLayers}
          previewSourceText={
            "sourceText" in techniqueContext && typeof techniqueContext.sourceText === "string"
              ? techniqueContext.sourceText
              : techniqueContext.fullText
          }
          previewEnabled
          previewLoading={techCompute?.computing}
          sourceLoading={techCompute?.sourcePending}
          onRetryPreview={() => {
            if (effectivePartner) techCompute?.retryPair();
            else techCompute?.retrySingle();
          }}
          onOpenTechniqueSettings={setSettingsTarget}
        />

        {onChangeRefs && onChangeSessionPrompt && onBlurSessionPrompt && onOpenLibrary && (
          <AgentHubMountRefsSection
            effectiveSelf={effectiveSelf}
            effectivePartner={effectivePartner}
            materials={materials}
            bundles={bundles}
            selectedRefs={selectedRefs ?? new Set<string>()}
            missingRefs={missingRefs}
            sessionSystemPrompt={sessionSystemPrompt}
            disabled={Boolean(techCompute?.sourcePending)}
            onChangeRefs={onChangeRefs}
            onChangePrompt={onChangeSessionPrompt}
            onBlurPrompt={onBlurSessionPrompt}
            onOpenLibrary={onOpenLibrary}
          />
        )}

        {sendPreviewNode}

        <div className="flex justify-end border-t border-xy-hairline pt-2">
          <Button type="button" variant="default" size="sm" onClick={onClose}>
            完成
          </Button>
        </div>
      </div>

      <AiTechniqueMountSettingsDrawer
        target={settingsTarget}
        activeChart={effectiveSelf}
        partnerChart={effectivePartner}
        disabled={false}
        onClose={() => setSettingsTarget(null)}
      />
    </AppModal>
  );
}
