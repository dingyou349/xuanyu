import {
  ANTHROPIC_COMPATIBLE_TEMPLATES,
  findCompatibleProviderPreset,
  normalizeProviderFormBase,
  stripEndpointActionSuffix,
  type ProviderIcon,
} from './provider-setup';

export type ModelCapabilityId = 'reasoning' | 'free' | 'long' | 'tools' | 'vision';

export interface ModelCapabilityBadge {
  id: ModelCapabilityId;
  label: string;
  title: string;
}

const CAPABILITY_DEFS: Record<ModelCapabilityId, ModelCapabilityBadge> = {
  free: {
    id: 'free',
    label: '免费',
    title: '免费档或本地零费用模型',
  },
  reasoning: {
    id: 'reasoning',
    label: '推理',
    title: '支持深度思考 / 思维链推理，适合复杂合参推演',
  },
  long: {
    id: 'long',
    label: '长上下文',
    title: '支持大窗口上下文，适合长对话与多技法盘面资料',
  },
  tools: {
    id: 'tools',
    label: '工具',
    title: '支持结构化工具调用与档案检索',
  },
  vision: {
    id: 'vision',
    label: '视觉',
    title: '支持图像理解与多模态输入',
  },
};

export interface ModelCapabilityContext {
  endpoint?: string;
  protocol?: string;
  isLocal?: boolean;
  isServer?: boolean;
}

const REASONING_RE =
  /(?:^|[-_/:.])(r1|qwq|reasoner|thinking|o1|o3|o4|gpt-5|gpt-6|deepseek-r1|deepseek-v4-pro|claude-3-7|claude-sonnet-[45]|claude-opus-[45]|claude-fable-5|gemini-2\.5|gemini-[34]|grok-[34]|glm-z1|glm-4\.5|glm-5(?:\.\d+)?|kimi-k2-thinking|kimi-k3(?:\.\d+)?|k3\.1-pro|minimax-m[134])(?:$|[-_/:.])/i;

const FREE_MODEL_RE =
  /(?::free$|(?:^|[-_/:.])(glm-4\.5-flash|glm-4-flash|glm-4-9b-chat|free)(?:$|[-_/:.]))/i;

const LONG_CONTEXT_RE =
  /(?:^|[-_/:.])(gemini|claude|kimi|k3(?:\.\d+)?|moonshot|minimax-text-01|minimax-m[234]|qwen-plus|qwen-max|qwen-long|qwen2\.5|qwen3(?:\.\d+)?|qwen4|deepseek-chat|deepseek-v3|deepseek-v4|deepseek-reasoner|gpt-4o|gpt-4\.1|gpt-[56]|o3|grok-[34]|glm-4\.5|glm-4-plus|glm-5|mimo-v2|step-5|hy4|32k|128k|200k|256k|1m)(?:$|[-_/:.])/i;

const VISION_RE =
  /(?:^|[-_/:.])(gpt-4o|gpt-4\.1|gpt-[56]|claude-3|claude-sonnet-[45]|claude-opus-[45]|gemini|vl|vision|glm-4v|glm-4\.5v|llava|pixtral|qvq|internvl)(?:$|[-_/:.])/i;

const NON_TOOL_RE =
  /(?:^|[-_/:.])(deepseek-r1-distill|embedding|embed|rerank|whisper|tts|dall-e|flux|imagen)(?:$|[-_/:.])/i;

const TOOL_CAPABLE_RE =
  /(?:^|[-_/:.])(gpt-4o?|gpt-4\.1|gpt-[56]|o1|o3|o4|claude|gemini|deepseek-chat|deepseek-v3|deepseek-v4|deepseek-reasoner|qwen\S*|glm-[45]\S*|kimi|k3(?:\.\d+)?|moonshot|doubao|mistral-large|mistral-small|grok|llama-3\.3|llama-3\.1|minimax|mimo-v2|step-5|tc-code)(?:$|[-_/:.])/i;

const LOCAL_HOST_RE = /^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(?:\/|$)/i;

/**
 * Infer user-facing capability tags (`免费` / `推理` / `长上下文` / `工具` / `视觉`)
 * from a model ID and optional provider context. Pure, deterministic, and zero-network.
 */
