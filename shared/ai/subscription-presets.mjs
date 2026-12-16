/**
 * Single source of truth for Xuanyu AI subscription tiers, pricing (CNY fen),
 * daily unit quotas (Asia/Shanghai midnight reset), and model unit weights.
 *
 * All tiers unlock all published cloud models; consumption is weighted by model tier:
 *   - fast (1 unit/turn): e.g. gemini-3.8-flash-high, DeepSeek V3, Gemini Flash, Qwen Flash
 *   - balanced (2 units/turn): e.g. DeepSeek R1, Qwen Max, Claude Sonnet, GPT-5 mini
 *   - flagship (5 units/turn): e.g. Gemini Pro, Claude Opus, GPT-5
 *
 * Paid daily pools stack on top of the signed-in free daily pool (10 units/day).
 */

export const AI_FREE_DAILY_UNITS = 10;
export const AI_FREE_MONTHLY_CREDITS = 300;
export const AI_FREE_PROMO_LABEL = "限时免费";
export const AI_FREE_CLOUD_STORAGE_BYTES = 0;
export const AI_CREDIT_PRECISION = 10;
export const VOICE_TTS_CHARS_PER_CREDIT = 500;
export const VOICE_STT_CREDITS_PER_TURN = 1;

export const AI_MODEL_WEIGHT_TIERS = Object.freeze({
  fast: Object.freeze({
    tier: "fast",
    label: "高速轻量",
    units: 1,
    examples: ["gemini-3.8-flash-high", "deepseek-chat", "gemini-2.5-flash", "qwen-flash"],
  }),
  balanced: Object.freeze({
    tier: "balanced",
    label: "均衡推理",
    units: 2,
    examples: ["deepseek-reasoner", "qwen-max", "claude-sonnet-4", "gpt-5-mini"],
  }),
  flagship: Object.freeze({
    tier: "flagship",
    label: "旗舰深度",
    units: 5,
    examples: ["gemini-2.5-pro", "claude-opus-4", "gpt-5"],
  }),
});

/**
 * Infer a default unit weight / credit multiplier (1 / 2 / 5) from a model ID when no explicit
 * override is configured. Unknown lightweight models safely default to 1x credit.
 */
export function inferDefaultModelUnits(modelId) {
  const normalized = String(modelId || "").trim().toLowerCase().split("/").pop() || "";
  if (!normalized) return 1;
  // Flagship heavy reasoning / frontier models -> 5x credits
  if (
    /(?:^|[-_.])(?:opus|o1(?!-mini)|o3(?!-mini)|gpt-5(?:\.\d+)?(?:-pro|-sol|-astra|-luna)?$|gpt-6|gemini-[\d.]+-pro|gemini-ultra)/.test(normalized)
  ) {
    return 5;
  }
  // Balanced reasoning / mid-tier flagship models -> 2x credits
  if (
    /(?:^|[-_.])(?:sonnet|reasoner|r1|qwen[\d.]*-max|qwq|gpt-4o(?!-mini)|gpt-5(?:\.\d+)?-mini|o3-mini|o4-mini|kimi-k2|glm-4-plus|doubao-.*pro)/.test(normalized)
  ) {
    return 2;
  }
  // Fast / flash / lite / nano / v3 models -> 1x credit
  return 1;
}

export function inferDefaultModelMultiplier(modelId) {
  return inferDefaultModelUnits(modelId);
}

export function classifyModelWeightTier(units) {
  if (units <= 0) return { tier: "free", label: "限免", units: 0, examples: [] };
  if (units >= 3.1 || units >= 5) return AI_MODEL_WEIGHT_TIERS.flagship;
  if (units >= 1.5 || units >= 2) return AI_MODEL_WEIGHT_TIERS.balanced;
  return AI_MODEL_WEIGHT_TIERS.fast;
}

