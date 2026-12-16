import { RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ChatMessageModelInfo } from "../aiModelService";
import { ASK_MODES, type AskMode } from "./AiAgentModeMenu";
import { formatContextStatusBadge } from "./AiContextInspectorDrawer";
import { dispatchOracleProject } from "./oracleBridge";
import {
  resolveTechniqueRoute,
  type TurnProvenanceRecord,
} from "./provenanceContracts";
import { readProvenanceEntries } from "./provenanceStore";
import type { TurnEvidenceEntry } from "./turnEvidence";

export interface AiTurnProvenanceCardProps {
  provenance: TurnProvenanceRecord;
  evidenceOwner?: string;
  modelInfo?: ChatMessageModelInfo;
  open: boolean;
  onReopenChart?: (provenance: TurnProvenanceRecord) => void;
  onSelectEvidence?: (entry: TurnEvidenceEntry, trigger: HTMLElement) => void;
}

function formatCoords(lat?: number, lon?: number): string {
  if (typeof lat !== "number" || typeof lon !== "number" || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return "";
  }
  const ns = lat >= 0 ? "N" : "S";
  const ew = lon >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(2)}°${ns} ${Math.abs(lon).toFixed(2)}°${ew}`;
}

function formatThinking(level?: string): string {
  switch (level) {
    case "off":
      return "关闭";
    case "low":
      return "低";
    case "medium":
      return "中";
    case "high":
      return "高";
    case "xhigh":
      return "极高";
    case "max":
      return "最大";
    default:
      return "默认";
  }
}

function formatAskMode(mode?: string): string {
  if (!mode) return "";
  if (mode in ASK_MODES) return ASK_MODES[mode as AskMode];
  return "普通对话";
}

/**
 * 历史回答单轮「本轮解读依据」折叠详单卡。
 * 在每条 AI 回答头部点击微章平滑展开，核查当时注入的命盘前提、
 * 技法就绪/裁剪明细、辅助上下文与模型采样参数。
 */
export function AiTurnProvenanceCard({
  provenance,
  evidenceOwner = "guest",
  modelInfo,
  open,
  onReopenChart,
  onSelectEvidence,
}: AiTurnProvenanceCardProps) {
  const premise = provenance.chartPremise;
  const techLayers = provenance.layers.filter((layer) => layer.kind === "technique");
  const auxLayers = provenance.layers.filter(
    (layer) =>
      layer.kind !== "technique" &&
      (layer.sentChars > 0 || layer.rawChars > 0 || layer.status === "clipped"),
  );
  const missingList = provenance.missingTechniques ?? [];

  const coordsText = formatCoords(premise?.latitude, premise?.longitude);
  const premiseKindLabel = premise?.kind
    ? resolveTechniqueRoute(premise.kind)?.label || premise.kind
    : "";

  const handleReopen = () => {
    if (onReopenChart) {
      onReopenChart(provenance);
      return;
    }
    if (premise?.kind) {
      const route = resolveTechniqueRoute(premise.kind);
      dispatchOracleProject({
        kind: route?.kind || premise.kind,
        menu: route?.menu,
        subtab: route?.subtab,
        label: premise.subjectName || premiseKindLabel,
        subjectSnapshot: premise,
      });
    }
  };

  const handleEvidenceClick = async (
    item: NonNullable<TurnProvenanceRecord["evidenceSummary"]>[number],
    trigger: HTMLElement,
  ) => {
    if (!onSelectEvidence) return;
    const entries = await readProvenanceEntries(evidenceOwner, provenance.evidenceBundleId).catch(() => []);
    const matched = entries.find((entry) => entry.id === item.id || entry.shortCode === item.shortCode);
    if (matched) {
      onSelectEvidence(
        {
          id: matched.id,
          kind: matched.kind,
          label: matched.label,
          text: matched.text,
          fullText: matched.fullText,
          selectedExcerpt: matched.selectedExcerpt,
          shortCode: matched.shortCode,
          anchor: matched.anchor,
          techniqueKey: matched.techniqueKey,
          toolName: matched.toolName,
          rawChars: matched.rawChars,
        },
        trigger,
      );
      return;
    }
    onSelectEvidence(
      {
        id: item.id,
        shortCode: item.shortCode,
        kind: item.kind,
        label: item.label,
        text: item.label,
        selectedExcerpt: false,
        anchor: item.anchor,
      },
      trigger,
    );
  };

  return (
    <div
      className={`grid transition-[grid-template-rows,opacity] duration-(--xy-duration-normal) ease-(--xy-ease-spring) motion-reduce:transition-none ${
        open ? "grid-rows-[1fr] opacity-100" : "pointer-events-none grid-rows-[0fr] opacity-0"
      }`}
      data-open={open ? "true" : "false"}
      aria-hidden={!open}
      inert={!open}
    >
      <div className="min-h-0 overflow-hidden">
        <section
          aria-label="本轮解读依据"
          className="mb-2.5 flex flex-col gap-2.5 rounded-lg border border-xy-border bg-xy-surface p-3 text-xs text-xy-text-secondary"
        >
          {/* 1. 命盘前提 */}
          {premise && (
            <div className="flex flex-col gap-1.5 border-b border-xy-hairline pb-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-xy-text">命盘前提</span>
                  {premise.subjectName && (
                    <Badge variant="default" size="xs">
                      {premise.subjectName}
                    </Badge>
                  )}
                  {premise.recordType && (
                    <Badge variant="secondary" size="xs">
                      {premise.recordType === "case" ? "事盘" : "命盘"}
                    </Badge>
                  )}
                  {premiseKindLabel && (
                    <span className="text-xy-text-muted">{premiseKindLabel}</span>
                  )}
                  {premise.partnerName && (
                    <Badge variant="outline" size="xs">
                      合盘对方 · {premise.partnerName}
                    </Badge>
                  )}
                </div>
                {(onReopenChart || premise.kind) && (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={handleReopen}
                  >
                    <RotateCcw size={12} aria-hidden="true" />
                    重开当时盘面
                  </Button>
                )}
              </div>
              <div className="xy-telemetry-num flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-xy-text-muted">
                {(premise.date || premise.time) && (
                  <span>{[premise.date, premise.time].filter(Boolean).join(" ")}</span>
                )}
                {premise.place && <span>{premise.place}</span>}
                {coordsText && <span>{coordsText}</span>}
                {premise.zone && <span>时区 {premise.zone}</span>}
                {premise.houseSystem && <span>分宫制 {premise.houseSystem}</span>}
                {premise.zodiac && <span>黄道 {premise.zodiac}</span>}
                {premise.annualYear && <span>流年 {premise.annualYear}</span>}
              </div>
            </div>
          )}

          {/* 2. 实算技法就绪/裁剪明细 */}
          {(techLayers.length > 0 || provenance.mountedTechniques.length > 0 || missingList.length > 0) && (
            <div className="flex flex-col gap-1.5 border-b border-xy-hairline pb-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-xy-text">实算技法明细</span>
                <span className="xy-telemetry-num text-[11px] text-xy-text-muted">
                  共 {provenance.mountedTechniques.length} 项
                  {missingList.length > 0 ? ` · 缺失 ${missingList.length}` : ""}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {techLayers.length > 0
                  ? techLayers.map((layer) => {
                      const badge = formatContextStatusBadge(layer.status);
                      return (
                        <span
                          key={layer.id}
                          className="inline-flex items-center gap-1.5 rounded-md border border-xy-hairline bg-xy-surface-sunken px-2 py-1"
                        >
                          <span className="font-medium text-xy-text">{layer.title}</span>
                          <Badge variant={badge.variant} size="xs">
                            {badge.label}
                          </Badge>
                          <span className="xy-telemetry-num text-[11px] text-xy-text-muted">
                            {layer.sentChars}
                            {layer.rawChars > layer.sentChars ? `/${layer.rawChars}` : ""}字
                          </span>
                        </span>
                      );
                    })
                  : provenance.mountedTechniques.map((key) => {
                      const route = resolveTechniqueRoute(key);
                      return (
                        <Badge key={key} variant="secondary" size="xs">
                          {route?.label || key} · 已附带
                        </Badge>
                      );
                    })}
                {missingList.map((missing) => {
                  const route = resolveTechniqueRoute(missing);
                  return (
                    <Badge key={`missing-${missing}`} variant="warning" size="xs">
                      {route?.label || missing} · 缺失
                    </Badge>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. 补充资料与使用设置 */}
          <div className="grid grid-cols-2 gap-3 max-md:grid-cols-1">
            <div className="flex flex-col gap-1">
              <span className="font-semibold text-xy-text">补充资料</span>
              <div className="flex flex-wrap gap-1 text-[11.5px] text-xy-text-muted">
                {provenance.materialNames && provenance.materialNames.length > 0 && (
                  <span>资料 {provenance.materialNames.length} 份（{provenance.materialNames.join("、")}）</span>
                )}
                {provenance.flags?.hasSubjectFacts && <span>· 命主实况</span>}
                {provenance.flags?.hasMemory && <span>· 本机记忆</span>}
                {provenance.flags?.hasPersonalStyle && <span>· 个人口径</span>}
                {provenance.flags?.templateName && <span>· 模版 {provenance.flags.templateName}</span>}
                {provenance.historyWindow && (
                  <span className="xy-telemetry-num">
                    · 历史 {provenance.historyWindow.count} 条（{provenance.historyWindow.chars} 字
                    {provenance.historyWindow.droppedCount
                      ? `，裁剪 ${provenance.historyWindow.droppedCount} 条`
                      : ""}
                    {provenance.historyWindow.hasSummary ? "，含摘要" : ""}）
                  </span>
                )}
                {auxLayers.length === 0 &&
                  !provenance.materialNames?.length &&
                  !provenance.historyWindow && <span>未附带额外资料</span>}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-semibold text-xy-text">使用模型与设置</span>
              <div className="xy-telemetry-num flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11.5px] text-xy-text-muted">
                {modelInfo?.model && <span>{modelInfo.model}</span>}
                {provenance.flags?.askMode && <span>模式 {formatAskMode(provenance.flags.askMode)}</span>}
                <span>
                  温度{" "}
                  {provenance.sampling?.temperature !== null &&
                  provenance.sampling?.temperature !== undefined
                    ? provenance.sampling.temperature
                    : "自动"}
                </span>
                {provenance.sampling?.topP !== null && provenance.sampling?.topP !== undefined && (
                  <span>选词集中度 {provenance.sampling.topP}</span>
                )}
                <span>思考 {formatThinking(provenance.sampling?.thinkingLevel)}</span>
                {provenance.totalSentChars !== undefined && (
                  <span>总发送 {provenance.totalSentChars.toLocaleString()} 字</span>
                )}
              </div>
            </div>
          </div>

          {/* 4. 依据短码速览 */}
          {provenance.evidenceSummary && provenance.evidenceSummary.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-xy-hairline pt-2">
              <span className="text-[11px] text-xy-text-muted">本轮依据</span>
              {provenance.evidenceSummary.map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="xy-ai-evidence-chip xy-telemetry-num inline-flex h-auto cursor-pointer items-center gap-1 rounded-sm border border-xy-border bg-xy-surface-sunken px-1.5 py-0.5 text-[11px] text-xy-text-secondary max-md:min-h-(--xy-touch) max-md:px-3 pointer-coarse:min-h-(--xy-touch) pointer-coarse:px-3 hover:border-xy-accent hover:text-xy-accent"
                  onClick={(event) => {
                    void handleEvidenceClick(item, event.currentTarget);
                  }}
                >
                  <span className="font-semibold text-xy-accent">[{item.shortCode}]</span>
                  <span className="max-w-36 truncate">{item.label}</span>
                </Button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
