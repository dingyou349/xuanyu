import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { FieldRow } from "@/components/shared/FieldLayout";
import { Button } from "@/components/ui/button";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import type { Chart } from "../../types";
import { AiTechniqueMenu } from "../AiMountToolbar";
import { AiQuickMountForm } from "../AiQuickMountForm";
import { TIMEPOINT_BATCH_TECHNIQUES } from "../caseTechniqueComputation";
import { originalTechniqueLabel } from "../originalTechniqueRegistry";
import { pairOptionIsSelf } from "../pairSources";
import type { QuickMountMode } from "../quickMount";
import { RelocationTargetInputs } from "../RelocationTargetInput";
import { sourceSignature } from "../sourceIdentity";
import { resolveTechniqueDisplayLabel } from "../wenceTechniquePresets";
import type { useHubTechniqueComputation } from "./useHubTechniqueComputation";

export interface AgentHubTechniqueSourceTabProps {
  currentChart?: Chart | null;
  effectiveSelf: Chart | null;
  effectivePartner: Chart | null;
  requiredSourceSignature?: string;
  selectedTechniques: string[];
  techCompute?: ReturnType<typeof useHubTechniqueComputation>;
  onToggleTechnique: (key: string) => void;
  onApplyTechniques: (keys: string[]) => void;
  onClearAll: () => void;
  onReloadChart: () => void;
}