export function inferModelCapabilities(
  modelId: string,
  context: ModelCapabilityContext = {},
): ModelCapabilityBadge[] {
  const raw = modelId.trim();
  if (!raw) return [];
  const lower = raw.toLowerCase();
  const base = lower.split('/').pop() || lower;
  const endpoint = (context.endpoint || '').trim();
  const isLocal =
    Boolean(context.isLocal) ||
    context.protocol === 'ollama' ||
    LOCAL_HOST_RE.test(endpoint);

  const ids: ModelCapabilityId[] = [];
  const push = (id: ModelCapabilityId) => {
    if (!ids.includes(id)) ids.push(id);
  };

  const isGeminiDirectFree =
    !context.isServer &&
    /generativelanguage\.googleapis\.com/i.test(endpoint) &&
    /gemini-(?:2\.0|2\.5|3\.[0-9]+)-flash/i.test(base);

  if (isLocal || FREE_MODEL_RE.test(lower) || isGeminiDirectFree) {
    push('free');
  }
  if (REASONING_RE.test(lower)) {
    push('reasoning');
  }
  if (LONG_CONTEXT_RE.test(lower)) {
    push('long');
  }
  if (TOOL_CAPABLE_RE.test(lower) && !NON_TOOL_RE.test(lower)) {
    push('tools');
  }
  if (VISION_RE.test(lower)) {
    push('vision');
  }

  return ids.map(id => CAPABILITY_DEFS[id]);
}

/**
 * Search terms matching capability badges (Chinese + English keywords) for instant model filtering.
 */
export function modelCapabilitySearchTerms(
  modelId: string,
  context: ModelCapabilityContext = {},
): string[] {
  const badges = inferModelCapabilities(modelId, context);
  const terms: string[] = [];
  for (const badge of badges) {
    terms.push(badge.label);
    if (badge.id === 'reasoning') terms.push('深度思考', 'thinking', 'reasoning');
    if (badge.id === 'free') terms.push('免费', 'free', '本地');
    if (badge.id === 'long') terms.push('长文本', 'long', 'context');
    if (badge.id === 'tools') terms.push('工具调用', 'agent', 'tools');
    if (badge.id === 'vision') terms.push('多模态', '图片', 'vision');
  }
  return terms;
}

/**
 * Strict anti-spoofing resolver for saved provider connections:
 * ONLY returns a brand icon when the exact normalized endpoint and protocol match
 * a verified built-in/compatible provider preset. Spoofed display names, lookalike
 * domains, or mismatched paths/protocols intentionally return `undefined`.
 */
export function resolveVerifiedProviderIcon(params: {
  endpoint?: string;
  protocol?: string;
}): ProviderIcon | undefined {
  const protocol = params.protocol || '';
  const base = params.endpoint
    ? normalizeProviderFormBase(stripEndpointActionSuffix(params.endpoint))
    : null;
  if (!base) return undefined;

  if (protocol === 'anthropic') {
    if (base === 'https://api.minimax.cn/anthropic' || base === 'https://api.minimax.io/anthropic') return 'minimax-color';
    return ANTHROPIC_COMPATIBLE_TEMPLATES.find(item => item.endpoint === base)?.icon;
  }
  if (protocol === 'gemini') {
    return base === 'https://generativelanguage.googleapis.com/v1beta' ? 'gemini' : undefined;
  }
  if (protocol === 'openai-responses') {
    if (base === 'https://api.openai.com/v1') return 'openai';
    if (base === 'https://api.commandcode.ai/provider/v1') return 'commandcode';
    return undefined;
  }
  if (protocol === 'ollama') {
    return base === 'http://localhost:11434/v1' || base === 'http://127.0.0.1:11434/v1'
      ? 'ollama'
      : undefined;
  }

  // OpenAI-compatible protocol: exact canonical baseUrl match only
  return findCompatibleProviderPreset(base)?.icon;
}

/**
 * Display resolver mapping either a verified provider config or a standalone model ID
 * (e.g. cloud-hosted server models without a user endpoint) to its official LobeHub brand mark.
 */
export function resolveProviderIconForConfig(params: {
  endpoint?: string;
  protocol?: string;
  name?: string;
  model?: string;
}): ProviderIcon | undefined {
  if (params.endpoint) {
    return resolveVerifiedProviderIcon({
      endpoint: params.endpoint,
      protocol: params.protocol,
    });
  }

  const protocol = params.protocol || '';
  if (protocol === 'anthropic') return 'anthropic';
  if (protocol === 'gemini') return 'gemini';
  if (protocol === 'ollama') return 'ollama';

  // Fallback by model prefix (used for cloud-hosted models that have no custom endpoint)
  const model = (params.model || '').trim().toLowerCase();
  if (model) {
    if (model.includes('deepseek')) return 'deepseek-color';
    if (model.includes('claude')) return 'anthropic';
    if (model.includes('gemini')) return 'gemini';
    if (model.includes('qwen') || model.includes('qwq')) return 'qwen-color';
    if (model.includes('glm')) return 'zhipu-color';
    if (model.includes('kimi') || model.includes('moonshot')) return 'kimi';
    if (model.includes('doubao')) return 'doubao';
    if (model.includes('minimax')) return 'minimax-color';
    if (model.includes('grok')) return 'xai';
    if (model.includes('mistral') || model.includes('mixtral')) return 'mistral';
    if (/(?:^|\/)(?:gpt-|o[1-9])/.test(model)) return 'openai';
  }

  return undefined;
}
