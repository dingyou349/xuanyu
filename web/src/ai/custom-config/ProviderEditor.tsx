import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Check,
  ChevronDown,
  ExternalLink,
  Eye,
  EyeOff,
  PlugZap,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Trash2,
  Wallet,
} from "lucide-react";
import { useEffect, useId, useRef, useState, type ClipboardEvent } from "react";
import {
  ANTHROPIC_COMPATIBLE_TEMPLATES,
  buildEffectiveChatEndpointPreview,
  diagnoseConnectionFailure,
  endpointNeedsV1Hint,
  GENERIC_PROTOCOL_TEMPLATES,
  normalizeProviderFormBase,
  stripEndpointActionSuffix,
  type AnthropicEndpointTemplate,
  type GenericProtocolTemplate,
} from "../../../../shared/ai/provider-setup";
import { API_PRESETS, type CustomApiConfig, type CustomApiProfile } from "../../aiModelService";
import { isOpenRouterOAuthSupported, OPENROUTER_API_BASE, startOpenRouterOAuth } from "../openRouterAuth";
import { ProviderBrandIcon } from "../ProviderBrandIcon";
import {
  presets,
  protocolLabel,
  toProtocolChoice,
  type DraftProviderTelemetry,
  type ProtocolChoice,
  type ProviderPreset,
} from "./presets";
import { ProviderAdvancedSettings } from "./ProviderAdvancedSettings";
import { ProviderQuotaBanner, ProviderTroubleshootBox } from "./ProviderConnectionStatus";
import { ProviderPresetPicker, ProviderTechnicalFields } from "./ProviderEndpointFields";
import {
  buildAnthropicTemplateUpdate,
  buildChosenPresetProfile,
  buildCurlImportProfile,
  buildDomesticFallbackProfile,
  buildPastedSnippetProfile,
  buildProtocolTemplateProfile,
  resolveEndpointBlurUpdate,
} from "./providerEditorHandlers";
import { ProviderModelSection } from "./ProviderModelPicker";
import { useProviderEditorActions } from "./useProviderEditorActions";

