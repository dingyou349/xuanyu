import { useSyncExternalStore } from "react";
import {
  COSMETIC_CATALOG,
  computeMemberPriceFen,
  findCosmeticBySku,
  type CosmeticCatalogItem,
  type CosmeticCategoryId,
} from "../../../shared/cosmetics/cosmetic-catalog.mjs";
import { apiV2, getSession } from "../api";
import { isOssEdition } from "../cloudCapabilities";

export interface CosmeticLoadout {
  globalThemeSku: string;
  tarotBundleSku: string;
  astroWheelSku: string;
  easternBoardSku: string;
  posterTemplateSku: string;
  voicePackSku: string;
  customSealText: string;
}

export interface DecoratedCosmeticItem extends CosmeticCatalogItem {
  productId?: string;
  effectivePriceFen: number;
  owned: boolean;
  memberIncluded: boolean;
  usable: boolean;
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

const STORAGE_KEY = "xuanyu.cosmetics.loadout.v1";

type LoadoutSlotKey = keyof Omit<CosmeticLoadout, "customSealText">;

export const CATEGORY_TO_SLOT: Record<CosmeticCategoryId, LoadoutSlotKey> = {
  global_theme: "globalThemeSku",
  tarot_bundle: "tarotBundleSku",
  astro_wheel: "astroWheelSku",
  eastern_board: "easternBoardSku",
  poster_seal: "posterTemplateSku",
  voice_pack: "voicePackSku",
};

function readStoredLoadout(): CosmeticLoadout {
  if (typeof window === "undefined") return { ...EMPTY_LOADOUT };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...EMPTY_LOADOUT };
    const parsed = JSON.parse(raw) as Partial<CosmeticLoadout>;
    return { ...EMPTY_LOADOUT, ...parsed };
  } catch {
    return { ...EMPTY_LOADOUT };
  }
}

function writeStoredLoadout(loadout: CosmeticLoadout) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(loadout));
  } catch {
    /* ignore storage quota errors */
  }
}

function buildDefaultItems(): DecoratedCosmeticItem[] {
  const unlockAll = isOssEdition();
  return COSMETIC_CATALOG.map((item) => ({
    ...item,
    effectivePriceFen: unlockAll ? 0 : item.priceFen,
    owned: unlockAll || item.priceFen === 0,
    memberIncluded: unlockAll || item.priceFen === 0,
    usable: unlockAll || item.priceFen === 0,
  }));
}

function computeSnapshot(
  loaded: boolean,
  activeTier: string,
  hasMemberDiscount: boolean,
  items: readonly DecoratedCosmeticItem[],
  loadout: CosmeticLoadout,
  tryOn: Partial<CosmeticLoadout>,
): CosmeticSnapshot {
  const effectiveLoadout: CosmeticLoadout = {
    globalThemeSku: tryOn.globalThemeSku !== undefined ? tryOn.globalThemeSku : loadout.globalThemeSku,
    tarotBundleSku: tryOn.tarotBundleSku !== undefined ? tryOn.tarotBundleSku : loadout.tarotBundleSku,
    astroWheelSku: tryOn.astroWheelSku !== undefined ? tryOn.astroWheelSku : loadout.astroWheelSku,
    easternBoardSku: tryOn.easternBoardSku !== undefined ? tryOn.easternBoardSku : loadout.easternBoardSku,
    posterTemplateSku: tryOn.posterTemplateSku !== undefined ? tryOn.posterTemplateSku : loadout.posterTemplateSku,
    voicePackSku: tryOn.voicePackSku !== undefined ? tryOn.voicePackSku : loadout.voicePackSku,
    customSealText: tryOn.customSealText !== undefined ? tryOn.customSealText : loadout.customSealText,
  };
  const bySku = new Map(items.map((it) => [it.sku, it]));
  const tryOnList: DecoratedCosmeticItem[] = [];
  for (const slot of Object.values(CATEGORY_TO_SLOT)) {
    const sku = tryOn[slot];
    if (sku) {
      const item = bySku.get(sku);
      if (item) tryOnList.push(item);
    }
  }
  return {
    loaded,
    activeTier,
    hasMemberDiscount,
    items,
    loadout,
    tryOn,
    effectiveLoadout,
    activeTryOnItems: tryOnList,
  };
}

let state: CosmeticSnapshot = computeSnapshot(
  isOssEdition(),
  isOssEdition() ? "oss" : "free",
  false,
  buildDefaultItems(),
  readStoredLoadout(),
  {},
);
const listeners = new Set<() => void>();

