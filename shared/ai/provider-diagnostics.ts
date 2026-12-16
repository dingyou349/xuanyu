import type { ProviderCategory } from './provider-templates';

const NON_CHAT_MODEL_RE = /(?:^|[-_/:.])(embedding|embed|rerank|whisper|tts|speech|audio|dall-e|flux|imagen|moderation|transcribe|bge|jina-embeddings)(?:$|[-_/:.])/i;

/** Pick the best default chat model from an upstream model list, preferring curated preset models and skipping embeddings/TTS/image models. */
export function pickRecommendedChatModel(
  fetchedModels: readonly string[],
  preferredModels: readonly string[] = [],
): string | null {
  if (!fetchedModels.length) return null;
  const exactMap = new Map(fetchedModels.map(id => [id.toLowerCase(), id]));
  for (const preferred of preferredModels) {
    const match = exactMap.get(preferred.toLowerCase());
    if (match) return match;
  }
  const chatCapable = fetchedModels.find(id => !NON_CHAT_MODEL_RE.test(id));
  return chatCapable ?? fetchedModels[0] ?? null;
}

export interface ConnectionTroubleshootAdvice {
  kind: 'auth' | 'quota' | 'local' | 'network' | 'notfound' | 'unknown';
  headline: string;
  tips: string[];
  showKeyLink?: boolean;
  suggestDomesticFallback?: boolean;
  showExpandAdvanced?: boolean;
  showSkipSave?: boolean;
}

/** Turn low-level HTTP / network / CORS errors into plain-Chinese novice recovery guidance. */
export function diagnoseConnectionFailure(
  errorMessage: string,
  endpoint: string,
  category?: ProviderCategory,
): ConnectionTroubleshootAdvice {
  const msg = errorMessage || '';
  const isLocal = category === 'local' || /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(?:\/|$)/i.test(endpoint);

  if (/\b(?:401|403)\b|密钥无效|无权限|令牌|已过期|验证不正确|认证失败|unauthorized|invalid.*(?:key|token)|authentication/i.test(msg)) {
    return {
      kind: 'auth',
      headline: '密钥校验未通过（可能复制不完整或选错了平台）',
      tips: [
        '确认 API Key 首尾没有多出空格，且是从当前所选平台后台复制的。',
        '部分平台（如 DeepSeek、通义千问）新建密钥后需确认账号已实名或有可用余额。',
      ],
      showKeyLink: true,
      suggestDomesticFallback: category === 'international',
      showSkipSave: true,
    };
  }

  if (/\b429\b|余额不足|额度|rate limit|quota|insufficient/i.test(msg)) {
    return {
      kind: 'quota',
      headline: '当前账号额度不足或触发限流',
      tips: [
        '先去对应平台控制台查看剩余余额，或稍等几秒后重试。',
        '也可以一键换用送免费额度的国内平台（如硅基流动、智谱 GLM）先体验。',
      ],
      showKeyLink: true,
      suggestDomesticFallback: true,
      showSkipSave: true,
    };
  }

  if (isLocal) {
    return {
      kind: 'local',
      headline: '未检测到本机模型服务响应',
      tips: [
        '请先打开 Ollama 或 LM Studio 并确认本地服务已启动（默认端口 11434 / 1234）。',
        '网页版直连本机 Ollama 需允许跨域（设置环境变量 OLLAMA_ORIGINS=* 后重启），或改用玄语桌面端免配置直连。',
      ],
      showExpandAdvanced: true,
      showSkipSave: true,
    };
  }

  if (/\b(?:404|405)\b|不支持模型列表|缺少 \/v1|not found/i.test(msg)) {
    return {
      kind: 'notfound',
      headline: '未找到模型列表接口，或中转站路径需调整',
      tips: [
        '点「展开高级连接设置」核对接口基址末尾是否需要 /v1（或是否多粘贴了 /chat/completions）。',
        '部分中转站会关闭模型列表接口：可在下方手动填入一个模型 ID 后直接点击「跳过验证，直接保存并使用」。',
      ],
      showExpandAdvanced: true,
      showSkipSave: true,
    };
  }

  if (/跨域|CORS|无法连接|网络|超时|timeout|failed to fetch|network/i.test(msg)) {
    return {
      kind: 'network',
      headline: category === 'international' ? '当前网络无法直连该国际服务商' : '浏览器无法直连该接口（网络或跨域拦截）',
      tips: category === 'international'
        ? [
            'OpenAI / Claude / Gemini 官方接口需要国际网络环境，或通过兼容中转地址访问。',
            '如需境内直接可用，可一键切换国内直连且含免费额度的「硅基流动」或「智谱 GLM」。',
          ]
        : [
            '请检查接口地址是否拼写正确、网络是否通畅。',
            '若中转站未开启浏览器 CORS 跨域头，可先点「跳过验证，直接保存并使用」，或改用玄语桌面端直连。',
          ],
      suggestDomesticFallback: category === 'international',
      showExpandAdvanced: true,
      showSkipSave: true,
    };
  }

  return {
    kind: 'unknown',
    headline: '暂未连上模型接口',
    tips: [
      '请检查 API Key 是否有效、网络是否正常，或展开高级连接设置核对接口地址。',
      '如果你确认该中转接口可用但禁用了探测，可直接点击「跳过验证，直接保存并使用」。',
    ],
    showKeyLink: true,
    showExpandAdvanced: true,
    showSkipSave: true,
  };
}
