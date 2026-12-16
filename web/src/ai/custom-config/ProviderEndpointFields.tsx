import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Textarea } from "@/components/ui/textarea";
import { Search } from "lucide-react";
import type { ClipboardEvent, RefObject } from "react";
import {
  ANTHROPIC_COMPATIBLE_TEMPLATES,
  GENERIC_PROTOCOL_TEMPLATES,
  providerSearchMatches,
  type AnthropicEndpointTemplate,
  type GenericProtocolTemplate,
} from "../../../../shared/ai/provider-setup";
import type { CustomApiConfig, CustomApiProfile } from "../../aiModelService";
import { ProviderBrandIcon } from "../ProviderBrandIcon";
import {
  ANTHROPIC_AUTH_STYLE_OPTIONS,
  blankPreset,
  CATEGORY_SECTIONS,
  presets,
  PROTOCOL_OPTIONS,
  PROTOCOL_SHORT_CODE,
  protocolLabel,
  urlOriginOf,
  type ProtocolChoice,
  type ProviderPreset,
} from "./presets";

export function ProviderPresetPicker({
  id,
  presetQuery,
  matchedPreset,
  currentProtocol,
  onPresetQueryChange,
  onChoosePreset,
  onChooseProtocolTemplate,
}: {
  id: string;
  presetQuery: string;
  matchedPreset?: ProviderPreset;
  currentProtocol: ProtocolChoice;
  onPresetQueryChange: (value: string) => void;
  onChoosePreset: (preset?: ProviderPreset) => void;
  onChooseProtocolTemplate: (template: GenericProtocolTemplate) => void;
}) {
  const matchingPresets = presets.filter((preset) =>
    providerSearchMatches(
      presetQuery,
      preset.label,
      preset.endpoint,
      preset.summary,
      preset.badge,
      ...(preset.aliases ?? []),
    ),
  );
  const matchingGenericProtocols = GENERIC_PROTOCOL_TEMPLATES.filter((item) =>
    providerSearchMatches(presetQuery, item.label, item.badge, item.endpointSuffix, item.summary, ...item.aliases),
  );
  const groupedMatchingPresets = CATEGORY_SECTIONS.map((section) => ({
    ...section,
    items: matchingPresets.filter((item) => item.category === section.id),
  })).filter((section) => section.items.length > 0);

  return (
    <div className="ai-provider-picker" id={`${id}-presets`}>
      <label className="ai-provider-search">
        <Input
          className="pl-9"
          aria-label="搜索供应商预设"
          placeholder="搜索平台或协议（如 DeepSeek、Anthropic 兼容、Responses、中转）"
          value={presetQuery}
          onChange={(event) => onPresetQueryChange(event.target.value)}
        />
        <Search aria-hidden="true" size={16} />
      </label>
      <div className="ai-provider-options ai-provider-grouped-scroll">
        {groupedMatchingPresets.map((section) => (
          <div key={section.id} className="ai-provider-picker-group">
            <div className="ai-provider-picker-group-head">
              <strong>{section.title}</strong>
              <small>{section.subtitle}</small>
            </div>
            {section.items.map((item, index) => {
              const host = new URL(item.endpoint).host;
              const itemKey = `${section.id}-${index}`;
              return (
                <Button
                  unstyled
                  type="button"
                  className="ai-provider-option ai-provider-preset"
                  key={`${item.protocol}:${item.endpoint}`}
                  aria-pressed={item === matchedPreset}
                  title={`${host} · ${protocolLabel(item.protocol)}`}
                  aria-labelledby={`${id}-preset-name-${itemKey}`}
                  aria-describedby={`${id}-preset-meta-${itemKey}`}
                  onClick={() => onChoosePreset(item)}
                >
                  <ProviderBrandIcon icon={item.icon} size="md" />
                  <span className="ai-provider-preset-copy">
                    <strong id={`${id}-preset-name-${itemKey}`}>{item.label}</strong>
                    <small>{item.summary || host}</small>
                    <span id={`${id}-preset-meta-${itemKey}`} className="sr-only">
                      {host} {protocolLabel(item.protocol)}
                    </span>
                  </span>
                  {item.badge ? (
                    <span className="ai-provider-badge-pill">{item.badge}</span>
                  ) : (
                    <small className="ai-provider-preset-protocol">{protocolLabel(item.protocol)}</small>
                  )}
                </Button>
              );
            })}
          </div>
        ))}
        {matchingGenericProtocols.length > 0 && (
          <div className="ai-provider-picker-group">
            <div className="ai-provider-picker-group-head">
              <strong>通用协议 / 自定义中转</strong>
              <small>自由填写中转基址 · 四大主流协议直连</small>
            </div>
            {matchingGenericProtocols.map((item, index) => {
              const itemKey = `protocol-${index}`;
              const isSelected = !matchedPreset && currentProtocol === item.protocol;
              return (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="ai-provider-option ai-provider-preset"
                  key={item.protocol}
                  aria-pressed={isSelected}
                  title={`${item.endpointSuffix} · ${item.summary}`}
                  aria-labelledby={`${id}-preset-name-${itemKey}`}
                  aria-describedby={`${id}-preset-meta-${itemKey}`}
                  onClick={() => onChooseProtocolTemplate(item)}
                >
                  <span className="ai-provider-brand-badge is-md is-protocol" aria-hidden="true">
                    {PROTOCOL_SHORT_CODE[item.protocol]}
                  </span>
                  <span className="ai-provider-preset-copy">
                    <strong id={`${id}-preset-name-${itemKey}`}>{item.label}</strong>
                    <small>{item.summary}</small>
                    <span id={`${id}-preset-meta-${itemKey}`} className="sr-only">
                      {item.endpointSuffix} {protocolLabel(item.protocol)}
                    </span>
                  </span>
                  <span className="ai-provider-badge-pill">{item.badge}</span>
                </Button>
              );
            })}
          </div>
        )}
        {!groupedMatchingPresets.length && !matchingGenericProtocols.length && (
          <p className="help">未找到预设，可直接填写自定义地址。</p>
        )}
      </div>
      <Button type="button" variant="ghost" size="sm" onClick={() => onChoosePreset()}>
        {blankPreset}
      </Button>
    </div>
  );
}

