export type CosmeticCategoryId =
  | "global_theme"
  | "tarot_bundle"
  | "astro_wheel"
  | "eastern_board"
  | "poster_seal"
  | "voice_pack";

export type CosmeticTryOnTarget = "current" | "tarot" | "astrology" | "ziwei" | "export" | "voice";

export interface CosmeticCategoryMeta {
  readonly id: CosmeticCategoryId;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
}

export interface CosmeticCatalogItem {
  readonly sku: string;
  readonly category: CosmeticCategoryId;
  readonly tokenValue: string;
  readonly baseAppearance: "dark" | "light";
  readonly title: string;
  readonly subtitle: string;
  readonly priceFen: number;
  readonly memberDiscountBps: number;
  readonly includedInTiers: readonly string[];
  readonly badge: string;
  readonly swatches: readonly string[];
  readonly tryOnTarget: CosmeticTryOnTarget;
  readonly sortOrder: number;
}

export declare const COSMETIC_MEMBER_DISCOUNT_BPS: number;
export declare const COSMETIC_CATEGORIES: readonly CosmeticCategoryMeta[];
export declare const COSMETIC_CATALOG: readonly CosmeticCatalogItem[];

export declare function findCosmeticBySku(sku: string | null | undefined): CosmeticCatalogItem | null;
export declare function findCosmeticByToken(
  category: CosmeticCategoryId,
  tokenValue: string | null | undefined,
): CosmeticCatalogItem | null;
export declare function computeMemberPriceFen(priceFen: number, memberDiscountBps?: number): number;
export declare function formatYuanFromFen(fen: number): string;
