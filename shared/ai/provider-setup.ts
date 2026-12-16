export {
  GENERIC_PROTOCOL_TEMPLATES,
  ANTHROPIC_COMPATIBLE_TEMPLATES,
  type ConnectionProtocol,
  type ConnectionFields,
  type ImportedConnection,
  type GenericProtocolTemplate,
  type AnthropicEndpointTemplate,
  type ProviderCategory,
  type ProviderIcon,
  type CompatibleProviderPreset,
} from './provider-templates';
export { compatibleProviderPresets } from './provider-presets-catalog';
export {
  normalizeProviderFormBase,
  stripEndpointActionSuffix,
  buildEffectiveChatEndpointPreview,
  endpointNeedsV1Hint,
  findCompatibleProviderPreset,
  parseModelIdBatch,
  parseProviderCurl,
  parseSmartProviderSnippet,
  providerSearchMatches,
} from './provider-snippet-parser';
export {
  pickRecommendedChatModel,
  diagnoseConnectionFailure,
  type ConnectionTroubleshootAdvice,
} from './provider-diagnostics';
