import {
  ANTHROPIC_COMPATIBLE_TEMPLATES,
  normalizeProviderFormBase,
  parseSmartProviderSnippet,
  stripEndpointActionSuffix,
  type AnthropicEndpointTemplate,
  type GenericProtocolTemplate,
} from "../../../../shared/ai/provider-setup";
import type { CustomApiConfig, CustomApiProfile } from "../../aiModelService";
import {
  GENERIC_PROTOCOL_LABELS,
  presets,
  urlOriginOf,
  type ProtocolChoice,
  type ProviderPreset,
} from "./presets";

export function buildAnthropicTemplateUpdate(
  profile: CustomApiProfile,
  template: AnthropicEndpointTemplate,
  initialOrigin: string | null,
): { next: CustomApiProfile; hint: string } {
  const { config } = profile;
  const nextOrigin = urlOriginOf(template.endpoint);
  const crossOriginSwitch = Boolean(initialOrigin && nextOrigin && nextOrigin !== initialOrigin);
  const shouldUpdateName =
    !profile.name.trim() ||
    profile.name === "新供应商" ||
    GENERIC_PROTOCOL_LABELS.has(profile.name) ||
    ANTHROPIC_COMPATIBLE_TEMPLATES.some(
      (item) => profile.name === item.label || profile.name === `${item.label} (Anthropic)`,
    );
  const nextName = shouldUpdateName
    ? template.id === "anthropic-official"
      ? template.label
      : `${template.label} (Anthropic)`
    : profile.name;
  return {
    hint: `已填入 ${template.label} 兼容服务地址（${template.endpoint}/v1/messages）。`,
    next: {
      ...profile,
      name: nextName,
      config: {
        ...config,
        providerPreset: "anthropic",
        endpoint: template.endpoint,
        authStyle: config.authStyle ?? "x-api-key",
        ...(crossOriginSwitch ? { apiKey: "", extraHeadersJson: "", extraBodyJson: "" } : {}),
      },
    },
  };
}

export function resolveEndpointBlurUpdate(
  config: CustomApiConfig,
  currentProtocol: ProtocolChoice,
): { updates: Partial<CustomApiConfig>; hint: string } | null {
  const raw = config.endpoint.trim();
  if (!raw) return null;
  const cleaned = stripEndpointActionSuffix(raw);
  const updates: Partial<CustomApiConfig> = {};
  let hint = "";
  if (cleaned !== raw && normalizeProviderFormBase(cleaned)) {
    updates.endpoint = cleaned;
    hint = "已自动去除末尾路径，保留规范的服务地址。";
  }
  if (/:(?:stream)?generateContent/i.test(raw) && currentProtocol !== "gemini") {
    updates.providerPreset = "gemini";
    hint = "已自动识别为 Gemini 原生协议并规范化服务地址。";
  } else if (/\/responses$/i.test(raw) && currentProtocol !== "openai-responses") {
    updates.providerPreset = "openai-responses";
    hint = "已自动识别为 OpenAI Responses 协议并规范化服务地址。";
  } else if (
    (/\/v1\/messages$/i.test(raw) || /\/messages$/i.test(raw) || /\/anthropic(?:\/v1)?$/i.test(raw)) &&
    currentProtocol !== "anthropic"
  ) {
    updates.providerPreset = "anthropic";
    if (!config.authStyle) updates.authStyle = "x-api-key";
    hint = "已自动识别为 Anthropic 兼容协议并规范化服务地址。";
  } else if (/\/chat\/completions$/i.test(raw) && currentProtocol !== "custom") {
    updates.providerPreset = "custom";
    hint = "已自动识别为 OpenAI 兼容协议并规范化服务地址。";
  }
  return Object.keys(updates).length ? { updates, hint } : null;
}