export function ProviderTechnicalFields({
  id,
  profile,
  canonical,
  initialOrigin,
  currentProtocol,
  activeGenericTemplate,
  effectivePreview,
  showV1Hint,
  importOpen,
  curl,
  importError,
  invalidField,
  errorId,
  nameRef,
  endpointRef,
  onChangeProtocol,
  onCurlChange,
  onFillFromCurl,
  onChangeConfig,
  onChangeName,
  onEndpointPaste,
  onEndpointBlur,
  onClearEndpointHint,
  onAppendV1,
  onApplyAnthropicTemplate,
}: {
  id: string;
  profile: CustomApiProfile;
  canonical: string | null;
  initialOrigin: string | null;
  currentProtocol: ProtocolChoice;
  activeGenericTemplate?: GenericProtocolTemplate;
  effectivePreview: string | null;
  showV1Hint: boolean;
  importOpen: boolean;
  curl: string;
  importError: boolean;
  invalidField?: "name" | "endpoint";
  errorId: string;
  nameRef: RefObject<HTMLInputElement | null>;
  endpointRef: RefObject<HTMLInputElement | null>;
  onChangeProtocol: (protocol: ProtocolChoice) => void;
  onCurlChange: (value: string) => void;
  onFillFromCurl: () => void;
  onChangeConfig: (changes: Partial<CustomApiConfig>) => void;
  onChangeName: (name: string) => void;
  onEndpointPaste: (event: ClipboardEvent<HTMLInputElement>) => void;
  onEndpointBlur: () => void;
  onClearEndpointHint: () => void;
  onAppendV1: () => void;
  onApplyAnthropicTemplate: (template: AnthropicEndpointTemplate) => void;
}) {
  const { config } = profile;

  return (
    <div id={`${id}-tech-conn`} className="ai-provider-tech-fields">
      <SegmentedControl
        ariaLabel="模型服务协议"
        value={currentProtocol}
        onValueChange={onChangeProtocol}
        options={PROTOCOL_OPTIONS.map((item) => ({
          value: item.id,
          label: item.label,
          title: item.hint,
        }))}
        className="justify-self-start"
      />
      {importOpen && (
        <div className="ai-provider-picker" id={`${id}-import`}>
          <label htmlFor={`${id}-curl`}>cURL 命令</label>
          <Textarea
            id={`${id}-curl`}
            rows={3}
            value={curl}
            maxLength={32768}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={
              "支持粘贴 cURL 命令，或直接粘贴中转站配置：\nBase URL: https://api.example.com/v1\nAPI Key: sk-xxxx\nModel: deepseek-chat"
            }
            onChange={(event) => onCurlChange(event.target.value)}
          />
          <small className="help">
            支持 OpenAI 兼容（/chat/completions）、OpenAI Responses（/responses）、Anthropic
            兼容（/v1/messages）、Gemini 原生（:generateContent）cURL 以及 .env / 中转站文本片段。
          </small>
          {importError && <p role="alert">无法识别该内容。请粘贴包含服务地址的 cURL / 配置文本，或直接填写。</p>}
          <Button type="button" variant="outline" size="sm" disabled={!curl.trim()} onClick={onFillFromCurl}>
            填入配置
          </Button>
        </div>
      )}
      {currentProtocol === "anthropic" && (
        <div className="ai-provider-auth-row">
          <span className="ai-provider-auth-label">密钥验证方式</span>
          <SegmentedControl
            ariaLabel="Anthropic 鉴权头"
            value={config.authStyle ?? "x-api-key"}
            onValueChange={(authStyle) => onChangeConfig({ authStyle })}
            options={ANTHROPIC_AUTH_STYLE_OPTIONS.map((item) => ({
              value: item.value,
              label: item.label,
              title: item.title,
            }))}
          />
        </div>
      )}
      <div className="ai-provider-connection-fields">
        <div className="ai-provider-field">
          <label htmlFor={`${id}-endpoint`}>服务地址</label>
          <Input
            id={`${id}-endpoint`}
            ref={endpointRef}
            required
            type="url"
            value={config.endpoint}
            placeholder={
              activeGenericTemplate
                ? `${activeGenericTemplate.placeholderUrl}（也可直接粘贴 cURL 或地址+密钥）`
                : "https://api.example.com/v1（也可直接粘贴 cURL 或地址+密钥）"
            }
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="next"
            aria-invalid={invalidField === "endpoint" ? "true" : "false"}
            aria-describedby={
              invalidField === "endpoint" ? errorId : effectivePreview ? `${id}-endpoint-preview` : undefined
            }
            onPaste={onEndpointPaste}
            onBlur={onEndpointBlur}
            onChange={(event) => {
              const endpoint = event.target.value;
              const nextOrigin = urlOriginOf(endpoint);
              const crossOriginSwitch = Boolean(initialOrigin && nextOrigin && nextOrigin !== initialOrigin);
              onClearEndpointHint();
              onChangeConfig({
                endpoint,
                ...(crossOriginSwitch ? { apiKey: "", extraHeadersJson: "", extraBodyJson: "" } : {}),
              });
            }}
          />
          {effectivePreview && (
            <div id={`${id}-endpoint-preview`} className="ai-provider-url-preview">
              <span title={effectivePreview}>
                实际请求：<code>{effectivePreview}</code>
              </span>
              {showV1Hint && (
                <Button type="button" variant="outline" size="xs" onClick={onAppendV1}>
                  补全 /v1
                </Button>
              )}
            </div>
          )}
          {currentProtocol === "anthropic" && (
            <div className="ai-provider-anthropic-templates" role="group" aria-label="常用 Anthropic 兼容服务">
              <span className="ai-provider-templates-label">常用兼容服务：</span>
              <div className="ai-provider-templates-list">
                {ANTHROPIC_COMPATIBLE_TEMPLATES.map((item) => (
                  <Button
                    key={item.id}
                    type="button"
                    variant="outline"
                    size="xs"
                    className="ai-provider-template-chip"
                    aria-pressed={canonical === item.endpoint}
                    onClick={() => onApplyAnthropicTemplate(item)}
                  >
                    <ProviderBrandIcon icon={item.icon} size="sm" />
                    <span>{item.label}</span>
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>
        <label className="ai-provider-field">
          供应商名称
          <Input
            ref={nameRef}
            required
            maxLength={80}
            value={profile.name}
            enterKeyHint="next"
            aria-invalid={invalidField === "name" ? "true" : "false"}
            aria-describedby={invalidField === "name" ? errorId : undefined}
            onChange={(event) => onChangeName(event.target.value)}
          />
        </label>
      </div>
    </div>
  );
}
