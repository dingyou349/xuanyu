import { SUPPORTED_TECHNIQUES } from '../aiTechniqueContext';
import { ANALYSIS_CASE_TECHNIQUES, getTechniqueAliasList } from './originalTechniqueRegistry';

/** Map the stored application kind to its corresponding AI case technique. */
export function caseDefaultTechnique(kind: unknown, settings?: unknown): string | null {
  if (typeof kind !== 'string' || !kind) return null;
  const savedModule = settings && typeof settings === 'object' && !Array.isArray(settings)
    ? (settings as Record<string, unknown>).module : null;
  const sourceKind = typeof savedModule === 'string' && ANALYSIS_CASE_TECHNIQUES.includes(savedModule)
    ? savedModule : ({ 'liureng-gods': 'liureng', sanshi: 'sanshiunited', lingqijing: 'lingqi', wangji: 'huangji' } as Record<string, string>)[kind] || kind;
  return SUPPORTED_TECHNIQUES.find(item => getTechniqueAliasList(item.originalKey || item.key).includes(sourceKind))?.key || null;
}