export function applyCosmeticDomAttributes(effective: CosmeticLoadout, root: HTMLElement | null = typeof document !== "undefined" ? document.documentElement : null) {
  if (!root) return;
  const globalItem = findCosmeticBySku(effective.globalThemeSku);
  if (globalItem && globalItem.category === "global_theme") {
    root.setAttribute("data-cosmetic-theme", globalItem.tokenValue);
    root.setAttribute("data-cosmetic-appearance", globalItem.baseAppearance);
    root.style.colorScheme = globalItem.baseAppearance;
  } else {
    root.removeAttribute("data-cosmetic-theme");
    root.removeAttribute("data-cosmetic-appearance");
    const baseTheme = root.getAttribute("data-theme");
    if (baseTheme === "ink" || baseTheme === "paper") {
      root.style.colorScheme = baseTheme === "ink" ? "dark" : "light";
    }
  }

  const easternItem = findCosmeticBySku(effective.easternBoardSku);
  if (easternItem && easternItem.category === "eastern_board") {
    root.setAttribute("data-eastern-skin", easternItem.tokenValue);
  } else {
    root.removeAttribute("data-eastern-skin");
  }

  const astroItem = findCosmeticBySku(effective.astroWheelSku);
  if (astroItem && astroItem.category === "astro_wheel") {
    root.setAttribute("data-astro-skin", astroItem.tokenValue);
  } else {
    root.removeAttribute("data-astro-skin");
  }

  const tarotItem = findCosmeticBySku(effective.tarotBundleSku);
  if (tarotItem && tarotItem.category === "tarot_bundle") {
    root.setAttribute("data-tarot-skin", tarotItem.tokenValue);
  } else {
    root.removeAttribute("data-tarot-skin");
  }
}

function emit(next: CosmeticSnapshot) {
  state = next;
  applyCosmeticDomAttributes(state.effectiveLoadout);
  for (const listener of listeners) listener();
}

function mergeServerCatalog(resp: {
  activeTier?: string;
  hasMemberDiscount?: boolean;
  items?: Array<Partial<DecoratedCosmeticItem> & { sku: string }>;
  loadout?: Partial<CosmeticLoadout> | null;
}) {
  const tier = resp.activeTier || "free";
  const hasMemberDiscount = Boolean(resp.hasMemberDiscount);
  const serverBySku = new Map((resp.items ?? []).map((it) => [it.sku, it]));
  const items: DecoratedCosmeticItem[] = COSMETIC_CATALOG.map((base) => {
    const srv = serverBySku.get(base.sku);
    const owned = srv?.owned ?? base.priceFen === 0;
    const memberIncluded = srv?.memberIncluded ?? base.includedInTiers.includes(tier);
    const usable = srv?.usable ?? (base.priceFen === 0 || owned || memberIncluded);
    const effectivePriceFen =
      srv?.effectivePriceFen ??
      (hasMemberDiscount ? computeMemberPriceFen(base.priceFen, base.memberDiscountBps) : base.priceFen);
    return {
      ...base,
      productId: srv?.productId,
      owned,
      memberIncluded,
      usable,
      effectivePriceFen,
    };
  });
  const nextLoadout: CosmeticLoadout = resp.loadout
    ? { ...EMPTY_LOADOUT, ...resp.loadout }
    : state.loadout;
  // Drop any try-on entries that have now been unlocked & equipped.
  const nextTryOn: Partial<CosmeticLoadout> = { ...state.tryOn };
  for (const slot of Object.values(CATEGORY_TO_SLOT)) {
    const sku = nextTryOn[slot];
    if (sku && items.find((it) => it.sku === sku)?.usable && nextLoadout[slot] === sku) {
      delete nextTryOn[slot];
    }
  }
  writeStoredLoadout(nextLoadout);
  emit(computeSnapshot(true, tier, hasMemberDiscount, items, nextLoadout, nextTryOn));
}

export async function refreshCosmeticCatalog(): Promise<void> {
  if (isOssEdition()) {
    emit(computeSnapshot(true, "oss", false, buildDefaultItems(), state.loadout, {}));
    return;
  }
  try {
    const resp = await apiV2<{
      activeTier?: string;
      hasMemberDiscount?: boolean;
      items?: Array<Partial<DecoratedCosmeticItem> & { sku: string }>;
      loadout?: Partial<CosmeticLoadout> | null;
    }>("/cosmetics/catalog");
    mergeServerCatalog(resp);
  } catch {
    emit(computeSnapshot(true, state.activeTier, state.hasMemberDiscount, state.items, state.loadout, state.tryOn));
  }
}

export function startCosmeticTryOn(sku: string): DecoratedCosmeticItem | null {
  const item = state.items.find((it) => it.sku === sku) ?? null;
  if (!item) return null;
  const slot = CATEGORY_TO_SLOT[item.category];
  const nextTryOn = { ...state.tryOn, [slot]: item.sku };
  emit(computeSnapshot(state.loaded, state.activeTier, state.hasMemberDiscount, state.items, state.loadout, nextTryOn));
  return item;
}

