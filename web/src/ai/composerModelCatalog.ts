import { formatMultiplier } from "../../../shared/ai/subscription-presets.mjs";
import type {
  AiMode,
  CustomApiProfile,
  CustomModelSelection,
} from "../aiModelService";
import {
  normalizeProviderFormBase,
  type ProviderIcon,
} from "../../../shared/ai/provider-setup";
import {
  modelCapabilitySearchTerms,
  resolveProviderIconForConfig,
  type ModelCapabilityContext,
} from "../../../shared/ai/model-capabilities";
import {
  favoriteModelKeyForCustom,
  favoriteModelKeyForServer,
} from "./favoriteModels";
import {
  formatTokenCount,
  lookupUpstreamModelMetadata,
  type ProviderModelMetaCache,
} from "./providerTelemetry";

export interface UnifiedModelItem {
  key: string;
  kind: "server" | "custom";
  providerId?: string;
  modelId: string;
  title: string;
  subtitle: string;
  contextLabel?: string;
  providerGroup: string;
  brandIcon?: ProviderIcon;
  capContext: ModelCapabilityContext;
  searchFields: string[];
  selection: string | CustomModelSelection;
  weight?: number;
}

export interface CustomModelSection {
  providerId?: string;
  providerName: string;
  icon?: ProviderIcon;
  items: UnifiedModelItem[];
}

export function buildProviderLabels(providers: CustomApiProfile[]): string[] {
  const names = providers.map((provider) => provider.name);
  const firstPass = providers.map((provider) => {
    if (names.indexOf(provider.name) === names.lastIndexOf(provider.name)) return provider.name;
    const base = normalizeProviderFormBase(provider.config.endpoint);
    return base ? `${provider.name} · ${new URL(base).host}` : provider.name;
  });
  return firstPass.map((label, index) => {
    if (firstPass.indexOf(label) === firstPass.lastIndexOf(label)) return label;
    return `${label} · 连接 ${firstPass.slice(0, index + 1).filter((name) => name === label).length}`;
  });
}

export function buildServerModelItems(args: {
  serverModels: string[];
  serverModelWeights?: Record<string, number>;
  serverDefaultModel?: string;
  serverProviderLabel?: string;
  serverCatalogState?: "signed-out" | "loading" | "ready" | "error";
  trialAvailable?: boolean;
  trialDailyLimit: number;
  unlimited?: boolean;
}): UnifiedModelItem[] {
  const {
    serverModels,
    serverModelWeights,
    serverDefaultModel,
    serverProviderLabel,
    serverCatalogState,
    trialAvailable,
    trialDailyLimit,
    unlimited = false,
  } = args;

  const items: UnifiedModelItem[] = [];
  const defaultSubtitle = serverDefaultModel
    ? `自动跟随云端推荐（当前 ${serverDefaultModel}）`
    : serverCatalogState === "signed-out"
      ? trialAvailable
        ? unlimited
          ? "免登录不限次数直接使用"
          : `免登录每日免费 ${trialDailyLimit} 次`
        : "登录后每日享免费额度"
      : "由云端统一调度";
  const defaultLabel = serverModels.length
    ? "跟随云端默认模型"
    : serverCatalogState === "signed-out"
      ? trialAvailable
        ? unlimited
          ? "玄语云端模型"
          : "云端·免登录试用"
        : "云端模型（需登录）"
      : "云端模型";
  const defaultCapId = serverDefaultModel || "";
  items.push({
    key: favoriteModelKeyForServer(),
    kind: "server",
    modelId: defaultCapId,
    title: defaultLabel,
    subtitle: defaultSubtitle,
    providerGroup: "云端模型",
    brandIcon: defaultCapId ? resolveProviderIconForConfig({ model: defaultCapId }) : undefined,
    capContext: { isServer: true },
    searchFields: [
      defaultLabel,
      defaultCapId,
      "云端",
      "默认",
      ...modelCapabilitySearchTerms(defaultCapId, { isServer: true }),
    ],
    selection: "server",
  });

  for (const name of serverModels) {
    const weight = serverModelWeights?.[name];
    const subtitle = unlimited
      ? `${serverProviderLabel ? `${serverProviderLabel} · ` : ""}不限次数`
      : weight !== undefined
        ? `${serverProviderLabel ? `${serverProviderLabel} · ` : ""}${weight === 0 ? "限免 (0x)" : `${formatMultiplier(weight)} 积分/次`}`
        : serverProviderLabel || "云端托管模型";
    items.push({
      key: favoriteModelKeyForServer(name),
      kind: "server",
      modelId: name,
      title: name,
      subtitle,
      providerGroup: "云端模型",
      brandIcon: resolveProviderIconForConfig({ model: name }),
      capContext: { isServer: true },
      searchFields: [
        name,
        "云端",
        subtitle,
        ...modelCapabilitySearchTerms(name, { isServer: true }),
      ],
      selection: `server:${name}`,
      weight,
    });
  }
  return items;
}

