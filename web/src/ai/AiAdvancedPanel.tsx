import { FieldRow } from "@/components/shared/FieldLayout";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { Button as ShadcnButton } from "@/components/ui/button";
import type { ReactNode } from "react";
import {
  AI_WORKSPACE_LIMITS,
  DEFAULT_ADVANCED_SETTINGS,
  type AiAdvancedSettings,
} from "./aiWorkspaceStore";

export interface AiAdvancedPanelProps {
  settings: AiAdvancedSettings;
  onChangeSettings: (next: AiAdvancedSettings) => void;
  personalStyle?: ReactNode;
}

/** 本版未提供的能力（需原生 runtime / 后端调度；参考工程有、本仓无）。只作说明，不给假开关。 */
const UNSUPPORTED_CAPABILITIES: Array<{ key: string; label: string; note: string }> = [
  { key: "agent", label: "Agent 编排", note: "需要原生 Agent runtime / 后端调度" },
  { key: "automation", label: "事件触发自动化", note: "本机定时任务已在任务中心；事件触发和后台调度尚未接入" },
  { key: "websearch", label: "WebSearch 联网检索", note: "需要后端搜索代理与联网授权" },
  { key: "external-agent", label: "ExternalAgent 外部代理", note: "需要后端代理注册与凭据托管" },
  { key: "servers", label: "内置 MCP 客户端", note: "外部 MCP 服务可独立连接；对话内客户端尚未接入" },
  { key: "action-ledger", label: "对话内行动账本", note: "外部提案的审批、操作记录与撤销可在任务中心查看；对话内工具账本尚未接入" },
  { key: "agent-ability", label: "AgentAbility 能力授权", note: "需要原生能力清单与授权中心" },
];

