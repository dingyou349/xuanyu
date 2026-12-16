import {
  inferModelCapabilities,
  type ModelCapabilityContext,
} from '../../../shared/ai/model-capabilities';

export interface ModelCapabilityBadgesProps {
  modelId: string;
  context?: ModelCapabilityContext;
  /** Maximum number of badges rendered inline to keep rows calm and scannable. */
  max?: number;
  compact?: boolean;
  className?: string;
  /** Capability IDs already shown by an upstream metadata pill (e.g. `['reasoning']`). */
  exclude?: readonly string[];
}

/**
 * Crisp Horological-Codex capability pills (`免费` / `推理` / `长上下文` / `工具` / `视觉`)
 * shared across Custom Provider setup, Unified Model Picker, and Regenerate menu.
 */
export function ModelCapabilityBadges({
  modelId,
  context,
  max = 3,
  compact = false,
  className = '',
  exclude,
}: ModelCapabilityBadgesProps) {
  const excluded = exclude?.length ? new Set(exclude) : null;
  const badges = inferModelCapabilities(modelId, context)
    .filter(badge => !excluded?.has(badge.id))
    .slice(0, max);
  if (!badges.length) return null;

  return (
    <span className={`xy-model-cap-list${compact ? ' is-compact' : ''}${className ? ` ${className}` : ''}`}>
      {badges.map(badge => (
        <span
          key={badge.id}
          className={`xy-model-cap-pill is-${badge.id}`}
          title={badge.title}
        >
          {badge.label}
        </span>
      ))}
    </span>
  );
}