export function stopCosmeticTryOn(category?: CosmeticCategoryId): void {
  if (!category) {
    emit(computeSnapshot(state.loaded, state.activeTier, state.hasMemberDiscount, state.items, state.loadout, {}));
    return;
  }
  const slot = CATEGORY_TO_SLOT[category];
  const nextTryOn = { ...state.tryOn };
  delete nextTryOn[slot];
  emit(computeSnapshot(state.loaded, state.activeTier, state.hasMemberDiscount, state.items, state.loadout, nextTryOn));
}

export async function equipCosmeticSku(sku: string): Promise<"equipped" | "tryon" | "error"> {
  const item = state.items.find((it) => it.sku === sku);
  if (!item) return "error";
  if (!item.usable) {
    startCosmeticTryOn(sku);
    return "tryon";
  }
  const slot = CATEGORY_TO_SLOT[item.category];
  const nextLoadout: CosmeticLoadout = { ...state.loadout, [slot]: sku };
  const nextTryOn = { ...state.tryOn };
  delete nextTryOn[slot];
  writeStoredLoadout(nextLoadout);
  emit(computeSnapshot(state.loaded, state.activeTier, state.hasMemberDiscount, state.items, nextLoadout, nextTryOn));
  if (!isOssEdition() && getSession()) {
    try {
      await apiV2<CosmeticLoadout>("/me/cosmetics/loadout", "PUT", nextLoadout);
    } catch {
      /* keep local preference when offline */
    }
  }
  return "equipped";
}

export async function clearCosmeticCategory(category: CosmeticCategoryId): Promise<void> {
  const slot = CATEGORY_TO_SLOT[category];
  const nextLoadout: CosmeticLoadout = { ...state.loadout, [slot]: "" };
  const nextTryOn = { ...state.tryOn };
  delete nextTryOn[slot];
  writeStoredLoadout(nextLoadout);
  emit(computeSnapshot(state.loaded, state.activeTier, state.hasMemberDiscount, state.items, nextLoadout, nextTryOn));
  if (!isOssEdition() && getSession()) {
    try {
      await apiV2<CosmeticLoadout>("/me/cosmetics/loadout", "PUT", nextLoadout);
    } catch {
      /* ignore */
    }
  }
}

export async function saveCustomSealText(text: string): Promise<boolean> {
  const clean = text.trim().slice(0, 6);
  const sealItem = state.items.find((it) => it.sku === "seal-custom-vermilion");
  if (clean && !isOssEdition() && !sealItem?.usable) {
    const nextTryOn = { ...state.tryOn, customSealText: clean, posterTemplateSku: state.effectiveLoadout.posterTemplateSku || "seal-custom-vermilion" };
    emit(computeSnapshot(state.loaded, state.activeTier, state.hasMemberDiscount, state.items, state.loadout, nextTryOn));
    return false;
  }
  const nextLoadout: CosmeticLoadout = { ...state.loadout, customSealText: clean };
  const nextTryOn = { ...state.tryOn };
  delete nextTryOn.customSealText;
  writeStoredLoadout(nextLoadout);
  emit(computeSnapshot(state.loaded, state.activeTier, state.hasMemberDiscount, state.items, nextLoadout, nextTryOn));
  if (!isOssEdition() && getSession()) {
    try {
      await apiV2<CosmeticLoadout>("/me/cosmetics/loadout", "PUT", nextLoadout);
    } catch {
      /* ignore */
    }
  }
  return true;
}

export async function devGrantCosmeticSku(sku: string): Promise<boolean> {
  try {
    const resp = await apiV2<{
      activeTier?: string;
      hasMemberDiscount?: boolean;
      items?: Array<Partial<DecoratedCosmeticItem> & { sku: string }>;
      loadout?: Partial<CosmeticLoadout> | null;
    }>("/cosmetics/dev-grant", "POST", { sku });
    mergeServerCatalog(resp);
    await equipCosmeticSku(sku);
    return true;
  } catch {
    return false;
  }
}

export function resetCosmeticStoreForTests() {
  emit(
    computeSnapshot(
      isOssEdition(),
      isOssEdition() ? "oss" : "free",
      false,
      buildDefaultItems(),
      { ...EMPTY_LOADOUT },
      {},
    ),
  );
}

export function getCosmeticSnapshot(): CosmeticSnapshot {
  return state;
}

export function subscribeCosmetics(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCosmetics(): CosmeticSnapshot {
  return useSyncExternalStore(subscribeCosmetics, getCosmeticSnapshot, getCosmeticSnapshot);
}