export function buildPastedSnippetProfile(
  profile: CustomApiProfile,
  pasted: string,
): { next: CustomApiProfile; hint: string } | null {
  if (!pasted || (!/\s/.test(pasted.trim()) && !/^curl\b/i.test(pasted.trim()))) return null;
  const parsed = parseSmartProviderSnippet(pasted);
  if (!parsed) return null;
  const nextModels =
    parsed.model && !profile.models.includes(parsed.model) ? [...profile.models, parsed.model] : profile.models;
  return {
    hint: parsed.apiKey ? "已从粘贴内容自动提取服务地址、协议与 API Key。" : "已从粘贴内容自动提取服务地址与协议。",
    next: {
      ...profile,
      name: profile.name === "新供应商" ? parsed.name : profile.name,
      models: nextModels,
      config: {
        ...profile.config,
        providerPreset: parsed.protocol ?? "custom",
        endpoint: parsed.baseUrl,
        apiKey: parsed.apiKey || profile.config.apiKey,
        model: profile.config.model || parsed.model || "",
      },
    },
  };
}

export function buildProtocolTemplateProfile(
  profile: CustomApiProfile,
  template: GenericProtocolTemplate,
  matchedPreset?: ProviderPreset,
): { next: CustomApiProfile; nextEndpoint: string } {
  const switchingFromOfficial = Boolean(matchedPreset);
  const nextEndpoint = switchingFromOfficial ? "" : profile.config.endpoint;
  const nextName =
    !profile.name.trim() ||
    profile.name === "新供应商" ||
    switchingFromOfficial ||
    GENERIC_PROTOCOL_LABELS.has(profile.name)
      ? template.label
      : profile.name;
  const connectionChanged = template.protocol !== profile.config.providerPreset || switchingFromOfficial;
  return {
    nextEndpoint,
    next: {
      ...profile,
      name: nextName,
      config: {
        ...profile.config,
        providerPreset: template.protocol,
        endpoint: nextEndpoint,
        ...(template.protocol === "anthropic" ? { authStyle: profile.config.authStyle ?? "x-api-key" } : {}),
        ...(connectionChanged ? { apiKey: "", extraHeadersJson: "", extraBodyJson: "" } : {}),
      },
    },
  };
}

export function buildChosenPresetProfile(
  profile: CustomApiProfile,
  canonical: string | null,
  preset?: ProviderPreset,
): CustomApiProfile | null {
  const providerPreset = preset?.protocol ?? "custom";
  const endpoint = preset?.endpoint ?? profile.config.endpoint;
  const name = preset?.label ?? profile.name;
  const connectionChanged =
    providerPreset !== profile.config.providerPreset || normalizeProviderFormBase(endpoint) !== canonical;
  if (!connectionChanged && name === profile.name) return null;
  return {
    ...profile,
    name,
    config: {
      ...profile.config,
      providerPreset,
      endpoint,
      ...(connectionChanged ? { apiKey: "", extraHeadersJson: "", extraBodyJson: "" } : {}),
    },
  };
}

export function buildDomesticFallbackProfile(profile: CustomApiProfile): CustomApiProfile | null {
  const silicon = presets.find((item) => item.label === "硅基流动");
  if (!silicon) return null;
  const defaultModel = silicon.suggestedModels?.[0] ?? "";
  return {
    ...profile,
    name: silicon.label,
    models: defaultModel ? [defaultModel] : [],
    config: {
      ...profile.config,
      providerPreset: silicon.protocol,
      endpoint: silicon.endpoint,
      apiKey: "",
      model: defaultModel,
      extraHeadersJson: "",
      extraBodyJson: "",
    },
  };
}

export function buildCurlImportProfile(profile: CustomApiProfile, curl: string): CustomApiProfile | null {
  const fields = parseSmartProviderSnippet(curl);
  if (!fields) return null;
  const nextModels =
    fields.model && !profile.models.includes(fields.model) ? [...profile.models, fields.model] : profile.models;
  return {
    ...profile,
    name: profile.name === "新供应商" ? fields.name : profile.name,
    models: nextModels,
    config: {
      ...profile.config,
      providerPreset: fields.protocol ?? "custom",
      endpoint: fields.baseUrl,
      apiKey: fields.apiKey || profile.config.apiKey,
      model: profile.config.model || fields.model || "",
      extraHeadersJson: "",
      extraBodyJson: "",
    },
  };
}
