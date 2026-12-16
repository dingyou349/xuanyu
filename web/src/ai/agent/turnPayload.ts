import { isSampleProfile } from "../../profile/profileManager";
import type {
  AgentTurnContextPayload,
  AgentTurnRequestInput,
  AgentTurnSubjectPayload,
} from "./types";

const MAX_SOURCE_SIGNATURE_COMPACT_THRESHOLD = 200;
const MAX_GROUNDED_FACTS_WIRE = 32;
const MAX_REQUESTED_DIMENSIONS_WIRE = 16;

function truncateRunes(value: string, maxRunes: number): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const runes = Array.from(trimmed);
  return runes.length <= maxRunes ? trimmed : runes.slice(0, maxRunes).join("");
}

function fnv1a64Hex(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < bytes.length; i += 1) {
    hash ^= BigInt(bytes[i]);
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, "0");
}

export function compactSourceSignature(
  rawSignature: string | undefined,
  kind?: string,
): string | undefined {
  if (!rawSignature) return undefined;
  const trimmed = rawSignature.trim();
  if (!trimmed) return undefined;
  const runes = Array.from(trimmed);
  if (runes.length <= MAX_SOURCE_SIGNATURE_COMPACT_THRESHOLD) {
    return trimmed;
  }
  const safeKind = (kind || "fact").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "fact";
  return `sig:${safeKind}:${runes.length}:${fnv1a64Hex(trimmed)}`;
}

export function buildAgentTurnContextPayload(input: AgentTurnRequestInput): AgentTurnContextPayload {
  const { orchestration, selfProfile, partnerProfile } = input;
  const { plan, groundedFacts } = orchestration;
  const hasPartner = Boolean(partnerProfile && selfProfile && partnerProfile.id !== selfProfile.id);
  const partnerLabel = hasPartner ? truncateRunes(partnerProfile?.name || "", 128) : "";

  const subject: AgentTurnSubjectPayload | undefined = selfProfile
    ? {
        displayName: truncateRunes(selfProfile.name || "命主", 128) || "命主",
        ...(selfProfile.gender ? { gender: truncateRunes(selfProfile.gender, 32) } : {}),
        hasBirth: Boolean(selfProfile.date && selfProfile.time),
        hasPartner,
        ...(partnerLabel ? { partnerLabel } : {}),
        isSample: isSampleProfile(selfProfile),
      }
    : undefined;

  return {
    intent: plan.intent,
    intentLabel: truncateRunes(plan.intentLabel, 128),
    serviceMode: plan.serviceMode,
    primaryStageKind: truncateRunes(plan.primaryStageKind, 64),
    ...(subject ? { subject } : {}),
    groundedFacts: groundedFacts.slice(0, MAX_GROUNDED_FACTS_WIRE).map((fact) => {
      const compactSig = compactSourceSignature(fact.sourceSignature, fact.kind);
      return {
        key: truncateRunes(fact.key, 64),
        label: truncateRunes(fact.label, 128),
        status: fact.status,
        summary: truncateRunes(fact.summary, 8192),
        ...(compactSig ? { sourceSignature: compactSig } : {}),
        ...(fact.kind ? { kind: truncateRunes(fact.kind, 64) } : {}),
        ...(fact.menuId ? { menuId: truncateRunes(fact.menuId, 64) } : {}),
      };
    }),
    requestedDimensions: plan.recommendedTechniques
      .slice(0, MAX_REQUESTED_DIMENSIONS_WIRE)
      .map((t) => truncateRunes(t.key, 64))
      .filter(Boolean),
  };
}