export function buildCustomModelItems(
  providers: CustomApiProfile[],
  providerLabels: string[],
  upstreamMetaMap?: Record<string, ProviderModelMetaCache>,
): UnifiedModelItem[] {
  return providers.flatMap((provider, index) => {
    if (!provider.config.endpoint.trim()) return [];
    const providerLabel = providerLabels[index] || provider.name;
    const capContext: ModelCapabilityContext = {
      endpoint: provider.config.endpoint,
      protocol: provider.config.providerPreset,
    };
    return provider.models.map((modelId) => {
      const brandIcon = resolveProviderIconForConfig({
        endpoint: provider.config.endpoint,
        protocol: provider.config.providerPreset,
        name: provider.name,
        model: modelId,
      });
      const upstreamMeta = lookupUpstreamModelMetadata(upstreamMetaMap?.[provider.id], modelId);
      const contextLabel = upstreamMeta?.contextLength
        ? `${formatTokenCount(upstreamMeta.contextLength)} 上下文`
        : undefined;
      return {
        key: favoriteModelKeyForCustom(provider.id, modelId),
        kind: "custom" as const,
        providerId: provider.id,
        modelId,
        title: modelId,
        subtitle: contextLabel ? `${providerLabel} · ${contextLabel}` : providerLabel,
        contextLabel,
        providerGroup: providerLabel,
        brandIcon,
        capContext,
        searchFields: [
          modelId,
          providerLabel,
          provider.name,
          provider.config.endpoint,
          "自定义",
          ...(contextLabel ? [contextLabel] : []),
          ...(upstreamMeta?.supportsReasoning ? ["推理", "reasoning", "thinking"] : []),
          ...modelCapabilitySearchTerms(modelId, capContext),
        ],
        selection: { providerId: provider.id, modelId },
      };
    });
  });
}

export function groupCustomModelSections(items: UnifiedModelItem[]): CustomModelSection[] {
  const groups: CustomModelSection[] = [];
  const byName = new Map<string, CustomModelSection>();
  for (const item of items) {
    let group = byName.get(item.providerGroup);
    if (!group) {
      group = {
        providerId: item.providerId,
        providerName: item.providerGroup,
        icon: item.brandIcon,
        items: [],
      };
      byName.set(item.providerGroup, group);
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
}

export function resolveSelectedModelDisplay(args: {
  mode: AiMode;
  model: string;
  providers: CustomApiProfile[];
  providerLabels: string[];
  customSelection: CustomModelSelection | null;
  serverModel?: string;
  followsServerDefault?: boolean;
  allItems: UnifiedModelItem[];
}) {
  const {
    mode,
    model,
    providers,
    providerLabels,
    customSelection,
    serverModel,
    followsServerDefault,
    allItems,
  } = args;

  const selectedKey =
    mode === "custom"
      ? customSelection
        ? favoriteModelKeyForCustom(customSelection.providerId, model)
        : "custom"
      : mode === "server" && serverModel && !followsServerDefault
        ? favoriteModelKeyForServer(serverModel)
        : favoriteModelKeyForServer();

  const currentItem = allItems.find((item) => item.key === selectedKey);
  const legacyProviderIndex = providers.findIndex(
    (provider) => provider.id === customSelection?.providerId,
  );
  const activeCustomProvider = legacyProviderIndex >= 0 ? providers[legacyProviderIndex] : undefined;

  const currentFullLabel =
    mode === "server" && serverModel
      ? `云端 · ${serverModel}`
      : currentItem
        ? currentItem.kind === "custom"
          ? `${currentItem.providerGroup} · ${currentItem.title}`
          : currentItem.title
        : mode === "custom" && model && legacyProviderIndex >= 0
          ? `${providerLabels[legacyProviderIndex]} · ${model}`
          : "请选择模型";

  const currentTriggerLabel =
    mode === "server" && serverModel
      ? `云端 · ${serverModel}`
      : currentItem
        ? currentItem.kind === "custom"
          ? `${currentItem.providerGroup} · ${currentItem.title.split("/").pop() || currentItem.title}`
          : currentItem.title
        : mode === "custom" && model && legacyProviderIndex >= 0
          ? `${providerLabels[legacyProviderIndex]} · ${model.split("/").pop() || model}`
          : "请选择模型";

  const activeBrandIcon: ProviderIcon | undefined =
    mode === "custom"
      ? currentItem?.brandIcon ??
        (activeCustomProvider
          ? resolveProviderIconForConfig({
              endpoint: activeCustomProvider.config.endpoint,
              protocol: activeCustomProvider.config.providerPreset,
              name: activeCustomProvider.name,
              model,
            })
          : undefined)
      : serverModel
        ? resolveProviderIconForConfig({ model: serverModel })
        : undefined;

  return { selectedKey, currentFullLabel, currentTriggerLabel, activeBrandIcon };
}
