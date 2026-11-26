export type BrowserAssetGroup = "core" | "history";

export interface BrowserAsset {
  url: string;
  size: number;
  sha256: string;
}

export interface HistoricalAsset extends BrowserAsset {
  files: { name: string; offset: number; size: number }[];
}

export interface BrowserCalculationAssets {
  wasm: BrowserAsset;
  ephemeris: (BrowserAsset & { name: string })[];
  extendedEphemeris?: { bundles: HistoricalAsset[]; legacy?: HistoricalAsset };
  engineVersion?: string;
  catalogVersion?: string;
  sourceUrl?: string;
}

declare const __HOROSA_BROWSER_CALCULATION__: BrowserCalculationAssets | null;

export const browserCalculationAssets = typeof __HOROSA_BROWSER_CALCULATION__ === "undefined"
  ? null : __HOROSA_BROWSER_CALCULATION__;

export function calculationCacheName(root: string): string {
  return "horosa-engine-" + encodeURIComponent(new URL(root).pathname);
}

export function assetsForGroup(assets: BrowserCalculationAssets, group: BrowserAssetGroup): BrowserAsset[] {
  return group === "core" ? [assets.wasm, ...assets.ephemeris] : assets.extendedEphemeris?.bundles ?? [];
}
