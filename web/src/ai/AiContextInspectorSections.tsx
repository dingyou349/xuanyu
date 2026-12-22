import { ChevronDown, Plus, Sparkles, UserCheck, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { AiMode, ThinkingLevel } from "../aiModelService";
import type { Chart } from "../types";
import { ASK_MODES, type AskMode } from "./AiAgentModeMenu";
import type { AiSendContextResult } from "./aiSendContext";
import {
  formatContextStatusBadge,
  type DerivedContextInspection,
} from "./contextInspectionDerivation";
import type { WenceTechniqueChipInfo, WenceTechniquePreset } from "./wenceTechniquePresets";

function formatThinkingText(level?: ThinkingLevel, label?: string): string {
  if (label) return label;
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
      return "最高";
    default:
      return "自动";
  }
}

function messageRoleTitle(role: "system" | "user" | "assistant"): string {
  if (role === "system") return "系统设定";
  if (role === "assistant") return "历史回答";
  return "提问正文";
}

export function ContextTechHubSection(props: {
  activeChart?: Chart | null;
  partnerChart?: Chart | null;
  activeProfileName?: string;
  sourceLocked: boolean;
  quickMounting: boolean;
  sourceContextEnabled: boolean;
  presets: readonly WenceTechniquePreset[];
  activePresetId: string | null;
  techniqueChips: readonly WenceTechniqueChipInfo[];
  inspectedTechKey: string | null;
  inspectedChip: WenceTechniqueChipInfo | null;
  onInspectTechKey: (key: string | null) => void;
  onQuickMountProfile?: () => void;
  onOpenSourcePicker?: () => void;
  onOpenTechniqueModal?: () => void;
  onToggleTechnique?: (key: string) => void;
  onApplyPreset?: (keys: readonly string[]) => void;
}) {
  const {
    activeChart,
    partnerChart,
    activeProfileName,
    sourceLocked,
    quickMounting,
    sourceContextEnabled,
    presets,
    activePresetId,
    techniqueChips,
    inspectedTechKey,
    inspectedChip,
    onInspectTechKey,
    onQuickMountProfile,
    onOpenSourcePicker,
    onOpenTechniqueModal,
    onToggleTechnique,
    onApplyPreset,
  } = props;

  return (
    <section
      aria-label="关联命盘与合参技法"
      className="flex flex-col gap-2.5 rounded-lg border border-xy-border bg-xy-surface p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`size-2 shrink-0 rounded-full ${
              activeChart && sourceContextEnabled ? "bg-xy-success" : "bg-xy-text-muted"
            }`}
            aria-hidden="true"
          />
          <span className="truncate text-[13px] font-semibold text-xy-text">
            {activeChart
              ? `${activeChart.name || "当前排盘"}${partnerChart ? ` × ${partnerChart.name || "对方"}` : ""}`
              : "未关联命盘（通用问答）"}
          </span>
          {activeChart?.params?.date && (
            <span className="xy-telemetry-num text-xs text-xy-text-muted">
              {activeChart.params.date}
              {activeChart.params.time ? ` ${activeChart.params.time.slice(0, 5)}` : ""}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {!activeChart && activeProfileName && !sourceLocked && onQuickMountProfile && (
            <Button
              type="button"
              variant="default"
              size="xs"
              loading={quickMounting}
              onClick={onQuickMountProfile}
            >
              <UserCheck size={13} aria-hidden="true" />
              关联「{activeProfileName}」
            </Button>
          )}
          {!sourceLocked && onOpenSourcePicker && (
            <Button type="button" variant="outline" size="xs" onClick={onOpenSourcePicker}>
              {activeChart ? "切换案例" : "选择案例"}
            </Button>
          )}
        </div>
      </div>

      {onApplyPreset && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="场景技法组合">
          <span className="text-xs text-xy-text-muted">组合预设</span>
          {presets.map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <Button
                key={preset.id}
                type="button"
                variant={active ? "secondary" : "outline"}
                size="xs"
                aria-pressed={active}
                title={preset.description}
                onClick={() => onApplyPreset(preset.keys)}
              >
                <Sparkles size={12} aria-hidden="true" />
                {preset.label}
              </Button>
            );
          })}
        </div>
      )}

      {techniqueChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="已选技法状态">
          {techniqueChips.map((chip) => {
            const picked = inspectedTechKey === chip.key;
            const statusMark =
              chip.status === "ready"
                ? "✓"
                : chip.status === "loading"
                  ? "…"
                  : chip.status === "missing"
                    ? "⚠"
                    : "·";
            return (
              <div
                key={chip.key}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs ${
                  picked
                    ? "border-xy-accent bg-xy-accent-soft text-xy-accent"
                    : "border-xy-border bg-xy-surface-sunken text-xy-text-secondary"
                }`}
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="inline-flex h-auto cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-inherit"
                  onClick={() => onInspectTechKey(picked ? null : chip.key)}
                  title="点击查看该技法附带内容摘录"
                >
                  <span className="font-medium text-xy-text">{chip.label}</span>
                  <span className="xy-telemetry-num text-[11px] text-xy-text-muted">
                    {statusMark} {chip.chars > 0 ? `${chip.chars}字` : ""}
                  </span>
                </Button>
                {onToggleTechnique && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="inline-flex size-4 cursor-pointer items-center justify-center rounded-sm border-0 bg-transparent p-0 text-xy-text-muted hover:bg-xy-surface hover:text-xy-text"
                    aria-label={`移除 ${chip.label}`}
                    onClick={() => onToggleTechnique(chip.key)}
                  >
                    <X size={11} aria-hidden="true" />
                  </Button>
                )}
              </div>
            );
          })}
          {onOpenTechniqueModal && (
            <Button type="button" variant="ghost" size="xs" onClick={onOpenTechniqueModal}>
              <Plus size={12} aria-hidden="true" />
              更多技法
            </Button>
          )}
        </div>
      )}

      {inspectedChip && (
        <div className="rounded-md border border-xy-border bg-xy-surface-sunken p-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-xy-text">
              {inspectedChip.label} · {inspectedChip.categoryLabel}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="h-auto cursor-pointer border-0 bg-transparent p-0 text-xs text-xy-text-muted hover:text-xy-text"
              onClick={() => onInspectTechKey(null)}
            >
              收起
            </Button>
          </div>
          {inspectedChip.snippet ? (
            <pre className="m-0 max-h-40 overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-xy-text-secondary">
              {inspectedChip.snippet}
              {inspectedChip.chars > inspectedChip.snippet.length ? "…" : ""}
            </pre>
          ) : (
            <p className="m-0 text-xs text-xy-text-muted">
              {inspectedChip.status === "loading" ? "正在后台推算该技法数据…" : "当前盘面暂未生成该技法文本。"}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export function ContextLedgerSection({
  context,
  inspection,
}: {
  context: AiSendContextResult | null;
  inspection: DerivedContextInspection;
}) {
  return (
    <section aria-label="本轮发送清单" className="flex flex-col gap-2">
      <div className="flex items-center justify-between border-b border-xy-hairline pb-1.5">
        <h3 className="m-0 font-serif text-sm font-semibold text-xy-text">本轮发送清单</h3>
        {context && (
          <span className="xy-telemetry-num text-xs text-xy-text-muted">
            基础设定 {context.systemChars.toLocaleString()} 字 · 合计 {context.totalChars.toLocaleString()} 字
          </span>
        )}
      </div>

      <div className="divide-y divide-xy-hairline rounded-lg border border-xy-border bg-xy-surface">
        {inspection.rows.map((row) => {
          const badge = formatContextStatusBadge(row.status);
          const isTechParent = row.id === "layer:technique-aggregate";
          const isMaterials = row.id === "layer:materials";
          return (
            <div key={row.id} className="flex flex-col gap-1.5 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="text-[13px] font-medium text-xy-text">{row.title}</span>
                  <Badge variant={badge.variant} size="xs">
                    {badge.label}
                  </Badge>
                </div>
                <span className="xy-telemetry-num text-xs text-xy-text-secondary">
                  {row.sentChars.toLocaleString()}
                  {row.rawChars > row.sentChars ? ` / ${row.rawChars.toLocaleString()}` : ""} 字
                </span>
              </div>
              {row.detail && (
                <p className="m-0 text-xs leading-relaxed text-xy-text-muted">{row.detail}</p>
              )}

              {isTechParent && inspection.techniqueDetails.length > 0 && (
                <div className="mt-1 flex flex-col gap-1 rounded-md border border-xy-hairline bg-xy-surface-sunken px-2.5 py-2">
                  {inspection.techniqueDetails.map((tech) => {
                    const tBadge = formatContextStatusBadge(tech.status);
                    return (
                      <div
                        key={tech.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <span className="flex items-center gap-1.5 text-xy-text-secondary">
                          <span>{tech.title}</span>
                          <Badge variant={tBadge.variant} size="xs">
                            {tBadge.label}
                          </Badge>
                        </span>
                        <span className="xy-telemetry-num text-xy-text-muted">
                          {tech.sentChars.toLocaleString()}
                          {tech.rawChars > tech.sentChars ? ` / ${tech.rawChars.toLocaleString()}` : ""} 字
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {isMaterials && context?.material.items.length ? (
                <div className="mt-1 flex flex-col gap-1 rounded-md border border-xy-hairline bg-xy-surface-sunken px-2.5 py-2">
                  {context.material.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <span className="truncate text-xy-text-secondary">
                        {item.name}
                        {item.truncated ? "（已截断）" : ""}
                      </span>
                      <span className="xy-telemetry-num text-xy-text-muted">
                        {item.injectedChars.toLocaleString()} / {item.rawChars.toLocaleString()} 字
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function ContextModelSettingsSection(props: {
  modelLabel?: string;
  aiMode?: AiMode;
  askMode?: AskMode;
  temperature?: number | null;
  topP?: number | null;
  thinkingLevel?: ThinkingLevel;
  thinkingLabel?: string;
}) {
  return (
    <section
      aria-label="使用模型与生成设置"
      className="flex flex-col gap-2 rounded-lg border border-xy-border bg-xy-surface p-3"
    >
      <h3 className="m-0 border-b border-xy-hairline pb-1.5 font-serif text-sm font-semibold text-xy-text">
        使用模型与生成设置
      </h3>
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 text-xs max-md:grid-cols-1">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-xy-text-muted">模型与来源</dt>
          <dd className="m-0 font-medium text-xy-text">
            {props.modelLabel || "默认模型"}
            {props.aiMode ? `（${props.aiMode === "server" ? "云端模型" : "自定义模型"}）` : ""}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-xy-text-muted">提问模式</dt>
          <dd className="m-0 text-xy-text">{props.askMode ? ASK_MODES[props.askMode] : "普通对话"}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-xy-text-muted">回答风格参数</dt>
          <dd className="xy-telemetry-num m-0 text-xy-text">
            温度 {props.temperature !== null && props.temperature !== undefined ? props.temperature : "自动"} · 选词集中度{" "}
            {props.topP !== null && props.topP !== undefined ? props.topP : "自动"}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-xy-text-muted">思考深度</dt>
          <dd className="m-0 text-xy-text">{formatThinkingText(props.thinkingLevel, props.thinkingLabel)}</dd>
        </div>
      </dl>
    </section>
  );
}

export function ContextRawMessagesSection({
  context,
  open,
  onOpenChange,
}: {
  context: AiSendContextResult;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Collapsible open={open} onOpenChange={onOpenChange}>
      <div className="rounded-lg border border-xy-border bg-xy-surface">
        <CollapsibleTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="flex h-auto w-full cursor-pointer items-center justify-between gap-2 rounded-lg border-0 bg-transparent px-3 py-2.5 text-left text-[13px] font-medium text-xy-text hover:bg-xy-surface-sunken"
            />
          }
        >
          <span>
            查看最终完整发送原文
            <span className="xy-telemetry-num ml-2 text-xs font-normal text-xy-text-muted">
              共 {context.messages.length} 段 · {context.totalChars.toLocaleString()} 字
            </span>
          </span>
          <ChevronDown
            size={15}
            aria-hidden="true"
            className={`text-xy-text-muted transition-[transform] duration-(--xy-fast) ${
              open ? "rotate-180" : ""
            }`}
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="border-t border-xy-hairline p-3">
          <div className="flex flex-col gap-3">
            {context.messages.map((msg, idx) => (
              <div
                key={`${msg.role}-${idx}`}
                className="rounded-md border border-xy-hairline bg-xy-surface-sunken p-2.5"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-xy-text">
                    {idx + 1}. {messageRoleTitle(msg.role)}
                  </span>
                  <span className="xy-telemetry-num text-xy-text-muted">
                    {msg.content.length.toLocaleString()} 字
                  </span>
                </div>
                <pre className="m-0 max-h-60 overflow-auto whitespace-pre-wrap break-words font-mono text-[11.5px] leading-relaxed text-xy-text-secondary">
                  {msg.content || "（空）"}
                </pre>
              </div>
            ))}
          </div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  );
}
