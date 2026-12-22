/**
 * aiModelService.ts
 * 玄语 AI 双模式接入服务层
 * 支持：
 * 1. 用户自定义 API 接入（DeepSeek / 硅基流动 / 智谱 / 通义千问 / Kimi / 豆包 / OpenAI / Claude / Gemini / Ollama 等）
 * 2. 登录后云端模型服务（由服务端统一调度与额度管理）
 */

export {
  AiOutcomeUncertainError,
  AiPreDispatchError,
  API_PRESETS,
  CUSTOM_PROFILES_STORAGE_KEY,
  SESSIONS_STORAGE_KEY,
  type AiMode,
  type ChatMessage,
  type ChatMessageModelInfo,
  type ChatMessageVariant,
  type ChatSampling,
  type ChatSession,
  type CustomApiConfig,
  type CustomApiProfile,
  type CustomApiProfiles,
  type CustomApiProfilesRead,
  type CustomModelSelection,
  type DetectedLocalAiProvider,
  type PresetDef,
  type StreamUsageTelemetry,
  type ThinkingLevel,
} from "./model-service/types";

export {
  describeReasoningEffort,
  effectiveReasoningEffort,
  isOpenAIReasoningModel,
  supportsStopSequences,
} from "./model-service/reasoningHelpers";

export {
  customFinalRoute,
  customProviderConnectionKey,
  getChatSessions,
  getDefaultCustomConfig,
  getStoredAiMode,
  getStoredCustomConfig,
  hydrateCustomApiProfilesFromDurableStore,
  isCurrentCustomProviderConnection,
  loadCustomApiProfiles,
  recoverCorruptedCustomApiProfiles,
  resetCorruptedCustomApiProfiles,
  resolveCustomApiSelection,
  resolveDefaultAiMode,
  saveChatSessions,
  saveCustomApiProfiles,
  saveStoredCustomConfig,
  setStoredAiMode,
  upsertChatSession,
} from "./model-service/profileStorage";

export {
  listUpstreamModels,
  listUpstreamModelsWithMeta,
} from "./model-service/upstreamModels";

export {
  detectLocalAiProviders,
  fetchCustomProviderQuota,
  testCustomApiConnection,
} from "./model-service/connectionProbe";

export {
  streamChatCompletion,
  streamRemoteModel,
} from "./model-service/streamTransport";
