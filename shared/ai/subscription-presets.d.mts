export type AiModelWeightTierKey = "free" | "fast" | "balanced" | "flagship";

export interface AiModelWeightTierMeta {
  readonly tier: AiModelWeightTierKey;
  readonly label: string;
  readonly units: number;
  readonly examples: readonly string[];
}

export interface AiSubscriptionPreset {
  readonly sku: string;
  readonly tierKey: "go" | "plus" | "pro";
  readonly cycle: "monthly" | "yearly";
  readonly name: string;
  readonly shortName: string;
  readonly description: string;
  readonly amountFen: number;
  readonly durationDays: number;
  readonly dailyUnits: number;
  readonly monthlyCredits: number;
  readonly cloudStorageBytes: number;
  readonly cloudStorageLabel: string;
  readonly productType: "AI_ONLY" | "MEMBERSHIP";
  readonly badge: string;
  readonly tagline: string;
  readonly monthlyEquivalentYuan: string;
  readonly monthlyReferenceYuan: string;
  readonly legacyNames?: readonly string[];
}

export interface AiTopupPreset {
  readonly sku: string;
  readonly name: string;
  readonly shortName: string;
  readonly tagline: string;
  readonly description: string;
  readonly amountFen: number;
  readonly durationDays: number;
  readonly credits: number;
  readonly kind: "general_credits" | "realtime_voice_seconds";
  readonly productType: "TOPUP_PACK";
  readonly badge: string;
}

export declare const AI_FREE_DAILY_UNITS: number;
export declare const AI_FREE_MONTHLY_CREDITS: number;
export declare const AI_FREE_PROMO_LABEL: string;
export declare const AI_FREE_CLOUD_STORAGE_BYTES: number;
export declare const AI_CREDIT_PRECISION: number;
export declare const VOICE_TTS_CHARS_PER_CREDIT: number;
export declare const VOICE_STT_CREDITS_PER_TURN: number;
export declare const AI_MODEL_WEIGHT_TIERS: Readonly<Record<Exclude<AiModelWeightTierKey, "free">, AiModelWeightTierMeta>>;
export declare const AI_SUBSCRIPTION_PRESETS: readonly AiSubscriptionPreset[];
export declare const AI_TOPUP_PRESETS: readonly AiTopupPreset[];

export declare function inferDefaultModelUnits(modelId: string): number;
export declare function inferDefaultModelMultiplier(modelId: string): number;
export declare function classifyModelWeightTier(units: number): AiModelWeightTierMeta;
export declare function formatCredits(credits: number): string;
export declare function formatMultiplier(multiplier: number): string;
export declare function formatStorageQuota(bytes: number): string;
export declare function buildPresetRule(
  dailyUnits: number,
  modelWeights: Readonly<Record<string, number>>,
): { dailyUnits: number; modelUnits: Record<string, number> };
