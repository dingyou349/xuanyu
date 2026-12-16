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
import { AiExternalToolsPanel } from "./AiExternalToolsPanel";
import { AiReasoningStarSlider } from "./AiReasoningStarSlider";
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

export function AiAdvancedPanel({ settings, onChangeSettings, personalStyle }: AiAdvancedPanelProps) {
  function update(patch: Partial<AiAdvancedSettings>) {
    onChangeSettings({ ...settings, ...patch });
  }

  function updateNumber(
    key: "materialBudgetChars" | "maxMaterialsPerSend" | "historyMessageLimit" | "historyMinKeep" | "historyMaxKeep" | "autoCompactThresholdPercent",
    raw: string,
  ) {
    if (!raw.trim()) return;
    const value = Number(raw);
    if (!Number.isFinite(value)) return;
    update({ [key]: Math.floor(value) } as Partial<AiAdvancedSettings>);
  }

  function clampNumber(
    key: "materialBudgetChars" | "maxMaterialsPerSend" | "historyMessageLimit" | "autoCompactThresholdPercent",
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
            修改后即时生效，仅保存在本机。
          </p>
        </div>
        <span className="ai-workspace-badge local">仅本机</span>
      </div>

      <div className="ai-workspace-notice">
        当前设置：参考资料{settings.materialInjectionEnabled ? "已开启" : "已关闭"}（上限{" "}
        {settings.materialBudgetChars} 字 / {settings.maxMaterialsPerSend} 份）·
        历史记录 {settings.historyMode === "fixed" ? `近 ${settings.historyMessageLimit} 条` : settings.historyMode === "window" ? "自动管理" : "全部保留"} ·
        附带盘面{settings.sourceContextInjectionEnabled ? "已开启" : "已关闭"} ·
        自动精简{settings.autoCompactEnabled ? ` ${settings.autoCompactThresholdPercent}%` : "已关闭"}
      </div>

      <label className="ai-workspace-switch-row">
        <Checkbox aria-label="自动生成开场例题" checked={settings.autoOpeningExamples}
          onCheckedChange={checked => update({ autoOpeningExamples: checked })} />
        <span>自动生成开场例题
          <small>用当前可用的模型生成建议，只发送命盘类型。生成请求可能计入模型用量。</small>
        </span>
      </label>

      <SharedCard as="div" size="sm" className={`${INFO_CARD} ai-workspace-card`}>
        <SharedSectionHeader title={<>只读工具</>} titleAs="h3" titleClassName="ai-workspace-folder-heading" />
        <label className="ai-workspace-switch-row">
          <Checkbox aria-label="发送工具结果前确认" checked={settings.reviewToolResults}
            onCheckedChange={checked => update({ reviewToolResults: checked })} />
          <span>允许 AI 查阅资料前先预览确认
            <small>默认按当前可查范围自动发送。开启后可逐项查看准备好的内容并决定是否发送。</small>
          </span>
        </label>
        <label className="ai-workspace-switch-row">
          <Checkbox aria-label="AI 只读计划" checked={settings.readOnlyPlanEnabled}
            onCheckedChange={checked => update({ readOnlyPlanEnabled: checked })} />
          <span>允许使用 /plan（先列步骤）和 /tools（逐步查资料）
            <small>输入 /plan 会在作答前先展示分析步骤和资料；输入 /tools 会按上方设置逐步读取参考资料，全程只读不改数据。</small>
          </span>
        </label>
      </SharedCard>

      <AiExternalToolsPanel />

      <SharedCard as="div" size="sm" className={`${INFO_CARD} ai-workspace-card`}>
        <SharedSectionHeader title={<>思考深度与回答风格</>} titleAs="h3" titleClassName="ai-workspace-folder-heading" />
        <FieldRow wrapControl density="compact" className="ai-workspace-field ai-workspace-field-stars" label={<>思考档</>} hint={<> 控制支持深度思考的自定义模型思考的深入程度；若所选模型不支持高档位会自动下调，发送前可在预览中查看实际档位。其他模型与云端默认模式不发送此设置。 </>}><AiReasoningStarSlider className="ai-workspace-starslider" ariaLabel="思考档"
            showHeader={false} thinkingLevel={settings.thinkingLevel} reasoningAvailable disabled={false}
            onChange={level => update({ thinkingLevel: level })} /></FieldRow>
        <details className="ai-provider-advanced">
          <summary>高级模型采样参数（进阶）</summary>
          <div className="ai-workspace-field-row">
            <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>回答发散度（温度）</>} hint={<>数值越低回答越严谨稳定，越高越有创意（0–2）。</>}><ShadcnInput type="number" className="ai-workspace-input" aria-label="对话温度" min={0} max={2} step={0.1}
                placeholder="默认" value={settings.temperature ?? ""} onChange={event => updateSampling("temperature", event.target.value, 2)} /></FieldRow>
            <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>用词范围（多样性）</>} hint={<>控制候选词的集中程度（0–1），一般保持默认即可。</>}><ShadcnInput type="number" className="ai-workspace-input" aria-label="对话 top_p" min={0} max={1} step={0.05}
                placeholder="默认" value={settings.topP ?? ""} onChange={event => updateSampling("topP", event.target.value, 1)} /></FieldRow>
          </div>
          <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>停止词（每行一个，最多 4 个）</>}><ShadcnTextarea className="ai-workspace-input" aria-label="停止序列" rows={2} maxLength={400} value={settings.stopSequences}
              onChange={event => update({ stopSequences: event.target.value })} /></FieldRow>
          <div className="ai-workspace-field-row">
            <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>减少重复用词</>} hint={<>数值越高越少重复（-2 到 2）。</>}><ShadcnInput type="number" className="ai-workspace-input" aria-label="频率惩罚" min={-2} max={2} step={0.1} placeholder="默认"
                value={settings.frequencyPenalty ?? ""} onChange={event => updatePenalty("frequencyPenalty", event.target.value)} /></FieldRow>
            <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>鼓励切换话题</>} hint={<>数值越高越倾向引入新内容（-2 到 2）。</>}><ShadcnInput type="number" className="ai-workspace-input" aria-label="存在惩罚" min={-2} max={2} step={0.1} placeholder="默认"
                value={settings.presencePenalty ?? ""} onChange={event => updatePenalty("presencePenalty", event.target.value)} /></FieldRow>
          </div>
          <label className="ai-workspace-switch-row"><Checkbox checked={settings.jsonOutput} onCheckedChange={checked => update({ jsonOutput: checked })} />
            <span>按结构化格式输出（JSON）</span>
          </label>
          <p className="ai-workspace-field-hint">仅用于大模型对话；留空时采用模型默认设置。部分推理模型不支持手动调整发散度与用词范围。</p>
          <p className="ai-workspace-field-hint">减少重复用词、鼓励切换话题与结构化格式输出仅部分自定义模型支持，请确认所选模型兼容；开启结构化输出时请在提问中说明期望的格式。</p>
        </details>
      </SharedCard>

      <SharedCard as="div" size="sm" className={`${INFO_CARD} ai-workspace-card`}>
        <SharedSectionHeader title={<>自动附带本机参考资料</>} titleAs="h3" titleClassName="ai-workspace-folder-heading" />
        <label className="ai-workspace-switch-row">
          <Checkbox
            aria-label="自动附带本机参考资料"
            checked={settings.materialInjectionEnabled}
            onCheckedChange={(checked) => update({ materialInjectionEnabled: checked })}
          />
          <span>
            提问时自动附带已启用的本机资料
            <small>关闭后，你在「资料」页的勾选状态会保留，但本轮提问暂不会发给 AI。</small>
          </span>
        </label>
        <div className="ai-workspace-field-row">
          <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>参考资料字数上限</>} hint={<> 
              {AI_WORKSPACE_LIMITS.materialBudgetChars.min}–
              {AI_WORKSPACE_LIMITS.materialBudgetChars.max} 字；超出上限会按顺序截断，并在发送前预览中提示。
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
          <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>每轮最多附带资料数</>} hint={<> 
              超出份数的资料暂不附带，预览中会显示跳过数量。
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
        <SharedSectionHeader title={<>命盘资料与对话记录</>} titleAs="h3" titleClassName="ai-workspace-folder-heading" />
        <label className="ai-workspace-switch-row">
          <Checkbox
            aria-label="自动附带命盘与技法结果"
            checked={settings.sourceContextInjectionEnabled}
            onCheckedChange={(checked) =>
              update({ sourceContextInjectionEnabled: checked })
            }
          />
          <span>
            提问时自动附带当前命盘与技法结果
            <small>关闭后，本轮不会把当前命盘与排盘数据发给 AI，自定义模版中「系统自动附带的当前盘面信息」也会为空。</small>
          </span>
        </label>
        <FieldRow
          wrapControl
          density="compact"
          className="ai-workspace-field ai-workspace-field-narrow"
          label={<>智能意图选技</>}
          hint={<>提问涉及流年、感情合盘、事业财运、择日或占断时，智能识别并提示添选对应技法；不会未经确认擅自改动发送内容。</>}
        >
          <ShadcnNativeSelect
            className="ai-workspace-input"
            aria-label="智能意图选技"
            value={settings.intentAdvisorMode}
            onChange={(event) =>
              update({
                intentAdvisorMode: event.target.value as AiAdvancedSettings["intentAdvisorMode"],
              })
            }
          >
            <option value="suggest">按提问建议添选技法</option>
            <option value="auto">自动添选并通知</option>
            <option value="off">关闭智能建议</option>
          </ShadcnNativeSelect>
        </FieldRow>
        <FieldRow wrapControl density="compact" className="ai-workspace-field ai-workspace-field-narrow" label={<>命盘与技法字数上限（留空自动）</>} hint={<> 留空时按模型容量自动估算（未知模型默认 24000 字）。上限包含基础设定与命盘内容，参考资料、模版和对话记录另计。超限时会在发送前预览中标出未附带的部分。 </>}><ShadcnInput type="number" className="ai-workspace-input" aria-label="命盘技法字符预算"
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
        <FieldRow wrapControl density="compact" className="ai-workspace-field ai-workspace-field-narrow" label={<>对话历史策略</>} hint={<> 决定每次提问时附带多少条过往对话；所选范围同时用于发送和模版预览。 </>}><ShadcnNativeSelect className="ai-workspace-input" aria-label="对话历史策略" value={settings.historyMode}
            onChange={event => update({ historyMode: event.target.value as AiAdvancedSettings["historyMode"] })}>
            <option value="fixed">固定条数</option>
            <option value="window">按模型容量自动裁剪</option>
            <option value="all">全部保留</option>
          </ShadcnNativeSelect></FieldRow>
        {settings.historyMode === "fixed" && <FieldRow wrapControl density="compact" className="ai-workspace-field ai-workspace-field-narrow" label={<>携带历史消息条数（含本轮问题）</>} hint={<> 
            例如填 8 表示附带最近 7 条历史对话与本次提问；模版中的「近期对话记录」也会采用相同范围。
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
        {settings.historyMode === "window" && <FieldRow wrapControl density="compact" className="ai-workspace-field ai-workspace-field-narrow" label={<>历史对话容量上限（留空自动）</>} hint={<> 留空时按当前模型容量自动估算（未知模型约 6000 单位），仅统计历史记录和本次提问，不含设定与资料。过长时会在裁减后尽量从完整提问开始保留。 </>}><ShadcnInput type="number" className="ai-workspace-input" aria-label="历史预算"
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
          <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>最少保留消息数（含本轮）</>} hint={<> 即使超过容量上限也尽量保留；对齐问答时可能少于此数。 </>}><ShadcnInput type="number" className="ai-workspace-input" aria-label="最少保留消息数" min={0} max={200} step={1}
              value={settings.historyMinKeep} onChange={event => updateNumber("historyMinKeep", event.target.value)}
              onBlur={() => { const min = Math.min(200, Math.max(0, settings.historyMinKeep));
                update({ historyMinKeep: min, historyMaxKeep: Math.max(min, Math.min(400, Math.max(1, settings.historyMaxKeep))) }); }} /></FieldRow>
          <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>最多保留消息数（含本轮）</>} hint={<> 不能小于最少保留数；本轮问题始终发送。 </>}><ShadcnInput type="number" className="ai-workspace-input" aria-label="最多保留消息数" min={1} max={400} step={1}
              value={settings.historyMaxKeep} onChange={event => updateNumber("historyMaxKeep", event.target.value)}
              onBlur={() => { const min = Math.min(200, Math.max(0, settings.historyMinKeep));
                update({ historyMinKeep: min, historyMaxKeep: Math.max(min, Math.min(400, Math.max(1, settings.historyMaxKeep))) }); }} /></FieldRow>
        </div>}
        {settings.historyMode === "all" && <p className="ai-workspace-field-hint">全部历史将随请求发送；长对话可能超出模型可接收长度并增加额度消耗。</p>}
        <label className="ai-workspace-switch-row">
          <Checkbox
            aria-label="自动精简早期对话"
            checked={settings.autoCompactEnabled}
            onCheckedChange={(checked) => update({ autoCompactEnabled: Boolean(checked) })}
          />
          <span>
            对话过长时自动精简早期记录
            <small>对话长度达到上限比例时，发送前自动将较早记录整理成摘要，原有完整对话仍会保留。</small>
          </span>
        </label>
        {settings.autoCompactEnabled && (
          <FieldRow
            wrapControl
            density="compact"
            className="ai-workspace-field ai-workspace-field-narrow"
            label={<>自动精简阈值（%）</>}
            hint={<>占当前模型对话容量的比例（{AI_WORKSPACE_LIMITS.autoCompactThresholdPercent.min}%–{AI_WORKSPACE_LIMITS.autoCompactThresholdPercent.max}%），默认 90%。</>}
          >
            <ShadcnInput
              type="number"
              className="ai-workspace-input"
              aria-label="自动精简阈值"
              min={AI_WORKSPACE_LIMITS.autoCompactThresholdPercent.min}
              max={AI_WORKSPACE_LIMITS.autoCompactThresholdPercent.max}
              step={5}
              value={settings.autoCompactThresholdPercent}
              onChange={(event) => updateNumber("autoCompactThresholdPercent", event.target.value)}
              onBlur={() =>
                clampNumber(
                  "autoCompactThresholdPercent",
                  AI_WORKSPACE_LIMITS.autoCompactThresholdPercent.min,
                  AI_WORKSPACE_LIMITS.autoCompactThresholdPercent.max,
                )
              }
            />
          </FieldRow>
        )}
        <FieldRow wrapControl density="compact" className="ai-workspace-field ai-workspace-field-narrow" label={<>长对话手动精简提醒（留空不提醒）</>} hint={<> 保留对话达到该容量时，提醒你手动精简较早记录。 </>}><ShadcnInput type="number" className="ai-workspace-input" aria-label="压缩提醒阈值" min={2000} max={400000} step={1000}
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
    </section>
  );
}
