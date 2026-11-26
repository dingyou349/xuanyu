type TokenField = 'max_tokens' | 'max_completion_tokens';
export type ConnectionFields = { name: string; baseUrl: string; tokenField: TokenField };
export type ImportedConnection = ConnectionFields & { apiKey: string; model?: string };

export const compatibleProviderPresets: readonly ConnectionFields[] = [
  { name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', tokenField: 'max_tokens' },
  { name: 'Kimi（国内）', baseUrl: 'https://api.moonshot.cn/v1', tokenField: 'max_tokens' },
  { name: '通义千问（国内）', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', tokenField: 'max_tokens' },
  { name: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', tokenField: 'max_tokens' },
  { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', tokenField: 'max_completion_tokens' },
  { name: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', tokenField: 'max_tokens' },
  { name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', tokenField: 'max_tokens' },
  { name: '硅基流动', baseUrl: 'https://api.siliconflow.cn/v1', tokenField: 'max_tokens' },
  { name: 'Kimi（国际）', baseUrl: 'https://api.moonshot.ai/v1', tokenField: 'max_tokens' },
  { name: '通义千问（国际）', baseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', tokenField: 'max_tokens' },
  { name: 'xAI', baseUrl: 'https://api.x.ai/v1', tokenField: 'max_tokens' },
  { name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', tokenField: 'max_completion_tokens' },
  { name: 'Mistral', baseUrl: 'https://api.mistral.ai/v1', tokenField: 'max_tokens' },
  { name: 'Together AI', baseUrl: 'https://api.together.xyz/v1', tokenField: 'max_tokens' },
  { name: 'Magpie 网关', baseUrl: 'http://127.0.0.1:3425/v1', tokenField: 'max_tokens' },
  { name: 'Ollama', baseUrl: 'http://127.0.0.1:11434/v1', tokenField: 'max_tokens' },
  { name: 'LM Studio', baseUrl: 'http://127.0.0.1:1234/v1', tokenField: 'max_tokens' },
];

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

/** Extract a single OpenAI-compatible example as data. Nothing is executed or expanded. */
export function parseProviderCurl(text: string): ImportedConnection | null {
  const parts = curlArguments(text);
  if (!parts || !/^curl(?:\.exe)?$/i.test(parts[0] ?? '')) return null;
  let address = '', apiKey = '', rawBody = '', method = '', sawAuthorization = false;
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i]!;
    if (/^https?:\/\//i.test(part) && !address) { address = part; continue; }
    if (['-s', '-sS', '-N', '--silent', '--show-error', '--no-buffer'].includes(part)) continue;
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
        const auth = /^Authorization:\s*Bearer +(.+)$/i.exec(value);
        if (auth && !sawAuthorization) {
          sawAuthorization = true;
          const credential = auth[1]!.trim();
          if (!/^(?:\$|%[A-Z_]+%$|<|[A-Z_]*API_?KEY$|YOUR[_ -]|sk-\.{2,}|\.{2,})/i.test(credential)) apiKey = credential;
        } else if (!/^(Content-Type|Accept):\s*(application\/json|text\/event-stream)$/i.test(value)) return null;
        break;
      }
      case '-d': case '--data': case '--data-raw': case '--data-binary': case '--json':
        if (rawBody || !value.startsWith('{')) return null;
        rawBody = value; break;
      default: return null;
    }
  }
  const url = normalizeProviderFormBase(address);
  if (!url) return null;
  const endpoint = new URL(url);
  const path = endpoint.pathname;
  if (path.endsWith('/chat/completions') && method !== 'GET') endpoint.pathname = path.slice(0, -'/chat/completions'.length);
  else if (path.endsWith('/models') && method !== 'POST' && !rawBody) endpoint.pathname = path.slice(0, -'/models'.length);
  else return null;
  const baseUrl = endpoint.href.replace(/\/+$/, '');
  if (apiKey && (apiKey.length > 8192 || baseUrl.includes(apiKey))) return null;
  let body: unknown;
  try { body = rawBody ? JSON.parse(rawBody) : {}; } catch { return null; }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { model } = body as { model?: unknown };
  const preset = compatibleProviderPresets.find(item => item.baseUrl === baseUrl);
  const tokenField = Object.hasOwn(body, 'max_completion_tokens') ? 'max_completion_tokens' :
    Object.hasOwn(body, 'max_tokens') ? 'max_tokens' : preset?.tokenField ?? 'max_tokens';
  return { name: preset?.name ?? endpoint.hostname, baseUrl, apiKey, tokenField,
    ...(typeof model === 'string' && model.length > 0 && model.length <= 160 && !/[\s\x00-\x1f\x7f]|:\/\//.test(model) && (!apiKey || !model.includes(apiKey)) ? { model } : {}) };
}

export function providerSearchMatches(query: string, ...fields: (string | undefined)[]): boolean {
  const searchable = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const needle = searchable(query);
  return !needle || fields.some(field => field !== undefined && searchable(field).includes(needle));
}
