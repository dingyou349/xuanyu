import { ORIGINAL_COVERED_BY_CORE, type TechniqueDefinition } from '../aiTechniqueContext';
import { originalTechniqueLabel } from './originalTechniqueRegistry';

// The compact mount menu and the detailed checklist use the same reference names.
// These local-only entries expose separately selectable portions of a reference technique.
const detailParents: Record<string, string> = {
  aspects: 'astrochart',
  dignities: 'astrochart',
  dayun: 'bazi',
  sihua: 'ziwei',
  nakshatra: 'indiachart',
  dasha: 'indiachart',
};
const referenceKeyByCore = new Map(
  Object.entries(ORIGINAL_COVERED_BY_CORE).map(([referenceKey, coreKey]) => [coreKey, referenceKey]),
);

export function mountTechniqueDisplayName(technique: TechniqueDefinition): string {
  const referenceKey = referenceKeyByCore.get(technique.key) ?? technique.originalKey;
  if (referenceKey) return originalTechniqueLabel(referenceKey);
  const parentKey = detailParents[technique.key];
  return parentKey ? `${originalTechniqueLabel(parentKey)}（${technique.name}）` : technique.name;
}
