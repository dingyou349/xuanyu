/**
 * 东西方文明同步时间轴、进阶读书路线、五维技法谱系与世界宗师统一类型与导出门面。
 */
import type { CanonTraditionKey } from "./worldCanonsData";

export interface CivilizationMilestone {
  yearLabel: string;
  title: string;
  summary: string;
  canonId?: string;
  dianjiBookId?: string;
  xuanshiFigureSlug?: string;
  worldMasterId?: string;
}

export interface WorldCivilizationEpoch {
  id: string;
  periodLabel: string;
  spanYears: string;
  title: string;
  theme: string;
  eastLabel: string;
  westLabel: string;
  eastMilestones: readonly CivilizationMilestone[];
  westMilestones: readonly CivilizationMilestone[];
  convergenceNote: string;
  dynastyFilter?: string;
}

export interface ReadingPathStep {
  canonId: string;
  stageLabel: string;
  whyRead: string;
}

export interface DianShiReadingPath {
  id: string;
  title: string;
  subtitle: string;
  tradition: CanonTraditionKey;
  audience: string;
  estimatedTime: string;
  techniqueKind?: string;
  steps: readonly ReadingPathStep[];
}

export interface TechniqueLineageNode {
  era: string;
  label: string;
  detail: string;
  canonId?: string;
  xuanshiFigureSlug?: string;
  worldMasterId?: string;
}

export interface TechniqueLineage {
  id: string;
  name: string;
  tradition: CanonTraditionKey;
  techniqueKind: string;
  chartMenu?: string;
  oneLiner: string;
  originTag: string;
  nodes: readonly TechniqueLineageNode[];
}

export interface WorldMasterProfile {
  id: string;
  name: string;
  originalName: string;
  tradition: CanonTraditionKey;
  region: string;
  lifespan: string;
  eraLabel: string;
  oneLiner: string;
  biography: string;
  keyContributions: readonly string[];
  canonIds: readonly string[];
  xuanshiFigureSlug?: string;
}

export { WORLD_CIVILIZATION_EPOCHS } from "./worldEpochsData";
export { DIANSHI_READING_PATHS, TECHNIQUE_LINEAGES } from "./worldPathsAndLineages";
export { WORLD_MASTERS } from "./worldMastersData";
