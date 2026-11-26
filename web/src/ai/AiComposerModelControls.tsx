import { Button as ShadcnButton } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useRef } from 'react';
import { ChevronDown, RotateCcw, Zap } from 'lucide-react';
import { XQSelect } from '../components/xq-ui';
import { Popover, PopoverContent, PopoverTrigger } from '../components/ui/popover';
import type { AiMode, ThinkingLevel } from '../aiModelService';
import { describeReasoningEffort } from '../aiModelService';

export interface AiComposerModelControlsProps {
  mode: AiMode;
  model: string;
  models: string[];
  serverModel?: string;
  serverModels?: string[];
  serverDefaultModel?: string;
  serverProviderLabel?: string;
  followsServerDefault?: boolean;
  serverCatalogState?: 'signed-out' | 'loading' | 'ready' | 'error';
  serverCatalogMessage?: string;
  trialAvailable?: boolean;
  onRefreshServerModels?: () => void;
  thinkingLevel: ThinkingLevel;
  reasoningAvailable: boolean;
  disabled: boolean;
  onModelChange: (selection: string) => void;
  onThinkingChange: (level: ThinkingLevel) => void;
}

const levels: ThinkingLevel[] = ['default', 'low', 'medium', 'high', 'xhigh', 'max'];

export function AiComposerModelControls({ mode, model, models, serverModel, serverModels = [], serverDefaultModel, serverProviderLabel,
  followsServerDefault, serverCatalogState, serverCatalogMessage, trialAvailable, onRefreshServerModels, thinkingLevel, reasoningAvailable,
  disabled, onModelChange, onThinkingChange }: AiComposerModelControlsProps) {
  const popupRef = useRef<HTMLDivElement>(null);
  const uniqueModels = Array.from(new Set([model, ...models].map(value => value.trim()).filter(Boolean)));
  const selectedModel = mode === 'custom' ? `model:${model}` : mode === 'server' && serverModel && !followsServerDefault ? `server:${serverModel}` : mode;
  const serverModeLabel = serverModels.length ? '跟随服务端默认'
    : serverCatalogState === 'signed-out' ? trialAvailable ? '服务端模型（免登录试用）' : '服务端模型（请先登录）' : '服务端模型';
  const modelOptions = [
    { value: 'platform', label: '本机规则引擎' },
    { value: 'server', label: serverModeLabel },
    ...serverModels.map(name => ({ value: `server:${name}`, label: `服务端 · ${name}` })),
    ...(uniqueModels.length ? uniqueModels.map(name => ({ value: `model:${name}`, label: name })) : [{ value: 'model:', label: '自定义接口（未配置模型）' }]),
  ];
  const currentLabel = mode === 'server' && serverModel ? `服务端 · ${serverModel}` : modelOptions.find(option => option.value === selectedModel)?.label || '选择模型';
  const levelIndex = Math.max(0, levels.indexOf(thinkingLevel));
  const effortLabel = reasoningAvailable
    ? thinkingLevel === 'default' ? '默认' : describeReasoningEffort(model, thinkingLevel).replace('最大', 'Max')
    : '不可调';
  return <div className="ai-composer-model-controls">
    <Popover>
      <PopoverTrigger render={<button type="button" className="ai-model-trigger" aria-label="选择模型和推理程度" disabled={disabled} />}>
        <span className="ai-model-trigger-label">{currentLabel}</span><span className="ai-model-trigger-level">{effortLabel}</span><ChevronDown size={14} aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent side="top" align="end" sideOffset={8} unstyled className="ai-reasoning-popover" aria-label="模型和推理程度">
        <div ref={popupRef}>
          <div className="ai-reasoning-header">
            <Zap size={15} aria-hidden="true" />
            <strong>{effortLabel}</strong>
            <ShadcnButton unstyled type="button" className="ai-reasoning-reset" aria-label="推理程度恢复默认" title="恢复接口默认"
              disabled={disabled || !reasoningAvailable || thinkingLevel === 'default'} onClick={() => onThinkingChange('default')}><RotateCcw size={15} aria-hidden="true" /></ShadcnButton>
          </div>
          <div className="ai-reasoning-model">
            <XQSelect ariaLabel="对话模型" value={selectedModel} options={modelOptions} disabled={disabled}
              portalContainer={popupRef} selectClassName="ai-reasoning-model-select"
              title="候选模型的可用性取决于当前接口和账号" onChange={onModelChange} />
          </div>
          {serverCatalogState && <p className="ai-reasoning-help">
            <span role="status">{serverCatalogState === 'signed-out' ? trialAvailable ? '未登录可试用 5 次，登录后可选择服务端模型。' : '登录后自动获取服务端模型。' : serverCatalogState === 'loading' ? '正在获取服务端模型…' : serverCatalogState === 'ready' ?
              `${serverProviderLabel ? `${serverProviderLabel} · ` : ''}${serverDefaultModel ? `默认 ${serverDefaultModel}` : '默认模型暂不可用'} · ${serverModels.length} 个服务端模型`
              : serverCatalogMessage || '无法获取服务端模型列表。'}</span>
            {serverCatalogState !== 'signed-out' && onRefreshServerModels && <ShadcnButton unstyled type="button" className="ai-reasoning-retry"
              aria-disabled={serverCatalogState === 'loading'} onClick={() => { if (serverCatalogState !== 'loading') onRefreshServerModels(); }}>刷新服务端模型</ShadcnButton>}
          </p>}
          <div className={`ai-reasoning-track${reasoningAvailable ? '' : ' is-disabled'}`}>
            <span className="ai-reasoning-fill" style={{ width: `${levelIndex * 20}%` }} />
            <span className="ai-reasoning-dots" aria-hidden="true">{levels.map(level => <i key={level} />)}</span>
            <Slider className="ai-reasoning-slider" thumbLabel="推理程度" thumbValueText={effortLabel} thumbAlignment="edge"
              min={0} max={5} step={1} value={levelIndex} disabled={disabled || !reasoningAvailable}
              onValueChange={value => onThinkingChange(levels[value])} />
          </div>
          {!reasoningAvailable && <p className="ai-reasoning-help">当前模型不支持调节推理程度</p>}
        </div>
      </PopoverContent>
    </Popover>
  </div>;
}
