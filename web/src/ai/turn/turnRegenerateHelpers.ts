import { getSession } from "../../api";
import {
  customFinalRoute,
  loadCustomApiProfiles,
  type AiMode,
  type ChatMessage,
  type ChatMessageModelInfo,
  type CustomApiConfig,
  type CustomModelSelection,
} from "../../aiModelService";
import { resolveProviderIconForConfig } from "../../../../shared/ai/model-capabilities";
import type { RegenerateModelTarget } from "./turnRegenerate";
import type { UseAiStreamTurnDeps } from "./turnTypes";

export function locateRegeneratePair(
  chatMessages: ChatMessage[],
  messageId: string,
): { targetAnswer: ChatMessage; userMessage: ChatMessage; userIndex: number } | { error: string } | null {
  const answerIndex = chatMessages.findIndex((msg) => msg.id === messageId && msg.role === "assistant");
  if (answerIndex < 0) return null;
  const targetAnswer = chatMessages[answerIndex]!;
  if (targetAnswer.interruption?.state === "uncertain") {
    return { error: "该轮云端结算状态待核对，请先查看用量记录。" };
  }

  let userIndex = -1;
  if (targetAnswer.interruption?.userId) {
    userIndex = chatMessages.findIndex(
      (msg) => msg.id === targetAnswer.interruption?.userId && msg.role === "user",
    );
  }
  if (userIndex < 0) {
    for (let i = answerIndex - 1; i >= 0; i--) {
      if (chatMessages[i]?.role === "user") {
        userIndex = i;
        break;
      }
    }
  }
  if (userIndex < 0) {
    return { error: "未找到该回答对应的原始提问，无法重新生成。" };
  }
  return { targetAnswer, userMessage: chatMessages[userIndex]!, userIndex };
}

export interface ResolvedRegenerateModel {
  effectiveMode: AiMode;
  effectiveServerModel: string | undefined;
  effectiveCustomConfig: CustomApiConfig;
  finalRoute: ReturnType<typeof customFinalRoute> | undefined;
  requestedModel: string;
  baseModelInfo: ChatMessageModelInfo;
}

export function resolveRegenerateModel(
  deps: Pick<
    UseAiStreamTurnDeps,
    "aiMode" | "activeServerModel" | "customConfig" | "customSelection" | "providerRead" | "modelRouting"
  >,
  target: RegenerateModelTarget,
  onApplyTargetSelection?: (selection: string | CustomModelSelection) => void,
): ResolvedRegenerateModel | { error: string } {
  const { aiMode, activeServerModel, customConfig, customSelection, providerRead, modelRouting } = deps;
  let effectiveMode: AiMode = aiMode;
  let effectiveServerModel = activeServerModel;
  let effectiveCustomConfig: CustomApiConfig = customConfig;
  let effectiveProviderName: string | undefined;
  let effectiveProviderId: string | undefined;

  if (target.kind === "server") {
    if (!getSession()) return { error: "请先登录账号以使用云端模型重答。" };
    effectiveMode = "server";
    effectiveServerModel = target.model || activeServerModel;
    onApplyTargetSelection?.(target.model ? `server:${target.model}` : "server");
  } else if (target.kind === "custom") {
    const latestProfiles = loadCustomApiProfiles().state.profiles;
    const pickedProvider =
      latestProfiles.find((item) => item.id === target.providerId) ??
      providerRead.state.profiles.find((item) => item.id === target.providerId);
    if (!pickedProvider || !pickedProvider.config.endpoint.trim()) {
      return { error: "所选自定义供应商不可用，请先检查配置。" };
    }
    effectiveMode = "custom";
    effectiveCustomConfig = { ...pickedProvider.config, model: target.modelId };
    effectiveProviderName = pickedProvider.name;
    effectiveProviderId = pickedProvider.id;
    onApplyTargetSelection?.({ providerId: target.providerId, modelId: target.modelId });
  } else if (aiMode === "custom") {
    const activeProfile = providerRead.state.profiles.find((item) => item.id === customSelection?.providerId);
    effectiveProviderName = activeProfile?.name;
    effectiveProviderId = activeProfile?.id;
    if (!effectiveCustomConfig.endpoint.trim()) {
      return { error: "当前自定义模型服务未配置，请先完善配置或切换模型。" };
    }
  } else if (aiMode === "server" && !getSession()) {
    return { error: "请先登录账号使用云端模型，或换用自定义模型重答。" };
  }

  const finalRoute =
    effectiveMode === "custom" && modelRouting.valid
      ? customFinalRoute(
          modelRouting.state.routes.final,
          target.kind === "custom"
            ? { providerId: target.providerId, modelId: target.modelId }
            : customSelection ?? null,
        )
      : undefined;

  const requestedModel =
    effectiveMode === "server"
      ? effectiveServerModel || "云端模型"
      : finalRoute?.model || effectiveCustomConfig.model?.trim() || "deepseek-chat";

  const baseModelInfo: ChatMessageModelInfo = {
    provider: effectiveMode,
    ...(requestedModel ? { model: requestedModel } : {}),
    providerName: effectiveMode === "server" ? "云端模型" : effectiveProviderName,
    providerId: effectiveMode === "custom" ? effectiveProviderId : undefined,
    providerIcon:
      effectiveMode === "custom"
        ? resolveProviderIconForConfig({
            endpoint: effectiveCustomConfig.endpoint,
            protocol: effectiveCustomConfig.providerPreset,
            name: effectiveProviderName,
            model: requestedModel,
          })
        : resolveProviderIconForConfig({ model: requestedModel }),
  };

  return {
    effectiveMode,
    effectiveServerModel,
    effectiveCustomConfig,
    finalRoute,
    requestedModel,
    baseModelInfo,
  };
}