export function ProviderEditor({
  profile,
  currentModel,
  initialOrigin,
  onChange,
  onRemove,
  nameRef,
  endpointRef,
  apiKeyRef,
  invalidField,
  errorId,
  manualModel,
  onManualModelChange,
  verifyActionRef,
  onVerifyingChange,
  onVerifiedChange,
  onQuickSaveProfile,
  onSkipVerifySave,
  savedConfig,
  draftTelemetry,
}: {
  profile: CustomApiProfile;
  savedConfig?: CustomApiConfig;
  draftTelemetry: Map<string, DraftProviderTelemetry>;
  currentModel?: string;
  initialOrigin: string | null;
  onChange: (profile: CustomApiProfile) => void;
  onRemove: () => void;
  nameRef: React.RefObject<HTMLInputElement | null>;
  endpointRef: React.RefObject<HTMLInputElement | null>;
  apiKeyRef: React.RefObject<HTMLInputElement | null>;
  invalidField?: "name" | "endpoint";
  errorId: string;
  manualModel: string;
  onManualModelChange: (value: string) => void;
  verifyActionRef: React.MutableRefObject<(() => Promise<void>) | null>;
  onVerifyingChange: (busy: boolean) => void;
  onVerifiedChange: (ok: boolean) => void;
  onQuickSaveProfile: (updated: CustomApiProfile) => void;
  onSkipVerifySave: () => void;
}) {
  const id = useId();
  const { config, models } = profile;
  const canonical = normalizeProviderFormBase(stripEndpointActionSuffix(config.endpoint));
  const matchedPreset = presets.find(
    (item) => item.endpoint === canonical && protocolLabel(item.protocol) === protocolLabel(config.providerPreset),
  );
  const [presetOpen, setPresetOpen] = useState(false);
  const [presetQuery, setPresetQuery] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [advancedConnectionOpen, setAdvancedConnectionOpen] = useState(() => !matchedPreset);
  const [curl, setCurl] = useState("");
  const [importError, setImportError] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [endpointHint, setEndpointHint] = useState("");
  const presetButton = useRef<HTMLButtonElement>(null);

  const currentProtocol = toProtocolChoice(config.providerPreset);
  const matchedAnthropicTemplate =
    currentProtocol === "anthropic" ? ANTHROPIC_COMPATIBLE_TEMPLATES.find((item) => item.endpoint === canonical) : undefined;
  const activeGenericTemplate = GENERIC_PROTOCOL_TEMPLATES.find((item) => item.protocol === currentProtocol);
  const suggestedModels =
    matchedPreset?.suggestedModels ??
    matchedAnthropicTemplate?.suggestedModels ??
    activeGenericTemplate?.suggestedModels ??
    API_PRESETS[config.providerPreset].suggestedModels;
  const keyUrl = matchedPreset?.keyUrl ?? API_PRESETS[config.providerPreset].docUrl;
  const isLocalKeyless =
    matchedPreset?.requiresApiKey === false ||
    config.providerPreset === "ollama" ||
    Boolean(canonical && /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(?:\/|$)/.test(canonical));
  const effectivePreview = buildEffectiveChatEndpointPreview(config.endpoint, currentProtocol, config.model);
  const showV1Hint = endpointNeedsV1Hint(config.endpoint, currentProtocol);
  const showTechnicalFields = advancedConnectionOpen || !matchedPreset || Boolean(invalidField);

  const stepEndpointReady = Boolean(canonical);
  const stepAuthReady = Boolean(config.apiKey.trim()) || isLocalKeyless;
  const stepModelReady = Boolean(config.model.trim() && models.length > 0);

  useEffect(() => {
    if (invalidField) setAdvancedConnectionOpen(true);
  }, [invalidField]);

  const actions = useProviderEditorActions({
    profile, savedConfig, draftTelemetry, canonical, currentProtocol, suggestedModels,
    verifyActionRef, onVerifyingChange, onVerifiedChange, onQuickSaveProfile, onChange,
  });

  const changeConfig = (changes: Partial<CustomApiConfig>) =>
    onChange({ ...profile, config: { ...config, ...changes } });

  const changeProtocol = (nextProtocol: ProtocolChoice) => {
    if (nextProtocol === currentProtocol) return;
    changeConfig({
      providerPreset: nextProtocol,
      ...(nextProtocol === "anthropic" && !config.authStyle ? { authStyle: "x-api-key" } : {}),
    });
  };

  const applyAnthropicTemplate = (template: AnthropicEndpointTemplate) => {
    const { next, hint } = buildAnthropicTemplateUpdate(profile, template, initialOrigin);
    setEndpointHint(hint);
    onChange(next);
    if (!config.apiKey.trim()) apiKeyRef.current?.focus();
  };

  const handleEndpointBlur = () => {
    const resolved = resolveEndpointBlurUpdate(config, currentProtocol);
    if (resolved) {
      changeConfig(resolved.updates);
      setEndpointHint(resolved.hint);
    }
  };

  const handleEndpointPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const res = buildPastedSnippetProfile(profile, event.clipboardData?.getData("text") ?? "");
    if (!res) return;
    event.preventDefault();
    setEndpointHint(res.hint);
    onChange(res.next);
  };

  const addModel = (model: string) => {
    if (!models.includes(model)) {
      onChange({ ...profile, models: [...models, model], config: { ...config, model: config.model || model } });
    }
  };

  const addModelsBatch = (batch: readonly string[]) => {
    const additions = batch.filter((item) => !models.includes(item));
    if (!additions.length) return;
    onChange({ ...profile, models: [...models, ...additions], config: { ...config, model: config.model || additions[0] || "" } });
  };

  const chooseProtocolTemplate = (template: GenericProtocolTemplate) => {
    const { next, nextEndpoint } = buildProtocolTemplateProfile(profile, template, matchedPreset);
    setEndpointHint("");
    setAdvancedConnectionOpen(true);
    onChange(next);
    setPresetOpen(false);
    setPresetQuery("");
    if (!nextEndpoint) requestAnimationFrame(() => endpointRef.current?.focus());
    else presetButton.current?.focus({ preventScroll: true });
  };

  const choosePreset = (preset?: ProviderPreset) => {
    setEndpointHint("");
    if (!preset) setAdvancedConnectionOpen(true);
    const next = buildChosenPresetProfile(profile, canonical, preset);
    if (next) onChange(next);
    setPresetOpen(false);
    setPresetQuery("");
    presetButton.current?.focus({ preventScroll: true });
  };

  const switchToDomesticFreeFallback = () => {
    const next = buildDomesticFallbackProfile(profile);
    if (!next) return;
    setEndpointHint("");
    setAdvancedConnectionOpen(false);
    onChange(next);
    apiKeyRef.current?.focus();
  };

  const fillFromCurl = () => {
    const next = buildCurlImportProfile(profile, curl);
    if (!next) {
      setImportError(true);
      return;
    }
    setEndpointHint("");
    onChange(next);
    setImportOpen(false);
    setCurl("");
    setImportError(false);
  };

  const troubleshoot =
    actions.connectionProbe && "ok" in actions.connectionProbe && !actions.connectionProbe.ok
      ? diagnoseConnectionFailure(actions.connectionProbe.message, canonical ?? config.endpoint, matchedPreset?.category)
      : null;

  const actionButtons = (includeImport: boolean) => (
    <div className="ai-provider-actions">
      <Button ref={presetButton} type="button" variant="ghost" size="sm" aria-expanded={presetOpen} aria-controls={`${id}-presets`}
        onClick={() => { setPresetOpen(!presetOpen); setImportOpen(false); setCurl(""); setImportError(false); }}>
        选择供应商<ChevronDown aria-hidden="true" />
      </Button>
      {includeImport && (
        <Button type="button" variant="ghost" size="sm" aria-expanded={importOpen} aria-controls={`${id}-import`}
          onClick={() => { setImportOpen(!importOpen); setPresetOpen(false); setCurl(""); setImportError(false); }}>
          <Terminal aria-hidden="true" />从 cURL 导入
        </Button>
      )}
      <Button type="button" variant="ghost" size="sm" loading={!!(actions.quotaState && "loading" in actions.quotaState)}
        disabled={!canonical || (!config.apiKey.trim() && !isLocalKeyless)} onClick={() => void actions.checkQuota()}>
        {!(actions.quotaState && "loading" in actions.quotaState) && <Wallet size={14} aria-hidden="true" />}查配额
      </Button>
      <Button type="button" variant="outline" size="sm" loading={!!(actions.connectionProbe && "loading" in actions.connectionProbe)}
        disabled={!canonical} onClick={() => void actions.testConnection()}>
        {!(actions.connectionProbe && "loading" in actions.connectionProbe) && <PlugZap size={14} aria-hidden="true" />}测试连接
      </Button>
    </div>
  );

  return (
    <div className="ai-provider-editor">
      <ol className="ai-provider-steps" aria-label="接入进度">
        <li className={stepEndpointReady ? "is-done" : "is-active"}>
          <span className="ai-provider-step-badge" aria-hidden="true">{stepEndpointReady ? <Check size={11} /> : "1"}</span>
          <span>{matchedPreset ? "选择平台" : "服务地址"}</span>
        </li>
        <li className={stepAuthReady ? "is-done" : stepEndpointReady ? "is-active" : ""}>
          <span className="ai-provider-step-badge" aria-hidden="true">{stepAuthReady ? <Check size={11} /> : "2"}</span>
          <span>{config.apiKey.trim() ? "API 密钥" : isLocalKeyless ? "本地免密" : "填写密钥"}</span>
        </li>
        <li className={stepModelReady ? "is-done" : stepEndpointReady && stepAuthReady ? "is-active" : ""}>
          <span className="ai-provider-step-badge" aria-hidden="true">{stepModelReady ? <Check size={11} /> : "3"}</span>
          <span>选用模型</span>
        </li>
      </ol>

      <section className="ai-provider-group" aria-label="供应商和连接">
        {matchedPreset ? (
          <div className="ai-provider-hero-bar">
            <div className="ai-provider-hero-identity">
              <ProviderBrandIcon icon={matchedPreset.icon} size="lg" />
              <div className="ai-provider-hero-copy">
                <div className="ai-provider-preset-title-row">
                  <h3>{profile.name || matchedPreset.label}</h3>
                  {matchedPreset.badge && <span className="ai-provider-badge-pill">{matchedPreset.badge}</span>}
                </div>
                {matchedPreset.summary && <small>{matchedPreset.summary}</small>}
              </div>
            </div>
            {actionButtons(false)}
          </div>
        ) : (
          <div className="ai-provider-section-heading">
            <h3>连接</h3>
            {actionButtons(true)}
          </div>
        )}

        {presetOpen && (
          <ProviderPresetPicker
            id={id} presetQuery={presetQuery} matchedPreset={matchedPreset} currentProtocol={currentProtocol}
            onPresetQueryChange={setPresetQuery} onChoosePreset={choosePreset} onChooseProtocolTemplate={chooseProtocolTemplate}
          />
        )}

        {canonical === OPENROUTER_API_BASE && isOpenRouterOAuthSupported() && (
          <div className="ai-provider-oauth-cta">
            <div className="ai-provider-oauth-copy">
              <strong>OpenRouter 一键授权登录</strong>
              <small>直接跳转 OpenRouter 授权确认，自动取回专属 API Key 并配置好免费/旗舰模型，无需手动复制粘贴。</small>
            </div>
            <Button type="button" variant="default" size="sm"
              onClick={() => void startOpenRouterOAuth({ profileId: profile.id }).catch((err) => setEndpointHint(err instanceof Error ? err.message : "发起 OpenRouter 授权失败。"))}>
              <Sparkles size={14} aria-hidden="true" />一键授权 OpenRouter
            </Button>
          </div>
        )}

        {matchedPreset && (matchedPreset.keyGuide || keyUrl) && (
          <div className="ai-provider-key-guide">
            <span className="ai-provider-key-guide-text">
              {matchedPreset.keyGuide || "复制该平台控制台中的 API Key 粘贴到下方，点击右下角「验证并开始使用」即可。"}
            </span>
            {keyUrl && (
              <a className="ai-provider-key-cta" href={keyUrl} target="_blank" rel="noopener noreferrer">
                前往官网领密钥<ExternalLink size={12} aria-hidden="true" />
              </a>
            )}
          </div>
        )}

        <div className="ai-provider-field">
          <div className="ai-provider-field-label-row">
            <label htmlFor={`${id}-apikey`}>API Key（令牌密钥）</label>
            {!matchedPreset && keyUrl && (
              <a className="ai-provider-key-link" href={keyUrl} target="_blank" rel="noopener noreferrer">
                获取密钥<ExternalLink size={11} aria-hidden="true" />
              </a>
            )}
            {isLocalKeyless && <small className="ai-provider-keyless-tag">本地服务可留空</small>}
          </div>
          <div className="ai-provider-secret-row">
            <Input id={`${id}-apikey`} ref={apiKeyRef} type={showKey ? "text" : "password"} value={config.apiKey}
              placeholder={isLocalKeyless ? "本地服务无需填写，直接点下方验证即可" : "粘贴你的 API Key（如 sk-...）"}
              autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="done"
              onChange={(event) => changeConfig({ apiKey: event.target.value })} />
            <Button type="button" variant="ghost" size="icon-sm" aria-pressed={showKey}
              aria-label={showKey ? "隐藏密钥" : "显示密钥"} title={showKey ? "隐藏密钥" : "显示密钥"}
              onClick={() => setShowKey((value) => !value)}>
              {showKey ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
            </Button>
          </div>
        </div>

        {matchedPreset && (
          <div className="ai-provider-advanced-toggle-row">
            <Button type="button" variant="ghost" size="xs" aria-expanded={showTechnicalFields} aria-controls={`${id}-tech-conn`}
              onClick={() => setAdvancedConnectionOpen((open) => !open)}>
              <SlidersHorizontal size={13} aria-hidden="true" />
              {showTechnicalFields ? "收起高级连接设置" : "展开高级连接设置（服务地址 / 协议 / cURL）"}
              <ChevronDown size={13} className={showTechnicalFields ? "is-rotated" : undefined} aria-hidden="true" />
            </Button>
            {showTechnicalFields && (
              <Button type="button" variant="ghost" size="xs" aria-expanded={importOpen} aria-controls={`${id}-import`}
                onClick={() => { setImportOpen(!importOpen); setPresetOpen(false); setCurl(""); setImportError(false); }}>
                <Terminal size={13} aria-hidden="true" />从 cURL 导入
              </Button>
            )}
          </div>
        )}

        {showTechnicalFields && (
          <ProviderTechnicalFields
            id={id} profile={profile} canonical={canonical} initialOrigin={initialOrigin} currentProtocol={currentProtocol}
            activeGenericTemplate={activeGenericTemplate} effectivePreview={effectivePreview} showV1Hint={showV1Hint}
            importOpen={importOpen} curl={curl} importError={importError} invalidField={invalidField} errorId={errorId}
            nameRef={nameRef} endpointRef={endpointRef} onChangeProtocol={changeProtocol}
            onCurlChange={(v) => { setCurl(v); setImportError(false); }} onFillFromCurl={fillFromCurl}
            onChangeConfig={changeConfig} onChangeName={(name) => onChange({ ...profile, name })}
            onEndpointPaste={handleEndpointPaste} onEndpointBlur={handleEndpointBlur}
            onClearEndpointHint={() => setEndpointHint("")}
            onAppendV1={() => { if (!canonical) return; setEndpointHint("已补全 /v1 路径前缀。"); changeConfig({ endpoint: `${canonical}/v1` }); }}
            onApplyAnthropicTemplate={applyAnthropicTemplate}
          />
        )}

        {endpointHint && <small className="help" role="status">{endpointHint}</small>}
        {actions.connectionProbe && (!("ok" in actions.connectionProbe) || actions.connectionProbe.ok) && (
          <p className="ai-provider-conn-status" role="status" data-result={"ok" in actions.connectionProbe ? "ok" : "pending"}>
            {"loading" in actions.connectionProbe ? "正在测试服务连通性与认证…" : actions.connectionProbe.message}
          </p>
        )}
        {actions.quotaState && <ProviderQuotaBanner quotaState={actions.quotaState} />}
        {troubleshoot && (
          <ProviderTroubleshootBox
            troubleshoot={troubleshoot} connectionProbe={actions.connectionProbe} keyUrl={keyUrl}
            showTechnicalFields={showTechnicalFields} canSkipSave={Boolean(canonical && config.model)}
            onSwitchDomesticFallback={switchToDomesticFreeFallback}
            onExpandAdvanced={() => setAdvancedConnectionOpen(true)} onSkipVerifySave={onSkipVerifySave}
          />
        )}
        <small className="help">配置、密钥与额度统计仅存本机，不上传云端；对话请求直连所填地址。</small>
        {canonical?.startsWith("http:") && (
          <small className="help">HTTP 会明文传输密钥和请求内容。HTTPS 网页可能阻止此连接。</small>
        )}
      </section>

      <ProviderModelSection
        config={config} models={models} currentModel={currentModel} canonical={canonical}
        suggestedModels={suggestedModels} directory={actions.directory} directoryMeta={actions.directoryMeta}
        manualModel={manualModel} modelQuery={actions.modelQuery} modelFamily={actions.modelFamily}
        modelPage={actions.modelPage} probes={actions.probes} onManualModelChange={onManualModelChange}
        onModelQueryChange={actions.setModelQuery} onModelFamilyChange={actions.setModelFamily}
        onModelPageChange={actions.setModelPage} onFetchModels={() => void actions.fetchModels()}
        onAddModel={addModel} onAddModelsBatch={addModelsBatch} onRemoveModel={actions.removeModel}
        onSetDefaultModel={(model) => changeConfig({ model })} onTestStream={(model) => void actions.testStream(model)}
      />

      <ProviderAdvancedSettings config={config} currentProtocol={currentProtocol} onChangeConfig={changeConfig} />

      <div className="ai-provider-actions">
        <Button type="button" variant="destructive" size="sm" onClick={onRemove}>
          <Trash2 aria-hidden="true" />删除供应商
        </Button>
      </div>
    </div>
  );
}
