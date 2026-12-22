type TokenField = 'max_tokens' | 'max_completion_tokens';
export type ConnectionProtocol = 'custom' | 'openai-responses' | 'anthropic' | 'gemini';
export type ConnectionFields = { name: string; baseUrl: string; tokenField: TokenField };
export type ImportedConnection = ConnectionFields & { apiKey: string; model?: string; protocol?: ConnectionProtocol };

export interface GenericProtocolTemplate {
  protocol: ConnectionProtocol;
  label: string;
  badge: string;
  endpointSuffix: string;
  placeholderUrl: string;
  summary: string;
  suggestedModels: readonly string[];
  aliases: readonly string[];
}

export const GENERIC_PROTOCOL_TEMPLATES: readonly GenericProtocolTemplate[] = [
  {
    protocol: 'custom',
    label: 'OpenAI 兼容接口',
    badge: 'Chat API',
    endpointSuffix: '/chat/completions',
    placeholderUrl: 'https://api.example.com/v1',
    summary: '适配 One-API / New-API / vLLM / LiteLLM 及主流中转站',
    suggestedModels: ['deepseek-chat', 'gpt-4o', 'qwen-plus'],
    aliases: ['OpenAI 兼容', 'One-API', 'New-API', '中转', 'chat/completions'],
  },
  {
    protocol: 'openai-responses',
    label: 'OpenAI Responses 兼容',
    badge: 'Responses',
    endpointSuffix: '/responses',
    placeholderUrl: 'https://api.openai.com/v1',
    summary: '适配 OpenAI 新版 /responses 推理接口与兼容网关',
    suggestedModels: ['gpt-4o', 'gpt-4o-mini', 'o3-mini', 'o4-mini'],
    aliases: ['Responses', 'OpenAI Responses', 'Codex', 'responses'],
  },
  {
    protocol: 'anthropic',
    label: 'Anthropic 兼容接口',
    badge: 'Messages',
    endpointSuffix: '/v1/messages',
    placeholderUrl: 'https://api.anthropic.com 或中转基址',
    summary: '适配 Claude 中转、Claude Code 代理及大厂 Anthropic 端点',
    suggestedModels: ['claude-sonnet-4-5', 'claude-opus-4-1', 'deepseek-chat', 'glm-4.5'],
    aliases: ['Anthropic 兼容', 'Claude 兼容', 'Claude Code', 'messages'],
  },
  {
    protocol: 'gemini',
    label: 'Gemini 兼容接口',
    badge: 'Gemini',
    endpointSuffix: ':streamGenerateContent',
    placeholderUrl: 'https://generativelanguage.googleapis.com/v1beta',
    summary: '适配 Google Gemini 原生及兼容反代中转接口',
    suggestedModels: ['gemini-2.5-flash', 'gemini-2.5-pro'],
    aliases: ['Gemini 兼容', 'Google', 'generateContent'],
  },
];

export interface AnthropicEndpointTemplate {
  id: string;
  label: string;
  endpoint: string;
  badge: string;
  suggestedModels: readonly string[];
  icon?: ProviderIcon;
}

export const ANTHROPIC_COMPATIBLE_TEMPLATES: readonly AnthropicEndpointTemplate[] = [
  {
    id: 'anthropic-official',
    label: 'Anthropic 官方',
    endpoint: 'https://api.anthropic.com',
    badge: '官方原生',
    suggestedModels: ['claude-sonnet-4-5', 'claude-opus-4-1', 'claude-3-7-sonnet-latest'],
    icon: 'anthropic',
  },
  {
    id: 'commandcode-anthropic',
    label: 'CommandCode',
    endpoint: 'https://api.commandcode.ai/provider',
    badge: '订阅聚合',
    suggestedModels: ['claude-sonnet-5-5', 'claude-sonnet-4-6', 'claude-opus-5-5'],
    icon: 'commandcode',
  },
  {
    id: 'deepseek-anthropic',
    label: 'DeepSeek',
    endpoint: 'https://api.deepseek.com/anthropic',
    badge: '国内直连',
    suggestedModels: ['deepseek-chat', 'deepseek-reasoner'],
    icon: 'deepseek-color',
  },
  {
    id: 'zhipu-anthropic',
    label: '智谱 GLM',
    endpoint: 'https://open.bigmodel.cn/api/anthropic',
    badge: '国内直连',
    suggestedModels: ['glm-4.5', 'glm-4.5-flash'],
    icon: 'zhipu-color',
  },
  {
    id: 'kimi-anthropic',
    label: 'Kimi',
    endpoint: 'https://api.moonshot.cn/anthropic',
    badge: '国内直连',
    suggestedModels: ['kimi-k2-0711-preview'],
    icon: 'kimi',
  },
  {
    id: 'minimax-anthropic',
    label: 'MiniMax',
    endpoint: 'https://api.minimaxi.com/anthropic',
    badge: '国内直连',
    suggestedModels: ['MiniMax-Text-01'],
    icon: 'minimax-color',
  },
];
export type ProviderCategory = 'domestic' | 'subscription' | 'international' | 'local';
export type ProviderIcon =
  | 'deepseek-color'
  | 'kimi'
  | 'qwen-color'
  | 'zhipu-color'
  | 'doubao'
  | 'tencentcloud-color'
  | 'openrouter'
  | 'cline'
  | 'opencode'
  | 'commandcode'
  | 'kilocode'
  | 'zenmux'
  | 'siliconcloud-color'
  | 'minimax-color'
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'ollama'
  | 'lmstudio'
  | 'xai'
  | 'groq'
  | 'mistral'
  | 'together'
  | 'deepinfra-color'
  | 'fireworks-color'
  | 'cerebras-color'
  | 'nvidia-color'
  | 'perplexity-color'
  | 'github'
  | 'cloudflare-color'
  | 'newapi-color';
export type CompatibleProviderPreset = ConnectionFields & {
  icon?: ProviderIcon;
  category: ProviderCategory;
  badge?: string;
  keyGuide?: string;
  aliases?: readonly string[];
  featured?: boolean;
  suggestedModels?: readonly string[];
  keyUrl?: string;
  requiresApiKey?: boolean;
  summary?: string;
};