export function AgentHubTechniqueSourceTab({
  currentChart,
  effectiveSelf,
  effectivePartner,
  requiredSourceSignature,
  selectedTechniques,
  techCompute,
  onToggleTechnique,
  onApplyTechniques,
  onClearAll,
  onReloadChart,
}: AgentHubTechniqueSourceTabProps) {
  const [quickMode, setQuickMode] = useState<QuickMountMode | null>(null);
  const [quickDirty, setQuickDirty] = useState(false);

  const choices = techCompute?.choices ?? [];
  const selfKey = techCompute?.selfKey ?? "";
  const partnerKey = techCompute?.partnerKey ?? "";
  const pendingLocalOption = Boolean(
    effectiveSelf && selfKey.startsWith("local:") && !choices.some((item) => item.key === selfKey),
  );
  const quickSelf =
    (effectiveSelf as { aiSource?: { namespace?: string } } | null)?.aiSource?.namespace === "quick"
      ? effectiveSelf
      : null;
  const sourceLocked = Boolean(requiredSourceSignature);
  const showRelocation = selectedTechniques.includes("relocation") && Boolean(effectiveSelf && techCompute);

  return (
    <div className="xy-tech-dlg-panel">
      {/* 当前关联摘要 */}
      <div className="xy-tech-dlg-summary-strip">
        <div className="min-w-0">
          {effectiveSelf ? (
            <>
              <strong className="block truncate text-sm font-semibold text-xy-text">
                已选{effectiveSelf.recordType === "case" ? "事盘" : "命盘"}：{effectiveSelf.name || "未命名"} ·{" "}
                {resolveTechniqueDisplayLabel(effectiveSelf.kind)}
              </strong>
              <div className="mt-0.5 truncate text-xs text-xy-text-secondary">
                {effectiveSelf.params?.date
                  ? `${effectiveSelf.recordType === "case" ? "起盘时间" : "公历"} ${effectiveSelf.params.date} ${effectiveSelf.params.time || ""}`
                  : "已载入当前排盘坐标"}
                {effectivePartner ? ` · 对方：${effectivePartner.name || "未命名"}` : ""}
              </div>
            </>
          ) : (
            <>
              <div className="text-sm font-semibold text-xy-text">未关联实体盘面</div>
              <div className="mt-0.5 text-xs text-xy-text-secondary">
                可直接做通用命理探讨，或在下方选择档案、临时填入生辰与起课时间。
              </div>
            </>
          )}
        </div>
        {effectiveSelf && (
          <Button type="button" variant="outline" size="xs" onClick={onReloadChart}>
            <RefreshCw className="size-3.5" aria-hidden="true" />
            <span>同步</span>
          </Button>
        )}
      </div>

      {/* 主体与合盘对象选择器 */}
      {techCompute && (
        <section className="xy-tech-dlg-block" aria-label="档案与合盘对象">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                    (item) => item.recordType !== "case" && !pairOptionIsSelf(item, effectiveSelf, currentChart),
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
              variant={quickMode === "natal" ? "secondary" : "outline"}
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
              variant={quickMode === "event" ? "secondary" : "outline"}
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
                  <Button type="button" variant="ghost" size="xs" onClick={() => techCompute.cancelSaveQuick()}>
                    取消保存
                  </Button>
                )}
                {quickSelf.recordType === "case" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={techCompute.sourcePending || quickDirty}
                    title={`选用${TIMEPOINT_BATCH_TECHNIQUES.map(originalTechniqueLabel).join("、")}；奇门需手动选择。`}
                    onClick={() =>
                      onApplyTechniques([...new Set([...selectedTechniques, ...TIMEPOINT_BATCH_TECHNIQUES])])
                    }
                  >
                    一键选用可计算式法
                  </Button>
                )}
              </>
            )}
          </div>

          {sourceLocked && (
            <p className="m-0 text-xs text-xy-text-secondary" role="status">
              当前已锁定使用当前星运盘（{effectiveSelf?.name || "当前排盘"}），暂不支持切换主体或合盘对象。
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
            <p className="m-0 text-xs text-xy-text-secondary" role="status">
              {techCompute.savingStage === "calculating"
                ? "正在计算盘面，完成后保存到本机…"
                : "正在保存到本机档案…"}
            </p>
          )}
          {techCompute.saveNotice && (
            <p className="m-0 text-xs text-xy-text-secondary" role="status">
              {techCompute.saveNotice}
            </p>
          )}
          {techCompute.sourceError && (
            <p className="m-0 text-xs text-xy-danger" role="alert">
              {techCompute.sourceError}
            </p>
          )}
          {techCompute.selfDstNotice && (
            <p className="m-0 text-xs text-xy-warning" role="status">
              {techCompute.selfDstNotice}
            </p>
          )}
          {techCompute.partnerDstNotice && (
            <p className="m-0 text-xs text-xy-warning" role="status">
              {techCompute.partnerDstNotice}
            </p>
          )}
        </section>
      )}

      {/* 重置地点 */}
      {showRelocation && techCompute && effectiveSelf && (
        <section className="xy-tech-dlg-block" aria-label="重置地点">
          <RelocationTargetInputs
            selfValue={techCompute.relocSelf}
            partnerValue={techCompute.relocPartner}
            selfOwner={techCompute.selfKey || sourceSignature(effectiveSelf)}
            partnerOwner={techCompute.partnerKey || ""}
            hasPartner={Boolean(effectivePartner)}
            disabled={techCompute.sourcePending}
            onChangeSelf={techCompute.setRelocSelf}
            onChangePartner={techCompute.setRelocPartner}
            onDirtySelf={techCompute.setRelocSelfDirty}
            onDirtyPartner={techCompute.setRelocPartnerDirty}
          />
          {techCompute.relocDirty && (
            <p className="m-0 text-xs text-xy-warning" role="status">
              重置地点修改尚未应用，请点击「应用地点」或「取消修改」。
            </p>
          )}
        </section>
      )}

      {/* 快捷盘面技法下拉菜单 */}
      {effectiveSelf && (
        <section className="xy-tech-dlg-block" aria-label="快捷技法目录">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="xy-tech-dlg-sec-title">快速按盘面类型勾选</span>
            <AiTechniqueMenu
              chart={effectiveSelf}
              disabled={Boolean(techCompute?.sourcePending)}
              selectedTechniques={selectedTechniques}
              onToggleTechnique={onToggleTechnique}
              onClearTechniques={onClearAll}
            />
          </div>
        </section>
      )}
    </div>
  );
}
