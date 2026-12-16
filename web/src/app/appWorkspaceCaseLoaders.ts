import type { TechniqueSnapshotRecord } from "../ai/techniqueSnapshots";
import type { Chart } from "../types";

export type CaseArchiveResolver = (chart: Chart, snapshot: TechniqueSnapshotRecord | null) => Chart;
export type SnapshotResolver = (key: string, chart: unknown) => TechniqueSnapshotRecord | null;

let cachedTaiyiArchive: CaseArchiveResolver | null = null;
let cachedSanshiArchive: CaseArchiveResolver | null = null;
let cachedResolveSnapshot: SnapshotResolver | null = null;

export function getCachedTaiyiArchive(): CaseArchiveResolver | null {
  return cachedTaiyiArchive;
}

export function getCachedSanshiArchive(): CaseArchiveResolver | null {
  return cachedSanshiArchive;
}

export function getCachedSnapshotResolver(): SnapshotResolver | null {
  return cachedResolveSnapshot;
}

export async function loadSnapshotResolver(): Promise<SnapshotResolver> {
  if (!cachedResolveSnapshot) {
    cachedResolveSnapshot = (await import("../ai/techniqueSnapshots")).resolveTechniqueSnapshotForChart;
  }
  return cachedResolveSnapshot;
}

export async function loadTaiyiArchive(): Promise<CaseArchiveResolver> {
  if (!cachedTaiyiArchive) {
    const [mod] = await Promise.all([
      import("../platform/taiyi/case"),
      loadSnapshotResolver(),
    ]);
    cachedTaiyiArchive = mod.taiyiCaseForArchive;
  }
  return cachedTaiyiArchive;
}

export async function loadSanshiArchive(): Promise<CaseArchiveResolver> {
  if (!cachedSanshiArchive) {
    const [mod] = await Promise.all([
      import("../platform/sanshiCase"),
      loadSnapshotResolver(),
    ]);
    cachedSanshiArchive = mod.sanshiCaseForArchive;
  }
  return cachedSanshiArchive;
}