export function AiAdvancedPanel({ settings, onChangeSettings, personalStyle }: AiAdvancedPanelProps) {
  function update(patch: Partial<AiAdvancedSettings>) {
    onChangeSettings({ ...settings, ...patch });
  }

  function updateNumber(
    key: "materialBudgetChars" | "maxMaterialsPerSend" | "historyMessageLimit" | "historyMinKeep" | "historyMaxKeep",
    raw: string,
  ) {
    if (!raw.trim()) return;
    const value = Number(raw);
    if (!Number.isFinite(value)) return;
    update({ [key]: Math.floor(value) } as Partial<AiAdvancedSettings>);
  }

  function clampNumber(
    key: "materialBudgetChars" | "maxMaterialsPerSend" | "historyMessageLimit",
    min: number,
    max: number,
  ) {
    const current = Number(settings[key]);
    const next = Number.isFinite(current) ? Math.min(max, Math.max(min, Math.floor(current))) : min;
    if (next !== current) update({ [key]: next } as Partial<AiAdvancedSettings>);
  }

  function updateSampling(key: "temperature" | "topP", raw: string, max: number) {
    if (raw === "") { update({ [key]: null }); return; }
    const value = Number(raw);
    if (Number.isFinite(value) && value >= 0 && value <= max) update({ [key]: value });
  }
  function updatePenalty(key: "frequencyPenalty" | "presencePenalty", raw: string) {
    if (raw === "") { update({ [key]: null }); return; }
    const value = Number(raw);
    if (Number.isFinite(value) && value >= -2 && value <= 2) update({ [key]: value });
  }

  return (
    <section className="ai-workspace-panel" aria-label="进阶设置">
      <div className="ai-workspace-panel-head">
        <div>
          <h2 className="ai-workspace-title">进阶</h2>
          <p className="ai-workspace-subtitle">
            这里只放已经接入流式发送链路的真实设置；本版未提供的能力不提供可点击开关。
          </p>
        </div>
        <span className="ai-workspace-badge local">仅本机</span>
      </div>

      <div className="ai-workspace-notice">
        设置立即生效并保存在本机 localStorage。当前发送账：
        资料注入 {settings.materialInjectionEnabled ? "开" : "关"}，预算{" "}
        {settings.materialBudgetChars} 字，每轮最多 {settings.maxMaterialsPerSend} 份；
        历史 {settings.historyMode === "fixed" ? `${settings.historyMessageLimit} 条（含本轮）` : settings.historyMode === "window" ? "按预算窗口" : "不裁剪"}；命盘 / 技法上下文{" "}
        {settings.sourceContextInjectionEnabled ? "开" : "关"}。
      </div>

      <SharedCard as="div" size="sm" className={`${INFO_CARD} ai-workspace-card`}>
        <SharedSectionHeader title={<>只读工具</>} titleAs="h3" titleClassName="ai-workspace-folder-heading" />
        <label className="ai-workspace-switch-row">
          <Checkbox aria-label="发送工具结果前确认" checked={settings.reviewToolResults}
            onCheckedChange={checked => update({ reviewToolResults: checked })} />
          <span>发送工具结果前确认
            <small>默认按当前工具范围自动发送。开启后可逐项查看准备好的内容并决定是否发送。</small>
          </span>
        </label>
        <label className="ai-workspace-switch-row">
          <Checkbox aria-label="AI 只读计划" checked={settings.readOnlyPlanEnabled}
            onCheckedChange={checked => update({ readOnlyPlanEnabled: checked })} />
          <span>允许 /plan 生成只读计划及 /tools 逐轮读取数据
            <small>/plan 在执行前展示计划和数据。/tools 按上方设置发送只读结果。</small>
          </span>
        </label>
      </SharedCard>

      <SharedCard as="div" size="sm" className={`${INFO_CARD} ai-workspace-card`}>
        <SharedSectionHeader title={<>对话采样参数</>} titleAs="h3" titleClassName="ai-workspace-folder-heading" />
        <FieldRow wrapControl density="compact" className="ai-workspace-field ai-workspace-field-narrow" label={<>思考档</>} hint={<> 自定义接口的 OpenAI o 系及 GPT-5 以上模型适用；超过已知支持范围时会降档，发送预览显示实际档位。其他模型与服务端模式不发送此设置。接口默认不表示关闭模型思考。 </>}><ShadcnNativeSelect  className="ai-workspace-input" aria-label="思考档" value={settings.thinkingLevel}
            onChange={event => update({ thinkingLevel: event.target.value as AiAdvancedSettings["thinkingLevel"] })}>
            <option value="default">接口默认</option>
            <option value="low">低</option><option value="medium">中</option><option value="high">高</option>
            <option value="xhigh">极高</option><option value="max">最大</option>
          </ShadcnNativeSelect></FieldRow>
        <div className="ai-workspace-field-row">
          <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>温度 temperature</>}><ShadcnInput  type="number" className="ai-workspace-input" aria-label="对话温度" min={0} max={2} step={0.1}
              placeholder="默认" value={settings.temperature ?? ""} onChange={event => updateSampling("temperature", event.target.value, 2)} /></FieldRow>
          <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>top_p</>}><ShadcnInput  type="number" className="ai-workspace-input" aria-label="对话 top_p" min={0} max={1} step={0.05}
              placeholder="默认" value={settings.topP ?? ""} onChange={event => updateSampling("topP", event.target.value, 1)} /></FieldRow>
        </div>
        <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>停止序列（每行一个，最多四个）</>}><ShadcnTextarea  className="ai-workspace-input" aria-label="停止序列" rows={2} maxLength={400} value={settings.stopSequences}
            onChange={event => update({ stopSequences: event.target.value })} /></FieldRow>
        <div className="ai-workspace-field-row">
          <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>频率惩罚</>}><ShadcnInput  type="number" className="ai-workspace-input" aria-label="频率惩罚" min={-2} max={2} step={0.1} placeholder="默认"
              value={settings.frequencyPenalty ?? ""} onChange={event => updatePenalty("frequencyPenalty", event.target.value)} /></FieldRow>
          <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>存在惩罚</>}><ShadcnInput  type="number" className="ai-workspace-input" aria-label="存在惩罚" min={-2} max={2} step={0.1} placeholder="默认"
              value={settings.presencePenalty ?? ""} onChange={event => updatePenalty("presencePenalty", event.target.value)} /></FieldRow>
        </div>
        <label className="ai-workspace-switch-row"><Checkbox checked={settings.jsonOutput} onCheckedChange={checked => update({ jsonOutput: checked })} />
          <span>JSON 输出模式</span>
        </label>
        <p className="ai-workspace-field-hint">仅用于大模型对话；留空时服务端采用模型默认值，自定义接口的温度沿用接口设置。OpenAI 推理模型不发送温度与 top_p。</p>
        <p className="ai-workspace-field-hint">停止序列可用于自定义 OpenAI 兼容、Anthropic 和 Gemini 接口，o3 和 o4-mini 除外；频率与存在惩罚仅用于 OpenAI 兼容接口，JSON 模式用于 OpenAI 兼容与 Gemini。服务端与本机模式不使用这些设置。请确认模型支持所选参数，并在问题中明确要求 JSON。</p>
      </SharedCard>

      <SharedCard as="div" size="sm" className={`${INFO_CARD} ai-workspace-card`}>
        <SharedSectionHeader title={<>本机资料注入</>} titleAs="h3" titleClassName="ai-workspace-folder-heading" />
        <label className="ai-workspace-switch-row">
          <Checkbox
            aria-label="本机资料注入"
            checked={settings.materialInjectionEnabled}
            onCheckedChange={(checked) => update({ materialInjectionEnabled: checked })}
          />
          <span>
            允许启用的本机资料进入流式对话上下文
            <small>关闭后，资料页的勾选状态会保留，但本轮不会发送任何资料。</small>
          </span>
        </label>
        <div className="ai-workspace-field-row">
          <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>本机资料字符预算</>} hint={<> 
              {AI_WORKSPACE_LIMITS.materialBudgetChars.min}–
              {AI_WORKSPACE_LIMITS.materialBudgetChars.max} 字；超预算会按顺序截断并显示在发送预览。
             </>}><ShadcnInput 
              type="number"
              className="ai-workspace-input"
              aria-label="本机资料字符预算"
              min={AI_WORKSPACE_LIMITS.materialBudgetChars.min}
              max={AI_WORKSPACE_LIMITS.materialBudgetChars.max}
              step={100}
              value={settings.materialBudgetChars}
              onChange={(event) => updateNumber("materialBudgetChars", event.target.value)}
              onBlur={() =>
                clampNumber(
                  "materialBudgetChars",
                  AI_WORKSPACE_LIMITS.materialBudgetChars.min,
                  AI_WORKSPACE_LIMITS.materialBudgetChars.max,
                )
              }
            /></FieldRow>
          <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>每轮最多注入资料数</>} hint={<> 
              超出份数的资料不会被注入，预览会显示跳过数量。
             </>}><ShadcnInput 
              type="number"
              className="ai-workspace-input"
              aria-label="每轮最多注入资料数"
              min={AI_WORKSPACE_LIMITS.maxMaterialsPerSend.min}
              max={AI_WORKSPACE_LIMITS.maxMaterialsPerSend.max}
              step={1}
              value={settings.maxMaterialsPerSend}
              onChange={(event) => updateNumber("maxMaterialsPerSend", event.target.value)}
              onBlur={() =>
                clampNumber(
                  "maxMaterialsPerSend",
                  AI_WORKSPACE_LIMITS.maxMaterialsPerSend.min,
                  AI_WORKSPACE_LIMITS.maxMaterialsPerSend.max,
                )
              }
            /></FieldRow>
        </div>
      </SharedCard>

      <SharedCard as="div" size="sm" className={`${INFO_CARD} ai-workspace-card`}>
        <SharedSectionHeader title={<>命盘上下文与对话历史</>} titleAs="h3" titleClassName="ai-workspace-folder-heading" />
        <label className="ai-workspace-switch-row">
          <Checkbox
            aria-label="命盘技法上下文注入"
            checked={settings.sourceContextInjectionEnabled}
            onCheckedChange={(checked) =>
              update({ sourceContextInjectionEnabled: checked })
            }
          />
          <span>
            把当前命盘 / 技法底稿写入 system prompt
            <small>关闭后，本轮不发送命盘事实；模版里的 {"{{source_context}}"} 也会为空。</small>
          </span>
        </label>
        <FieldRow wrapControl density="compact" className="ai-workspace-field ai-workspace-field-narrow" label={<>命盘技法字符预算（留空自动）</>} hint={<> 自动按模型窗口估算；未知模型使用 24000 字。预算包括基础系统提示与命盘内容，资料、模版和对话历史另计。超限时发送前预览会标出裁剪和未纳入的技法。 </>}><ShadcnInput  type="number" className="ai-workspace-input" aria-label="命盘技法字符预算"
            min={AI_WORKSPACE_LIMITS.mountBudgetChars.min} max={AI_WORKSPACE_LIMITS.mountBudgetChars.max} step={1000}
            value={settings.mountBudgetChars ?? ''} placeholder="自动"
            onChange={event => {
              const value = event.target.value;
              if (value === '') update({ mountBudgetChars: null });
              else if (Number.isFinite(Number(value))) update({ mountBudgetChars: Math.floor(Number(value)) });
            }}
            onBlur={() => {
              if (settings.mountBudgetChars != null) update({ mountBudgetChars: Math.min(AI_WORKSPACE_LIMITS.mountBudgetChars.max,
                Math.max(AI_WORKSPACE_LIMITS.mountBudgetChars.min, Math.floor(settings.mountBudgetChars))) });
            }} /></FieldRow>
        <FieldRow wrapControl density="compact" className="ai-workspace-field ai-workspace-field-narrow" label={<>对话历史策略</>} hint={<> 原有固定条数设置保持不变；所选策略同时用于发送和模版变量。 </>}><ShadcnNativeSelect  className="ai-workspace-input" aria-label="对话历史策略" value={settings.historyMode}
            onChange={event => update({ historyMode: event.target.value as AiAdvancedSettings["historyMode"] })}>
            <option value="fixed">固定条数</option>
            <option value="window">按模型预算裁剪</option>
            <option value="all">不裁剪</option>
          </ShadcnNativeSelect></FieldRow>
        {settings.historyMode === "fixed" && <FieldRow wrapControl density="compact" className="ai-workspace-field ai-workspace-field-narrow" label={<>携带历史消息条数（含本轮问题）</>} hint={<> 
            例如 8 表示 system + 最近 7 条历史 + 本轮问题。模版的{" "}
            {"{{conversation_history}}"} 使用同一窗口。
           </>}><ShadcnInput 
            type="number"
            className="ai-workspace-input"
            aria-label="携带历史消息条数"
            min={AI_WORKSPACE_LIMITS.historyMessageLimit.min}
            max={AI_WORKSPACE_LIMITS.historyMessageLimit.max}
            step={1}
            value={settings.historyMessageLimit}
            onChange={(event) => updateNumber("historyMessageLimit", event.target.value)}
            onBlur={() =>
              clampNumber(
                "historyMessageLimit",
                AI_WORKSPACE_LIMITS.historyMessageLimit.min,
                AI_WORKSPACE_LIMITS.historyMessageLimit.max,
              )
            }
          /></FieldRow>}
        {settings.historyMode === "window" && <FieldRow wrapControl density="compact" className="ai-workspace-field ai-workspace-field-narrow" label={<>历史预算（估算 token，留空自动）</>} hint={<> 自动按已知模型窗口估算；未知模型使用 6000。仅计算对话历史和本轮问题，不含系统提示与资料。过长时可能超过预算；裁剪后尽量从提问开始。 </>}><ShadcnInput  type="number" className="ai-workspace-input" aria-label="历史预算"
            min={AI_WORKSPACE_LIMITS.historyTokenBudget.min} max={AI_WORKSPACE_LIMITS.historyTokenBudget.max} step={100}
            value={settings.historyTokenBudget ?? ""} placeholder="自动"
            onChange={event => {
              const value = event.target.value;
              if (value === "") update({ historyTokenBudget: null });
              else if (Number.isFinite(Number(value))) update({ historyTokenBudget: Math.floor(Number(value)) });
            }}
            onBlur={() => {
              if (settings.historyTokenBudget !== null) update({ historyTokenBudget: Math.min(AI_WORKSPACE_LIMITS.historyTokenBudget.max,
                Math.max(AI_WORKSPACE_LIMITS.historyTokenBudget.min, Math.floor(settings.historyTokenBudget))) });
            }} /></FieldRow>}
        {settings.historyMode === "window" && <div className="ai-workspace-field-row">
          <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>最少保留消息数（含本轮）</>} hint={<> 即使超过预算也尽量保留；对齐问答时可能少于此数。 </>}><ShadcnInput  type="number" className="ai-workspace-input" aria-label="最少保留消息数" min={0} max={200} step={1}
              value={settings.historyMinKeep} onChange={event => updateNumber("historyMinKeep", event.target.value)}
              onBlur={() => { const min = Math.min(200, Math.max(0, settings.historyMinKeep));
                update({ historyMinKeep: min, historyMaxKeep: Math.max(min, Math.min(400, Math.max(1, settings.historyMaxKeep))) }); }} /></FieldRow>
          <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>最多保留消息数（含本轮）</>} hint={<> 不能小于最少保留数；本轮问题始终发送。 </>}><ShadcnInput  type="number" className="ai-workspace-input" aria-label="最多保留消息数" min={1} max={400} step={1}
              value={settings.historyMaxKeep} onChange={event => updateNumber("historyMaxKeep", event.target.value)}
              onBlur={() => { const min = Math.min(200, Math.max(0, settings.historyMinKeep));
                update({ historyMinKeep: min, historyMaxKeep: Math.max(min, Math.min(400, Math.max(1, settings.historyMaxKeep))) }); }} /></FieldRow>
        </div>}
        {settings.historyMode === "all" && <p className="ai-workspace-field-hint">全部历史将随请求发送；长对话可能超过模型窗口并增加费用。</p>}
        <FieldRow wrapControl density="compact" className="ai-workspace-field ai-workspace-field-narrow" label={<>压缩提醒阈值（估算 token）</>} hint={<> 保留历史达到阈值时提示；不会自动调用模型或压缩。 </>}><ShadcnInput  type="number" className="ai-workspace-input" aria-label="压缩提醒阈值" min={2000} max={400000} step={1000}
            placeholder="不提醒" value={settings.compactReminderTokens ?? ""}
            onChange={event => { const value = event.target.value; if (value === "") update({ compactReminderTokens: null });
              else if (Number.isFinite(Number(value))) update({ compactReminderTokens: Math.floor(Number(value)) }); }}
            onBlur={() => { const value = settings.compactReminderTokens;
              if (value !== null) update({ compactReminderTokens: value <= 0 ? null : Math.min(400000, Math.max(2000, Math.floor(value))) }); }} /></FieldRow>
      </SharedCard>

      <div className="ai-workspace-toolbar">
        <ShadcnButton unstyled
          type="button"
          className="ai-workspace-btn"
          onClick={() => onChangeSettings({ ...DEFAULT_ADVANCED_SETTINGS })}
        >
          恢复默认
        </ShadcnButton>
        <span className="ai-workspace-item-meta">所有设置均随下一次发送立即生效。</span>
      </div>

      {personalStyle}

      <SharedCard as="div" size="sm" className={`${INFO_CARD} ai-workspace-card ai-workspace-capabilities`}>
        <SharedSectionHeader title={<>本版未提供的能力（需原生 / 后端）</>} titleAs="h3" titleClassName="ai-workspace-folder-heading" />
        <p className="ai-workspace-item-meta">
          以下能力需要原生 Agent runtime 或后端调度，本版没有接入本机发送链路，因此只作说明、不提供可点击的假开关。
        </p>
        <div className="ai-workspace-capability-list">
          {UNSUPPORTED_CAPABILITIES.map((capability) => (
            <div
              key={capability.key}
              className="ai-workspace-capability-row"
              aria-disabled="true"
              data-capability={capability.key}
            >
              <div>
                <strong>{capability.label}</strong>
                <small>{capability.note}</small>
              </div>
              <span className="ai-workspace-badge muted">需原生/后端</span>
            </div>
          ))}
        </div>
      </SharedCard>
    </section>
  );
}