export function formatCredits(credits) {
  const n = Number(credits);
  if (!Number.isFinite(n) || n <= 0) return "0";
  const roundedTenths = Math.round(n * 10);
  if (roundedTenths % 10 === 0) {
    return Math.round(roundedTenths / 10).toLocaleString("en-US");
  }
  return (roundedTenths / 10).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function formatMultiplier(multiplier) {
  const n = Number(multiplier);
  if (!Number.isFinite(n) || n <= 0) return "限免";
  const roundedTenths = Math.round(n * 10);
  if (roundedTenths === 0) return "限免";
  return roundedTenths % 10 === 0 ? `${roundedTenths / 10}x` : `${(roundedTenths / 10).toFixed(1)}x`;
}

export function formatStorageQuota(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return "无云盘空间";
  const gb = 1024 * 1024 * 1024;
  const mb = 1024 * 1024;
  if (n >= gb) {
    const val = n / gb;
    return Number.isInteger(val) ? `${val} GB` : `${val.toFixed(1)} GB`;
  }
  if (n >= mb) {
    const val = n / mb;
    return Number.isInteger(val) ? `${Math.round(val)} MB` : `${val.toFixed(1)} MB`;
  }
  const kb = n / 1024;
  return kb >= 1 ? `${Math.round(kb)} KB` : `${Math.round(n)} B`;
}

const MB = 1024 * 1024;
const GB = 1024 * 1024 * 1024;

export const AI_SUBSCRIPTION_PRESETS = Object.freeze([
  Object.freeze({
    sku: "xuanyu-ai-go-monthly",
    tierKey: "go",
    cycle: "monthly",
    name: "玄语 AI Go · 月卡",
    shortName: "Go",
    tagline: "日常使用",
    description: "日常高频使用之选。含 7,500 积分/月（按模型倍率消耗，当月有效不结转），赠送 500 MB 专属云盘空间（支持典籍自定义上传云端保存），含 Free 全部模型体验。",
    amountFen: 1900,
    durationDays: 30,
    dailyUnits: 250,
    monthlyCredits: 7500,
    cloudStorageBytes: 500 * MB,
    cloudStorageLabel: "500 MB",
    productType: "AI_ONLY",
    badge: "日常首选",
    monthlyEquivalentYuan: "19",
    monthlyReferenceYuan: "19",
    legacyNames: Object.freeze(["玄语 AI 基础会员 · 月卡"]),
  }),
  Object.freeze({
    sku: "xuanyu-ai-go-yearly",
    tierKey: "go",
    cycle: "yearly",
    name: "玄语 AI Go · 年卡",
    shortName: "Go",
    tagline: "日常使用",
    description: "年付 8 折（合 ¥15.2/月，按年计费 ¥182）。每月到账 7,500 积分（当月有效不结转），附带 500 MB 专属云盘空间（支持典籍自定义上传云端保存）。",
    amountFen: 18200,
    durationDays: 365,
    dailyUnits: 250,
    monthlyCredits: 7500,
    cloudStorageBytes: 500 * MB,
    cloudStorageLabel: "500 MB",
    productType: "AI_ONLY",
    badge: "年付 8 折",
    monthlyEquivalentYuan: "15.2",
    monthlyReferenceYuan: "19",
    legacyNames: Object.freeze(["玄语 AI 基础会员 · 年卡"]),
  }),
  Object.freeze({
    sku: "xuanyu-ai-plus-monthly",
    tierKey: "plus",
    cycle: "monthly",
    name: "玄语 AI Plus · 月卡",
    shortName: "Plus",
    tagline: "效率升级",
    description: "效率升级之选。含 22,500 积分/月（3 倍 Go 积分，按模型倍率消耗），赠送 2 GB 专属云盘空间（支持 TXT / MD / PDF / EPUB 自定义典籍云端保存与同步）。",
    amountFen: 4900,
    durationDays: 30,
    dailyUnits: 750,
    monthlyCredits: 22500,
    cloudStorageBytes: 2 * GB,
    cloudStorageLabel: "2 GB",
    productType: "AI_ONLY",
    badge: "优选",
    monthlyEquivalentYuan: "49",
    monthlyReferenceYuan: "49",
    legacyNames: Object.freeze(["玄语 AI 高阶会员 · 月卡"]),
  }),
  Object.freeze({
    sku: "xuanyu-ai-plus-yearly",
    tierKey: "plus",
    cycle: "yearly",
    name: "玄语 AI Plus · 年卡",
    shortName: "Plus",
    tagline: "效率升级",
    description: "年付 8 折（合 ¥39.2/月，按年计费 ¥470）。每月到账 22,500 积分（3 倍 Go 积分），附带 2 GB 专属云盘空间（支持 TXT / MD / PDF / EPUB 云端藏书）。",
    amountFen: 47000,
    durationDays: 365,
    dailyUnits: 750,
    monthlyCredits: 22500,
    cloudStorageBytes: 2 * GB,
    cloudStorageLabel: "2 GB",
    productType: "AI_ONLY",
    badge: "年付 8 折",
    monthlyEquivalentYuan: "39.2",
    monthlyReferenceYuan: "49",
    legacyNames: Object.freeze(["玄语 AI 高阶会员 · 年卡"]),
  }),
  Object.freeze({
    sku: "xuanyu-ai-pro-monthly",
    tierKey: "pro",
    cycle: "monthly",
    name: "玄语 AI Pro · 月卡",
    shortName: "Pro",
    tagline: "专业优选",
    description: "专业重度研究之选。含 54,000 积分/月（超 7 倍 Go 积分，按模型倍率消耗），赠送 10 GB 专属云盘空间（海量古籍文献、PDF/EPUB 云端长期归档）。",
    amountFen: 9900,
    durationDays: 30,
    dailyUnits: 1800,
    monthlyCredits: 54000,
    cloudStorageBytes: 10 * GB,
    cloudStorageLabel: "10 GB",
    productType: "AI_ONLY",
    badge: "旗舰",
    monthlyEquivalentYuan: "99",
    monthlyReferenceYuan: "99",
    legacyNames: Object.freeze([]),
  }),
  Object.freeze({
    sku: "xuanyu-ai-pro-yearly",
    tierKey: "pro",
    cycle: "yearly",
    name: "玄语 AI Pro · 年卡",
    shortName: "Pro",
    tagline: "专业优选",
    description: "年付 8 折（合 ¥79.2/月，按年计费 ¥950）。每月到账 54,000 积分（超 7 倍 Go 积分），附带 10 GB 专属云盘空间，畅享全音色播报、会员精选皮肤与典藏买断 8 折。",
    amountFen: 95000,
    durationDays: 365,
    dailyUnits: 1800,
    monthlyCredits: 54000,
    cloudStorageBytes: 10 * GB,
    cloudStorageLabel: "10 GB",
    productType: "AI_ONLY",
    badge: "年付 8 折",
    monthlyEquivalentYuan: "79.2",
    monthlyReferenceYuan: "99",
    legacyNames: Object.freeze([]),
  }),
]);

/**
 * Long-lived (365-day) pay-as-you-go credit top-up packs (Track C).
 * Deducted automatically only after monthly free/subscription pools are exhausted.
 */
export const AI_TOPUP_PRESETS = Object.freeze([
  Object.freeze({
    sku: "xuanyu-topup-6000",
    name: "算力与语音轻享加油包 · 6,000 积分",
    shortName: "6,000 积分加油包",
    tagline: "365 天长效 · 随用随扣",
    description: "含 6,000 通用积分（支持全部云端模型与语音问策/TTS 朗读），365 天有效，优先消耗月度积分池，用超自动顺延抵扣。",
    amountFen: 1500,
    durationDays: 365,
    credits: 6000,
    kind: "general_credits",
    productType: "TOPUP_PACK",
    badge: "灵活补充",
  }),
  Object.freeze({
    sku: "xuanyu-topup-18000",
    name: "算力与语音畅享加油包 · 18,000 积分",
    shortName: "18,000 积分加油包",
    tagline: "365 天长效 · 加量更省",
    description: "含 18,000 通用积分（支持全部云端模型与多音色语音播报），365 天有效，适合高频深度研盘或不想包月的灵活体验。",
    amountFen: 3900,
    durationDays: 365,
    credits: 18000,
    kind: "general_credits",
    productType: "TOPUP_PACK",
    badge: "超值长效",
  }),
]);

/** Build an AiProductRule { dailyUnits, modelUnits } for a preset and model weight map. */
export function buildPresetRule(dailyUnits, modelWeights) {
  const entries = Object.entries(modelWeights)
    .filter(([id, units]) => typeof id === "string" && id.trim().length > 0 && typeof units === "number" && Number.isFinite(units) && units >= 0)
    .map(([id, units]) => [id.trim(), Math.min(Math.max(1, Math.round(units)), dailyUnits)])
    .sort(([a], [b]) => a.localeCompare(b));
  return {
    dailyUnits,
    modelUnits: Object.fromEntries(entries),
  };
}
