import {
  ANTHROPIC_COMPATIBLE_TEMPLATES,
  type CompatibleProviderPreset,
  type ConnectionProtocol,
  type ImportedConnection,
} from './provider-templates';
import { compatibleProviderPresets } from './provider-presets-catalog';

export function normalizeProviderFormBase(value: string): string | null {
  const input = value.trim();
  if (input.length > 2048 || /[\x00-\x20\x7f\\?#]/.test(input)) return null;
  try {
    const url = new URL(input);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    const base = url.href.replace(/\/+$/, '');
    return base.length <= 2048 ? base : null;
  } catch { return null; }
}

/**
 * Strip accidentally pasted action paths (/chat/completions, /messages, /models, :generateContent)
 * while preserving the protocol-appropriate base URL.
 */
export function stripEndpointActionSuffix(value: string): string {
  const raw = value.trim();
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return raw;
    const geminiMatch = /^(.*)\/models\/[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}:(?:stream)?generateContent$/i.exec(url.pathname);
    if (geminiMatch) {
      url.pathname = geminiMatch[1] || '/';
      url.search = '';
      url.hash = '';
      return url.href.replace(/\/+$/, '');
    }
    if (url.search || url.hash) return raw;
    if (url.pathname.endsWith('/chat/completions')) {
      url.pathname = url.pathname.slice(0, -'/chat/completions'.length) || '/';
    } else if (url.pathname.endsWith('/responses')) {
      url.pathname = url.pathname.slice(0, -'/responses'.length) || '/';
    } else if (url.pathname.endsWith('/v1/messages')) {
      url.pathname = url.pathname.slice(0, -'/v1/messages'.length) || '/';
    } else if (url.pathname.endsWith('/messages')) {
      url.pathname = url.pathname.slice(0, -'/messages'.length) || '/';
    } else if (url.pathname.endsWith('/models')) {
      url.pathname = url.pathname.slice(0, -'/models'.length) || '/';
    }
    return url.href.replace(/\/+$/, '');
  } catch {
    return raw;
  }
}

/** Preview the actual request URL constructed from base URL + protocol so users immediately catch missing `/v1`. */
export function buildEffectiveChatEndpointPreview(
  endpoint: string,
  protocol: ConnectionProtocol,
  model?: string,
): string | null {
  const base = normalizeProviderFormBase(stripEndpointActionSuffix(endpoint));
  if (!base) return null;
  if (protocol === 'openai-responses') {
    return `${base}/responses`;
  }
  if (protocol === 'anthropic') {
    return `${base.endsWith('/v1') ? base : `${base}/v1`}/messages`;
  }
  if (protocol === 'gemini') {
    const cleanModel = (model?.trim() || '{model}').replace(/^models\//, '');
    return `${base}/models/${cleanModel}:streamGenerateContent?alt=sse`;
  }
  return `${base}/chat/completions`;
}

/** True when an OpenAI-compatible or OpenAI Responses URL is a bare origin (no path) and likely needs `/v1` appended. */
export function endpointNeedsV1Hint(endpoint: string, protocol: ConnectionProtocol): boolean {
  if (protocol !== 'custom' && protocol !== 'openai-responses') return false;
  const base = normalizeProviderFormBase(stripEndpointActionSuffix(endpoint));
  if (!base) return false;
  try {
    const parsed = new URL(base);
    return parsed.pathname === '/' || parsed.pathname === '';
  } catch {
    return false;
  }
}

export function findCompatibleProviderPreset(endpoint: string): CompatibleProviderPreset | undefined {
  const baseUrl = normalizeProviderFormBase(endpoint);
  return compatibleProviderPresets.find(preset => preset.baseUrl === baseUrl);
}

/** Parse one or multiple model IDs separated by commas, semicolons, spaces, or newlines. */
export function parseModelIdBatch(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[\s,，;；]+/)) {
    const model = part.trim();
    if (!model || model.length > 160 || /[\x00-\x1f\x7f]|:\/\//.test(model) || seen.has(model)) continue;
    seen.add(model);
    out.push(model);
  }
  return out;
}

function curlArguments(text: string): string[] | null {
  if (text.length > 32_768) return null;
  const input = text.trim().replace(/[\\`^][ \t]*\r?\n/g, ' ');
  const arguments_: string[] = [];
  let word = '', quote = '', started = false;
  for (let i = 0; i < input.length; i++) {
    const char = input[i]!;
    const next = input[i + 1];
    if (quote) {
      if (char === quote) quote = '';
      else if (quote === '"' && ((char === '\\' && (next === '"' || next === '\\')) || (char === '`' && next === '"'))) word += input[++i];
      else word += char;
    } else if (char === ' ' || char === '\t') {
      if (started) arguments_.push(word);
      word = '';
      started = false;
    } else {
      if (/[\r\n|;&<>`]/.test(char) || (char === '$' && next === '(')) return null;
      started = true;
      if (char === '"' || char === "'") quote = char;
      else word += char;
    }
  }
  if (quote) return null;
  if (started) arguments_.push(word);
  return arguments_;
}

const isPlaceholderKey = (credential: string) =>
  /^(?:\$|%[A-Z_]+%$|<|[A-Z_]*API_?KEY$|YOUR[_ -]|sk-\.{2,}|sk-x{4,}|xxx+|\.{2,})/i.test(credential);

/** Extract a single OpenAI-compatible, Anthropic native, or Gemini native cURL example as data. Nothing is executed or expanded. */
export function parseProviderCurl(text: string): ImportedConnection | null {
  const parts = curlArguments(text);
  if (!parts || !/^curl(?:\.exe)?$/i.test(parts[0] ?? '')) return null;
  let address = '', apiKey = '', rawBody = '', method = '', sawCredential = false;
  let headerProtocol: ConnectionProtocol | null = null;
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i]!;
    if (/^https?:\/\//i.test(part) && !address) { address = part; continue; }
    if (['-s', '-sS', '-N', '-L', '-i', '-k', '--silent', '--show-error', '--no-buffer', '--location', '--compressed', '--insecure'].includes(part)) continue;
    const delimiter = part.indexOf('=');
    const hasValue = delimiter > 0 && part.startsWith('--');
    const option = hasValue ? part.slice(0, delimiter) : part;
    const value = hasValue ? part.slice(delimiter + 1) : parts[++i];
    if (!value) return null;
    switch (option) {
      case '--url': if (address) return null; address = value; break;
      case '-X': case '--request':
        if (method || !/^(GET|POST)$/i.test(value)) return null;
        method = value.toUpperCase(); break;
      case '-H': case '--header': {
        if (/[\x00-\x1f\x7f]/.test(value)) return null;
        const bearer = /^Authorization:\s*Bearer +(.+)$/i.exec(value);
        const anthropicKey = /^x-api-key:\s*(.+)$/i.exec(value);
        const geminiKey = /^x-goog-api-key:\s*(.+)$/i.exec(value);
        if (bearer && !sawCredential) {
          sawCredential = true;
          const credential = bearer[1]!.trim();
          if (!isPlaceholderKey(credential)) apiKey = credential;
        } else if (anthropicKey && !sawCredential) {
          sawCredential = true;
          headerProtocol = 'anthropic';
          const credential = anthropicKey[1]!.trim();
          if (!isPlaceholderKey(credential)) apiKey = credential;
        } else if (geminiKey && !sawCredential) {
          sawCredential = true;
          headerProtocol = 'gemini';
          const credential = geminiKey[1]!.trim();
          if (!isPlaceholderKey(credential)) apiKey = credential;
        } else if (/^anthropic-version:\s*\S+$/i.test(value)) {
          headerProtocol = 'anthropic';
        } else if (
          !/^(Content-Type|Accept|HTTP-Referer|X-Title|X-Response-Format|User-Agent|OpenAI-Organization|OpenAI-Project|OpenAI-Beta|anthropic-dangerous-direct-browser-access):\s*\S/i.test(value)
        ) return null;
        break;
      }
      case '-d': case '--data': case '--data-raw': case '--data-binary': case '--json':
        if (rawBody || !value.startsWith('{')) return null;
        rawBody = value; break;
      default: return null;
    }
  }
  let parsedUrl: URL;
  try { parsedUrl = new URL(address.trim()); } catch { return null; }
  if (!['https:', 'http:'].includes(parsedUrl.protocol) || parsedUrl.username || parsedUrl.password) return null;
  let protocol: ConnectionProtocol = headerProtocol ?? 'custom';
  let pathModel: string | undefined;
  const path = parsedUrl.pathname;
  const geminiAction = /^(.*)\/models\/([a-zA-Z0-9][a-zA-Z0-9._-]{0,127}):(?:stream)?generateContent$/i.exec(path);
  if (geminiAction && method !== 'GET') {
    protocol = 'gemini';
    parsedUrl.pathname = geminiAction[1] || '/';
    parsedUrl.search = '';
    parsedUrl.hash = '';
    pathModel = geminiAction[2];
  } else if (path.endsWith('/v1/messages') && method !== 'GET') {
    protocol = 'anthropic';
    parsedUrl.pathname = path.slice(0, -'/v1/messages'.length) || '/';
    parsedUrl.search = '';
    parsedUrl.hash = '';
  } else if (path.endsWith('/messages') && method !== 'GET') {
    protocol = 'anthropic';
    parsedUrl.pathname = path.slice(0, -'/messages'.length) || '/';
    parsedUrl.search = '';
    parsedUrl.hash = '';
  } else if (path.endsWith('/responses') && method !== 'GET') {
    if (parsedUrl.search || parsedUrl.hash) return null;
    protocol = 'openai-responses';
    parsedUrl.pathname = path.slice(0, -'/responses'.length) || '/';
  } else if (path.endsWith('/chat/completions') && method !== 'GET') {
    if (parsedUrl.search || parsedUrl.hash) return null;
    parsedUrl.pathname = path.slice(0, -'/chat/completions'.length) || '/';
  } else if (path.endsWith('/models') && method !== 'POST' && !rawBody) {
    if (parsedUrl.search || parsedUrl.hash) return null;
    parsedUrl.pathname = path.slice(0, -'/models'.length) || '/';
  } else {
    return null;
  }
  const baseUrl = parsedUrl.href.replace(/\/+$/, '');
  if (baseUrl.length > 2048 || (apiKey && (apiKey.length > 8192 || baseUrl.includes(apiKey)))) return null;
  let body: unknown;
  try { body = rawBody ? JSON.parse(rawBody) : {}; } catch { return null; }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { model: bodyModel } = body as { model?: unknown };
  const resolvedModel = typeof bodyModel === 'string' && bodyModel ? bodyModel : pathModel;
  const preset = protocol === 'custom' ? findCompatibleProviderPreset(baseUrl) : undefined;
  const tokenField = Object.hasOwn(body, 'max_completion_tokens') ? 'max_completion_tokens' :
    Object.hasOwn(body, 'max_tokens') ? 'max_tokens' : preset?.tokenField ?? 'max_tokens';
  const defaultName = protocol === 'anthropic'
    ? (ANTHROPIC_COMPATIBLE_TEMPLATES.find(item => item.endpoint === baseUrl)?.label
        ? `${ANTHROPIC_COMPATIBLE_TEMPLATES.find(item => item.endpoint === baseUrl)!.label} (Anthropic)`
        : 'Anthropic 兼容接口')
    : protocol === 'openai-responses'
      ? (parsedUrl.hostname === 'api.openai.com' ? 'OpenAI Responses' : `${parsedUrl.hostname} (Responses)`)
    : protocol === 'gemini' ? 'Gemini 兼容接口'
    : preset?.name ?? parsedUrl.hostname;
  return {
    name: defaultName, baseUrl, apiKey, tokenField, protocol,
    ...(typeof resolvedModel === 'string' && resolvedModel.length > 0 && resolvedModel.length <= 160 && !/[\s\x00-\x1f\x7f]|:\/\//.test(resolvedModel) && (!apiKey || !resolvedModel.includes(apiKey)) ? { model: resolvedModel } : {}),
  };
}

/**
 * Smart multi-format provider parser: accepts cURL, `.env` lines, One-API/New-API relay snippets
 * (`Base URL: ...`, `API Key: ...`, `Model: ...`), or plain URL + key blocks.
 */
export function parseSmartProviderSnippet(text: string): ImportedConnection | null {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 32_768) return null;

  const fromCurl = parseProviderCurl(trimmed);
  if (fromCurl) return fromCurl;

  let rawUrl = '';
  let apiKey = '';
  let model = '';
  let protocolHint: ConnectionProtocol | null = null;
  let envProviderUrlHint = '';

  const stripQuotes = (val: string) => val.trim().replace(/^["'`]+|["'`,;]+$/g, '').trim();

  for (const rawLine of trimmed.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    // Key-value or .env lines
    const urlMatch = /^(?:export\s+)?(?:(?:OPENAI|ANTHROPIC|GEMINI|DEEPSEEK|CLINE|OPENCODE|CMD|COMMANDCODE|KILO|ZENMUX|API|LLM|CUSTOM)[_-]?)?(?:BASE[_-]?URL|API[_-]?BASE|API[_-]?URL|ENDPOINT|HOST|URL|接口地址|接口基址|请求地址|代理地址|中转地址)\s*[:=：]\s*(.+)$/i.exec(line);
    if (urlMatch && !rawUrl) {
      const candidate = stripQuotes(urlMatch[1]!);
      if (/^https?:\/\//i.test(candidate)) {
        rawUrl = candidate;
        if (/^ANTHROPIC/i.test(line)) protocolHint = 'anthropic';
        else if (/^GEMINI/i.test(line)) protocolHint = 'gemini';
        continue;
      }
    }

    const keyMatch = /^(?:export\s+)?(?:(?:OPENAI|ANTHROPIC|GEMINI|DEEPSEEK|SILICONFLOW|OPENROUTER|MOONSHOT|DASHSCOPE|ARK(?:_CODING_PLAN)?|ZHIPU|CLINE|OPENCODE|CMD|COMMANDCODE|KILO|ZENMUX|ALIBABA_CODING_PLAN|TENCENT_CODING_PLAN|KIMI|API|LLM|CUSTOM)[_-]?)?(?:API[_-]?KEY|TOKEN|KEY|SECRET|令牌密钥|密钥|令牌)\s*[:=：]\s*(.+)$/i.exec(line);
    if (keyMatch && !apiKey) {
      const candidate = stripQuotes(keyMatch[1]!).replace(/^Bearer\s+/i, '').trim();
      if (candidate && !isPlaceholderKey(candidate) && candidate.length <= 8192 && !/\s/.test(candidate)) {
        apiKey = candidate;
        if (/^(?:export\s+)?CLINE[_-]/i.test(line)) {
          envProviderUrlHint = 'https://api.cline.bot/api/v1';
        } else if (/^(?:export\s+)?OPENCODE[_-]/i.test(line)) {
          envProviderUrlHint = 'https://opencode.ai/inference/go/openai/v1';
        } else if (/^(?:export\s+)?(?:CMD|COMMANDCODE)[_-]/i.test(line)) {
          envProviderUrlHint = 'https://api.commandcode.ai/provider/v1';
        } else if (/^(?:export\s+)?KILO[_-]/i.test(line)) {
          envProviderUrlHint = 'https://api.kilo.ai/api/gateway';
        } else if (/^(?:export\s+)?ZENMUX[_-]/i.test(line)) {
          envProviderUrlHint = 'https://zenmux.ai/api/v1';
        } else if (/^(?:export\s+)?ALIBABA_CODING_PLAN[_-]/i.test(line)) {
          envProviderUrlHint = 'https://coding.dashscope.aliyuncs.com/v1';
        } else if (/^(?:export\s+)?ARK_CODING_PLAN[_-]/i.test(line)) {
          envProviderUrlHint = 'https://ark.cn-beijing.volces.com/api/coding/v3';
        } else if (/^(?:export\s+)?TENCENT_CODING_PLAN[_-]/i.test(line)) {
          envProviderUrlHint = 'https://api.lkeap.cloud.tencent.com/coding/v3';
        }
        continue;
      }
    }

    const modelMatch = /^(?:export\s+)?(?:(?:OPENAI|ANTHROPIC|GEMINI|DEEPSEEK|CLINE|OPENCODE|CMD|COMMANDCODE|KILO|ZENMUX|API|LLM|CUSTOM)[_-]?)?(?:MODEL(?:[_-]?ID|[_-]?NAME)?|默认模型|模型(?:ID|名称)?)\s*[:=：]\s*(.+)$/i.exec(line);
    if (modelMatch && !model) {
      const candidate = stripQuotes(modelMatch[1]!);
      if (candidate && candidate.length <= 160 && !/[\s\x00-\x1f\x7f]|:\/\//.test(candidate)) {
        model = candidate;
        continue;
      }
    }

    // Bare tokens fallback (URL and obvious API key prefixes on separate or same lines)
    if (!rawUrl) {
      const inlineUrl = /(https?:\/\/[^\s"'<>]+)/i.exec(line);
      if (inlineUrl) rawUrl = stripQuotes(inlineUrl[1]!);
    }
    if (!apiKey) {
      const inlineKey = /\b((?:sk-ant-[A-Za-z0-9_-]{12,}|sk-or-v1-[A-Za-z0-9_-]{12,}|sk-[A-Za-z0-9._-]{16,}|AIza[0-9A-Za-z_-]{20,}|gsk_[A-Za-z0-9]{16,}|xai-[A-Za-z0-9]{16,}))\b/.exec(line);
      if (inlineKey && !isPlaceholderKey(inlineKey[1]!)) apiKey = inlineKey[1]!;
    }
  }

  // If the user only pasted a recognizable key prefix (e.g. sk-ant-... or AIza...) with no URL, map to official base URL!
  if (!rawUrl && apiKey) {
    if (apiKey.startsWith('sk-ant-')) {
      rawUrl = 'https://api.anthropic.com';
      protocolHint = 'anthropic';
    } else if (apiKey.startsWith('sk-or-v1-')) {
      rawUrl = 'https://openrouter.ai/api/v1';
    } else if (apiKey.startsWith('AIza')) {
      rawUrl = 'https://generativelanguage.googleapis.com/v1beta';
      protocolHint = 'gemini';
    } else if (apiKey.startsWith('gsk_')) {
      rawUrl = 'https://api.groq.com/openai/v1';
    } else if (apiKey.startsWith('xai-')) {
      rawUrl = 'https://api.x.ai/v1';
    } else if (envProviderUrlHint) {
      rawUrl = envProviderUrlHint;
    }
  }

  if (!rawUrl) return null;

  // Detect Gemini model embedded in URL path before stripping
  let urlModel = '';
  let protocol: ConnectionProtocol = protocolHint ?? 'custom';
  try {
    const parsed = new URL(rawUrl);
    if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password) return null;
    const geminiPath = /^(.*)\/models\/([a-zA-Z0-9][a-zA-Z0-9._-]{0,127}):(?:stream)?generateContent$/i.exec(parsed.pathname);
    if (geminiPath) {
      protocol = 'gemini';
      urlModel = geminiPath[2]!;
    } else if (parsed.pathname.endsWith('/responses')) {
      protocol = 'openai-responses';
    } else if (
      parsed.pathname.endsWith('/v1/messages') ||
      parsed.pathname.endsWith('/messages') ||
      /\/anthropic(?:\/v1)?\/?$/i.test(parsed.pathname) ||
      parsed.hostname === 'api.anthropic.com'
    ) {
      protocol = 'anthropic';
    } else if (parsed.hostname === 'generativelanguage.googleapis.com' && !parsed.pathname.includes('/openai')) {
      protocol = 'gemini';
    }
  } catch {
    return null;
  }

  const baseUrl = normalizeProviderFormBase(stripEndpointActionSuffix(rawUrl));
  if (!baseUrl) return null;
  if (apiKey && baseUrl.includes(apiKey)) return null;

  const preset = protocol === 'custom' ? findCompatibleProviderPreset(baseUrl) : undefined;
  const resolvedModel = model || urlModel;
  const hostname = new URL(baseUrl).hostname;
  const anthropicMatch = protocol === 'anthropic'
    ? ANTHROPIC_COMPATIBLE_TEMPLATES.find(item => item.endpoint === baseUrl)
    : undefined;
  const defaultName = protocol === 'anthropic'
    ? (anthropicMatch && anthropicMatch.id !== 'anthropic-official' ? `${anthropicMatch.label} (Anthropic)` : 'Anthropic 兼容接口')
    : protocol === 'openai-responses'
      ? (hostname === 'api.openai.com' ? 'OpenAI Responses' : `${hostname} (Responses)`)
    : protocol === 'gemini' ? 'Gemini 兼容接口'
    : preset?.name ?? hostname;

  return {
    name: defaultName,
    baseUrl,
    apiKey,
    tokenField: preset?.tokenField ?? 'max_tokens',
    protocol,
    ...(resolvedModel && (!apiKey || !resolvedModel.includes(apiKey)) ? { model: resolvedModel } : {}),
  };
}

export function providerSearchMatches(query: string, ...fields: (string | undefined)[]): boolean {
  const searchable = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const needle = searchable(query);
  return !needle || fields.some(field => field !== undefined && searchable(field).includes(needle));
}
