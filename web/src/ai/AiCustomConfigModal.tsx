import React, { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import {
  compatibleProviderPresets, normalizeProviderFormBase, parseProviderCurl, providerSearchMatches,
} from '../../../shared/ai/provider-setup';
import { GlassFormDialog } from '../components/GlassFormDialog';
import {
  API_PRESETS, listUpstreamModels, streamChatCompletion, type CustomApiConfig, type CustomApiProfiles,
} from '../aiModelService';

interface ProviderPreset {
  protocol: CustomApiConfig['providerPreset'];
  label: string;
  endpoint: string;
  defaultModel: string;
}

const builtInPresets = Object.entries(API_PRESETS).map(([protocol, preset]) => ({
  protocol: protocol as CustomApiConfig['providerPreset'], ...preset,
}));
const presets: ProviderPreset[] = [
  ...builtInPresets,
  ...compatibleProviderPresets.filter(item => !builtInPresets.some(preset =>
    normalizeProviderFormBase(preset.endpoint) === item.baseUrl ||
    (preset.protocol === 'ollama' && item.name === 'Ollama'),
  )).map(item => ({ protocol: 'custom' as const, label: item.name, endpoint: item.baseUrl, defaultModel: '' })),
];
const catalogPageSize = 60;

type Props = {
  customConfig: CustomApiConfig;
  setCustomConfig: React.Dispatch<React.SetStateAction<CustomApiConfig>>;
  onClose: () => void;
  onSave: (config: CustomApiConfig) => void;
  profiles?: CustomApiProfiles | null;
  error?: string;
  notice?: string;
  onSelectProfile?: (id: string) => void;
  onAddProfile?: () => void;
  onRemoveProfile?: () => void;
  onRenameProfile?: (name: string) => void;
};

type Directory = { models: string[] } | { error: string } | { loading: true };
type Probe = { loading: true } | { message: string; ok: boolean };

export function AiCustomConfigModal({
  customConfig: config, setCustomConfig, onClose, onSave, profiles, error, notice,
  onSelectProfile, onAddProfile, onRemoveProfile, onRenameProfile,
}: Props) {
  const id = useId();
  const activeProfile = profiles?.profiles.find(profile => profile.id === profiles.activeId);
  const [profileQuery, setProfileQuery] = useState('');
  const [presetOpen, setPresetOpen] = useState(false);
  const [presetQuery, setPresetQuery] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [curl, setCurl] = useState('');
  const [importError, setImportError] = useState(false);
  const [directory, setDirectory] = useState<Directory | null>(null);
  const [modelQuery, setModelQuery] = useState('');
  const [modelLimit, setModelLimit] = useState(catalogPageSize);
  const [probe, setProbe] = useState<Probe | null>(null);
  const catalogRequest = useRef<AbortController | null>(null);
  const probeRequest = useRef<AbortController | null>(null);
  const canonical = normalizeProviderFormBase(config.endpoint);
  const matchedPreset = presets.find(item => !!item.endpoint && item.protocol === config.providerPreset &&
    normalizeProviderFormBase(item.endpoint) === canonical);
  const foundProfiles = profiles?.profiles.filter(profile => {
    const current = profile.id === profiles.activeId ? config : profile.config;
    return providerSearchMatches(profileQuery, profile.name, current.endpoint, current.model);
  });

  useEffect(() => {
    setDirectory(null);
    setModelQuery('');
    setModelLimit(catalogPageSize);
    return () => catalogRequest.current?.abort();
  }, [activeProfile?.id, config.endpoint, config.apiKey, config.providerPreset, config.extraHeadersJson, config.requestTimeoutMs]);

  useEffect(() => {
    setProbe(null);
    return () => probeRequest.current?.abort();
  }, [activeProfile?.id, config]);

  useEffect(() => {
    setPresetOpen(false);
    setPresetQuery('');
    setImportOpen(false);
    setCurl('');
    setImportError(false);
  }, [activeProfile?.id]);

  function changeConfig(changes: Partial<CustomApiConfig>) {
    setCustomConfig(current => ({ ...current, ...changes }));
  }

  function choosePreset(preset: ProviderPreset) {
    const protocolChanged = preset.protocol !== config.providerPreset;
    const endpointChanged = !!preset.endpoint && normalizeProviderFormBase(preset.endpoint) !== canonical;
    if (protocolChanged || endpointChanged) changeConfig({ providerPreset: preset.protocol, endpoint: preset.endpoint || config.endpoint,
      model: preset.endpoint ? preset.defaultModel : config.model, apiKey: '', extraHeadersJson: '', extraBodyJson: '' });
    if (activeProfile?.name === '新接口' && preset.endpoint) onRenameProfile?.(preset.label);
    setPresetOpen(false);
    setPresetQuery('');
  }

  function fillFromCurl() {
    const fields = parseProviderCurl(curl);
    if (!fields) { setImportError(true); return; }
    changeConfig({ providerPreset: 'custom', endpoint: fields.baseUrl, apiKey: fields.apiKey, model: fields.model ?? '',
      extraHeadersJson: '', extraBodyJson: '' });
    if (activeProfile?.name === '新接口') onRenameProfile?.(fields.name);
    setImportOpen(false);
    setCurl('');
    setImportError(false);
  }

  async function fetchModels() {
    if (!canonical) return;
    catalogRequest.current?.abort();
    const controller = new AbortController();
    catalogRequest.current = controller;
    setDirectory({ loading: true });
    setModelLimit(catalogPageSize);
    try {
      const models = await listUpstreamModels({ ...config, endpoint: canonical }, { signal: controller.signal });
      if (!controller.signal.aborted) setDirectory({ models });
    } catch (cause) {
      if (!controller.signal.aborted) setDirectory({ error: cause instanceof Error ? cause.message : '无法获取上游模型' });
    }
  }

  async function testStream() {
    if (probe && 'loading' in probe) {
      probeRequest.current?.abort();
      setProbe({ message: '已停止测试', ok: false });
      return;
    }
    if (!canonical || !config.model.trim()) return;
    const controller = new AbortController();
    probeRequest.current = controller;
    const start = performance.now();
    setProbe({ loading: true });
    try {
      const response = await streamChatCompletion({ mode: 'custom', signal: controller.signal,
        customConfig: { ...config, endpoint: canonical, maxTokens: Math.min(config.maxTokens, 256),
          requestTimeoutMs: Math.min(config.requestTimeoutMs ?? 15000, 15000),
          streamStallMs: 15000, streamMaxMs: 15000 },
        messages: [{ role: 'user', content: 'Reply with OK.' }], onChunk: () => {} });
      if (controller.signal.aborted) return;
      if (!response.trim()) throw new Error('上游未返回文本');
      setProbe({ ok: true, message: `流式测试通过 · ${Math.round(performance.now() - start)} ms` });
    } catch (cause) {
      if (!controller.signal.aborted) setProbe({ ok: false, message: cause instanceof Error ? cause.message : '流式测试失败' });
    }
  }

  const listedModels = directory && 'models' in directory ? directory.models : null;
  const matchingModels = listedModels?.filter(model => providerSearchMatches(modelQuery, model)) ?? [];
  const matchingPresets = presets.filter(preset => providerSearchMatches(presetQuery, preset.label, preset.endpoint));
  const testing = !!probe && 'loading' in probe;

  return <GlassFormDialog titleId={`${id}-title`} className="ai-config-modal" overlayClassName="ai-config-overlay" onClose={onClose}
    footer={<div className="ai-config-actions">
      <Button unstyled type="button" className="quiet" onClick={onClose}>取消</Button>
      <Button unstyled type="button" className="primary" disabled={!canonical || !config.model.trim()} onClick={() => onSave({ ...config, endpoint: canonical! })}>保存并使用</Button>
    </div>}>
    <header className="ai-provider-heading">
      <h2 id={`${id}-title`}>用户自定义 API 接入配置</h2>
      <Button unstyled type="button" className="quiet" aria-label="关闭 API 配置" onClick={onClose}>关闭</Button>
    </header>
    <div className="ai-provider-layout">
      {profiles && <aside className="ai-provider-list" aria-label="已保存接口">
        <div className="ai-provider-section-heading">
          <strong>接口配置</strong>
          <Button unstyled type="button" className="quiet" onClick={onAddProfile} disabled={profiles.profiles.length >= 50}>新增接口</Button>
        </div>
        {profiles.profiles.length > 1 && <Input aria-label="搜索接口" placeholder="名称、地址或模型" value={profileQuery}
          onChange={event => setProfileQuery(event.target.value)} />}
        <div className="ai-provider-options">
          {foundProfiles?.map(profile => <Button unstyled type="button" className="ai-provider-option"
            key={profile.id} aria-pressed={profile.id === profiles.activeId} onClick={() => onSelectProfile?.(profile.id)}>
            <span>{profile.name || '未命名接口'}</span>
            <small>{(profile.id === profiles.activeId ? config.model : profile.config.model) || '待配置模型'}</small>
          </Button>)}
          {foundProfiles?.length === 0 && <p className="help">未找到匹配的接口。</p>}
        </div>
      </aside>}
      <div className="ai-provider-editor">
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        <section className="ai-provider-group" aria-label="供应商和连接">
          <div className="ai-provider-section-heading">
            <div><strong>供应商和连接</strong><small>{matchedPreset?.label ?? API_PRESETS[config.providerPreset].label}</small></div>
            <div className="ai-provider-actions">
              <Button unstyled type="button" className="quiet" aria-expanded={presetOpen}
                onClick={() => { setPresetOpen(!presetOpen); setImportOpen(false); setCurl(''); setImportError(false); }}>选择供应商</Button>
              <Button unstyled type="button" className="quiet" aria-expanded={importOpen}
                onClick={() => { setImportOpen(!importOpen); setPresetOpen(false); setCurl(''); setImportError(false); }}>从 cURL 导入</Button>
            </div>
          </div>
          {presetOpen && <div className="ai-provider-picker">
            <Input aria-label="搜索供应商预设" placeholder="名称或地址" value={presetQuery} onChange={event => setPresetQuery(event.target.value)} />
            <div className="ai-provider-options">
              {matchingPresets.map(item => <Button unstyled type="button" className="ai-provider-option"
                key={`${item.protocol}:${item.endpoint}`} aria-label={item.label} aria-pressed={item === matchedPreset} onClick={() => choosePreset(item)}>
                <span>{item.label}</span>{item.endpoint && <small>{item.endpoint}</small>}
              </Button>)}
              {!matchingPresets.length && <p className="help">未找到预设，可直接填写地址。</p>}
            </div>
          </div>}
          {importOpen && <div className="ai-provider-picker">
            <label htmlFor={`${id}-curl`}>cURL 命令</label>
            <Textarea id={`${id}-curl`} rows={3} value={curl} maxLength={32768} autoComplete="off"
              onChange={event => { setCurl(event.target.value); setImportError(false); }} />
            <small className="help">从 OpenAI 兼容示例读取地址、密钥与模型 ID。</small>
            {importError && <p role="alert">无法识别该命令。请粘贴一条兼容 API 示例，或直接填写配置。</p>}
            <Button unstyled type="button" className="quiet" disabled={!curl.trim()} onClick={fillFromCurl}>填入配置</Button>
          </div>}
          {activeProfile && <label className="ai-provider-field">配置名称
            <Input maxLength={80} value={activeProfile.name} onChange={event => onRenameProfile?.(event.target.value)} />
          </label>}
          <label className="ai-provider-field">接口基址
            <Input type="url" value={config.endpoint} placeholder="https://api.example.com/v1" autoComplete="off" autoCapitalize="none"
              onChange={event => {
                const endpoint = event.target.value;
                const next = normalizeProviderFormBase(endpoint);
                changeConfig({ endpoint, ...(next !== canonical ? { apiKey: '', extraHeadersJson: '', extraBodyJson: '' } : {}) });
              }} />
          </label>
          <label className="ai-provider-field">API Key（令牌密钥）
            <Input type="password" value={config.apiKey} autoComplete="off" onChange={event => changeConfig({ apiKey: event.target.value })} />
          </label>
          <small className="help">密钥未加密，保存在当前设备的 localStorage 中。模型请求发送到以上地址。</small>
          {canonical?.startsWith('http:') && <small className="help">HTTP 会明文传输密钥和请求内容。HTTPS 网页可能阻止此连接。</small>}
        </section>
        <section className="ai-provider-group" aria-label="上游模型">
          <div className="ai-provider-section-heading">
            <strong>上游模型</strong>
            <div className="ai-provider-actions">
              <Button unstyled type="button" className="quiet" disabled={!canonical || !!(directory && 'loading' in directory)} onClick={() => void fetchModels()}>
                {directory && 'loading' in directory ? '正在读取…' : listedModels ? '刷新上游模型' : '获取上游模型'}
              </Button>
              <Button unstyled type="button" className="quiet" disabled={!canonical || !config.model.trim()} onClick={() => void testStream()}>
                {testing ? '停止测试' : '测试流式'}
              </Button>
            </div>
          </div>
          <label className="ai-provider-field">模型名称
            <Input value={config.model} placeholder="输入模型 ID，或从目录选择" onChange={event => changeConfig({ model: event.target.value })} />
          </label>
          {!listedModels && matchedPreset && API_PRESETS[config.providerPreset].suggestedModels.length > 0 &&
            <div className="ai-provider-actions" aria-label="预设模型">
              {API_PRESETS[config.providerPreset].suggestedModels.map(model => <Button unstyled type="button" className="quiet"
                key={model} aria-pressed={model === config.model} onClick={() => changeConfig({ model })}>{model}</Button>)}
            </div>}
          {directory && 'error' in directory && <p role="alert">{directory.error}。也可手动填写模型 ID。</p>}
          {listedModels && <div className="ai-provider-picker">
            <div className="ai-provider-section-heading"><small role="status">上游返回 {listedModels.length} 个模型</small></div>
            {listedModels.length > 0 && <Input aria-label="搜索上游模型" placeholder="模型 ID" value={modelQuery}
              onChange={event => { setModelQuery(event.target.value); setModelLimit(catalogPageSize); }} />}
            <div className="ai-provider-options">
              {matchingModels.slice(0, modelLimit).map(model => <Button unstyled type="button" className="ai-provider-option"
                key={model} aria-label={`选择模型 ${model}`} aria-pressed={config.model === model} onClick={() => changeConfig({ model })}>
                <span>{model}</span>{config.model === model && <small>已选择</small>}
              </Button>)}
              {matchingModels.length > modelLimit && <Button unstyled type="button" className="quiet" onClick={() => setModelLimit(modelLimit + catalogPageSize)}>显示更多</Button>}
              {!matchingModels.length && <p className="help">{listedModels.length ? '未找到匹配的模型。' : '目录为空，可以手动填写模型 ID。'}</p>}
            </div>
          </div>}
          {probe && <p role="status" data-result={'ok' in probe ? probe.ok ? 'ok' : 'error' : 'pending'}>
            {'loading' in probe ? '正在等待上游发送测试回复…' : probe.message}
          </p>}
        </section>
        <details className="ai-provider-group">
          <summary>高级请求设置</summary>
          <div className="ai-provider-parameters">
            <div className="ai-provider-field"><span>Temperature ({config.temperature})</span>
              <Slider thumbLabel="Temperature" min={0} max={1.5} step={0.1} disabled={config.providerPreset === 'anthropic'}
                value={config.temperature} onValueChange={temperature => changeConfig({ temperature })} />
            </div>
            <label className="ai-provider-field">最大输出 Token
              <Input type="number" min={1} max={200000} value={config.maxTokens}
                onChange={event => changeConfig({ maxTokens: parseInt(event.target.value, 10) || 4096 })} />
            </label>
          </div>
          <label className="ai-provider-field">额外请求头（JSON 对象）
            <Textarea rows={3} value={config.extraHeadersJson ?? ''} placeholder={'{"x-tenant":"示例"}'} onChange={event => changeConfig({ extraHeadersJson: event.target.value })} />
          </label>
          <label className="ai-provider-field">额外请求体（JSON 对象）
            <Textarea rows={3} value={config.extraBodyJson ?? ''} placeholder={'{"frequency_penalty":0.2}'} onChange={event => changeConfig({ extraBodyJson: event.target.value })} />
          </label>
          <div className="ai-provider-parameters">
            {([
              ['requestTimeoutMs', '连接超时（毫秒）', '120000'],
              ['streamStallMs', '流式空闲上限（毫秒）', '180000'],
              ['streamMaxMs', '流式总时长上限（毫秒）', '1800000'],
            ] as const).map(([key, label, fallback]) => <label className="ai-provider-field" key={key}>{label}
              <Input type="number" min={1000} max={3600000} step={1000} placeholder={fallback} value={config[key] ?? ''}
                onChange={event => changeConfig({ [key]: event.target.value === '' ? undefined : Number(event.target.value) })} />
            </label>)}
          </div>
        </details>
        {profiles && profiles.profiles.length > 1 && <div className="ai-provider-actions">
          <Button unstyled type="button" className="quiet" onClick={onRemoveProfile}>删除当前接口</Button>
        </div>}
      </div>
    </div>
  </GlassFormDialog>;
}
