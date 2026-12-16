export interface CosmeticLoadout {
  globalThemeSku: string;
  tarotBundleSku: string;
  astroWheelSku: string;
  easternBoardSku: string;
  posterTemplateSku: string;
  voicePackSku: string;
  customSealText: string;
}

export interface DecoratedCosmeticItem {
  sku: string;
  category: string;
  title: string;
  subtitle?: string;
  priceFen: number;
  effectivePriceFen: number;
  owned: boolean;
  memberIncluded: boolean;
  usable: boolean;
  previewToken?: string;
  swatches?: readonly string[];
}

export interface CosmeticSnapshot {
  loaded: boolean;
  activeTier: string;
  hasMemberDiscount: boolean;
  items: readonly DecoratedCosmeticItem[];
  loadout: CosmeticLoadout;
  tryOn: Partial<CosmeticLoadout>;
  effectiveLoadout: CosmeticLoadout;
  activeTryOnItems: readonly DecoratedCosmeticItem[];
}

export const EMPTY_LOADOUT: CosmeticLoadout = {
  globalThemeSku: "",
  tarotBundleSku: "",
  astroWheelSku: "",
  easternBoardSku: "",
  posterTemplateSku: "",
  voicePackSku: "",
  customSealText: "",
};

const SNAPSHOT: CosmeticSnapshot = {
  loaded: true,
  activeTier: "oss",
  hasMemberDiscount: false,
  items: [],
  loadout: EMPTY_LOADOUT,
  tryOn: {},
  effectiveLoadout: EMPTY_LOADOUT,
  activeTryOnItems: [],
};

export function getCosmeticSnapshot(): CosmeticSnapshot {
  return SNAPSHOT;
}

export function useCosmetics(): CosmeticSnapshot {
  return SNAPSHOT;
}

export function applyCosmeticDomAttributes(_loadout: CosmeticLoadout): void {}
export async function refreshCosmeticCatalog(): Promise<void> {}
export function startCosmeticTryOn(_sku: string, _extra?: string): void {}
export function stopCosmeticTryOn(_category?: string): void {}
export async function equipCosmeticSku(_sku: string, _extra?: string): Promise<void> {}
