export type BrowserAssetGroup = "core" | "history";

export interface BrowserAsset {
  url: string;
  size: number;
  sha256: string;
}

export interface BrowserAssetDelta extends BrowserAsset {
  fromSha256: string;
  fromSize: number;
}

export interface HistoricalAsset extends BrowserAsset {
  files: { name: string; offset: number; size: number }[];
}

export interface DataPackAsset extends HistoricalAsset {
  id: string;
}

export interface BrowserCalculationAssets {
  wasm: BrowserAsset & { deltas?: BrowserAssetDelta[] };
  ephemeris: (BrowserAsset & { name: string })[];
  extendedEphemeris?: { bundles: HistoricalAsset[]; legacy?: HistoricalAsset };
  dataPacks?: DataPackAsset[];
  engineVersion?: string;
  catalogVersion?: string;
  sourceUrl?: string;
}

declare const __XUANYU_BROWSER_CALCULATION__: BrowserCalculationAssets | null;

export const browserCalculationAssets = typeof __XUANYU_BROWSER_CALCULATION__ === "undefined"
  ? null : __XUANYU_BROWSER_CALCULATION__;

export function calculationCacheName(root: string): string {
  return "xuanyu-engine-" + encodeURIComponent(new URL(root).pathname);
}

export function assetsForGroup(assets: BrowserCalculationAssets, group: BrowserAssetGroup): BrowserAsset[] {
  return group === "core" ? [assets.wasm, ...assets.ephemeris] : assets.extendedEphemeris?.bundles ?? [];
}
