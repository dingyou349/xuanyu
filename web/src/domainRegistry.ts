import { FATE_AND_SHUSUAN_METADATA } from "./domain/fateAndShusuanMetadata";
import { ORACLE_AND_COSMOS_METADATA } from "./domain/oracleAndCosmosMetadata";
import type { RealmId, TechniqueMetadataEntry } from "./domain/types";

export type { SubCluster, RealmDefinition } from "./domain/types";
export { METAPHYSICAL_REALMS } from "./domain/realms";
export { getTechniqueShortName } from "./domain/techniqueLabels";

export const TECHNIQUE_METADATA: Record<string, TechniqueMetadataEntry> = {
  ...FATE_AND_SHUSUAN_METADATA,
  ...ORACLE_AND_COSMOS_METADATA,
};

export function getRealmForModule(kind: string): RealmId {
  return TECHNIQUE_METADATA[kind]?.realm ?? "fate";
}

export function getClusterForModule(kind: string): string {
  return TECHNIQUE_METADATA[kind]?.clusterId ?? "natal";
}

// Retained for backward-compatibility if imported
export const HOT_TECHNIQUES = new Set<string>();

export {
  getTechniqueIconGradient,
  getTechniqueThemedStyle,
  TechniqueGlyph,
} from "./components/TechniqueGlyph";
