import { useEffect, useRef, useState, type ReactNode, type UIEvent } from "react";
import { preferredScrollBehavior } from "@/design/motion";
import { resolveProviderIconForConfig } from "../../../../shared/ai/model-capabilities";
import type { ChatMessage, CustomApiProfile } from "../../aiModelService";
import type { AiAgentStep } from "../AiAgentRun";
import { questionBefore } from "../aiReview";
import type { CelestialCitationContext } from "../celestialCitations";
import { followupQuestions } from "../followupQuestions";
import { originalTechniqueLabel } from "../originalTechniqueRegistry";
import { readProvenanceEntries } from "../provenanceStore";
import { readTurnEvidence, type TurnEvidenceEntry } from "../turnEvidence";

const TECHNIQUE_LABELS: Record<string, string> = {
  natal: "本命星盘坐标",
  aspects: "相位格局",
  dignities: "古典尊贵力量",
  firdaria: "法达星限",
  profection: "小限年法",
  solarreturn: "太阳返照",
  zodiacalrelease: "黄道释放",
  bazi: "四柱八字神煞",
  dayun: "大运流年",
  ziwei: "紫微斗数命身格局",
  sihua: "生年与流运四化",
  qizheng: "七政四余",
  vedic: "印度吠陀九曜",
  nakshatra: "吠陀二十七月宿",
  dasha: "达夏运限",
  liuyao: "周易六爻纳甲",
  qimen: "奇门遁甲格局",
  taiyi: "太乙神数",
  jinkou: "大六壬金口诀",
};

export function getDynamicSubtitle(selectedTechniques: string[] = []): string {
  if (!selectedTechniques || selectedTechniques.length === 0) {
    return "尚未选择技法。可以先关联命盘并选择技法，或直接输入问题。";
  }

  const orderedKnownKeys = Object.keys(TECHNIQUE_LABELS).filter((k) => selectedTechniques.includes(k));
  const customKeys = selectedTechniques.filter((k) => !TECHNIQUE_LABELS[k]);
  const matchedKeys = [...orderedKnownKeys, ...customKeys];
  const labels = matchedKeys.map((k) => TECHNIQUE_LABELS[k] || originalTechniqueLabel(k));

  let techniqueClause = "";
  if (labels.length === 1) techniqueClause = labels[0];
  else if (labels.length === 2) techniqueClause = `${labels[0]}与${labels[1]}`;
  else if (labels.length === 3) techniqueClause = `${labels[0]}、${labels[1]}与${labels[2]}`;
  else if (labels.length === 4) techniqueClause = `${labels[0]}、${labels[1]}、${labels[2]}与${labels[3]}`;
  else techniqueClause = `${labels.slice(0, 3).join("、")}等 ${labels.length} 门学术技法`;

  return `已选择${techniqueClause}。发送前可查看实际取得的结果，未提供的内容不会作为盘面事实。`;
}

export const NOVICE_MASTER_PROMPT =
  "请结合我已载入的生辰命盘（八字、星盘与紫微斗数），用清晰晓畅的语言为我撰写一份人生命盘全景总览。重点涵盖5个维度：\n1. 【性格底色与隐藏天赋】：我最核心的优势与特质是什么？\n2. 【事业与财富发力点】：我更适合走稳健路线还是自由/创业？靠什么方式最聚财？\n3. 【命中正缘与婚恋】：我未来伴侣的大致特征、相遇时机与相处建议；\n4. 【核心避坑雷区】：我在心态、人际或财务上最须留意的短板是什么？\n5. 【日常开运锦囊】：适合我的穿搭色彩、方位与身心调理建议。\n请不用堆砌晦涩玄学术语，用温暖、有条理、有实操指导意义的语言娓娓道来。";

export function useHydratedEvidenceMap(
  chatMessages: ChatMessage[],
  evidenceOwner?: string,
): Record<string, TurnEvidenceEntry[]> {
  const [hydratedEvidenceMap, setHydratedEvidenceMap] = useState<Record<string, TurnEvidenceEntry[]>>({});

  useEffect(() => {
    if (!evidenceOwner) return undefined;
    const targets: string[] = [];
    for (const msg of chatMessages) {
      if (msg.role !== "assistant") continue;
      const variantCount = msg.variants?.length ?? 0;
      const activeIdx =
        variantCount > 1
          ? Math.max(0, Math.min(variantCount - 1, msg.activeVariantIndex ?? variantCount - 1))
          : 0;
      const activeVar = variantCount > 1 ? msg.variants?.[activeIdx] : msg.variants?.[0];
      const prov = activeVar?.provenance ?? msg.provenance;
      if (!prov?.evidenceBundleId || prov.evidenceCount <= 0) continue;
      const cacheKey = `${evidenceOwner}::${prov.evidenceBundleId}`;
      if (hydratedEvidenceMap[cacheKey] || readTurnEvidence(evidenceOwner, prov.evidenceBundleId).length > 0) {
        continue;
      }
      targets.push(prov.evidenceBundleId);
    }
    if (!targets.length) return undefined;
    let active = true;
    void Promise.all(
      targets.map(async (bundleId) => ({
        bundleId,
        entries: await readProvenanceEntries(evidenceOwner, bundleId).catch(() => []),
      })),
    ).then((results) => {
      if (!active) return;
      const updates: Record<string, TurnEvidenceEntry[]> = {};
      for (const { bundleId, entries } of results) {
        if (entries.length > 0) {
          updates[`${evidenceOwner}::${bundleId}`] = entries.map((e) => ({
            id: e.id,
            shortCode: e.shortCode,
            kind: e.kind,
            label: e.label,
            text: e.text,
            fullText: e.fullText,
            selectedExcerpt: e.selectedExcerpt,
            anchor: e.anchor,
            techniqueKey: e.techniqueKey,
            toolName: e.toolName,
            rawChars: e.rawChars,
          }));
        }
      }
      if (Object.keys(updates).length > 0) {
        setHydratedEvidenceMap((prev) => ({ ...prev, ...updates }));
      }
    });
    return () => {
      active = false;
    };
  }, [chatMessages, evidenceOwner, hydratedEvidenceMap]);

  return hydratedEvidenceMap;
}

export function buildConfiguredCustomModels(providers: CustomApiProfile[]) {
  return providers.flatMap((provider) => {
    if (!provider.config.endpoint.trim()) return [];
    return provider.models.map((modelId) => ({
      providerId: provider.id,
      providerName: provider.name,
      endpoint: provider.config.endpoint,
      protocol: provider.config.providerPreset,
      modelId,
      icon: resolveProviderIconForConfig({
        endpoint: provider.config.endpoint,
        protocol: provider.config.providerPreset,
        name: provider.name,
        model: modelId,
      }),
    }));
  });
}

export function resolveAssistantMessageContext(args: {
  msg: ChatMessage;
  index: number;
  chatMessages: ChatMessage[];
  isStreaming: boolean;
  evidenceOwner?: string;
  hydratedEvidenceMap: Record<string, TurnEvidenceEntry[]>;
  canFollowup: boolean;
  structuredFollowups?: string[];
}) {
  const { msg, index, chatMessages, evidenceOwner, hydratedEvidenceMap, canFollowup, structuredFollowups } = args;
  const suggestions =
    canFollowup && !structuredFollowups?.length
      ? followupQuestions(questionBefore(chatMessages, index)?.message.content || "", msg).slice(0, 3)
      : [];

  const variantCount = msg.variants?.length ?? 0;
  const activeVariantIdx =
    variantCount > 1
      ? Math.max(0, Math.min(variantCount - 1, msg.activeVariantIndex ?? variantCount - 1))
      : 0;
  const activeVariant = variantCount > 1 ? msg.variants?.[activeVariantIdx] : msg.variants?.[0];
  const effectiveProvenance = activeVariant?.provenance ?? msg.provenance;
  const bundleId = effectiveProvenance?.evidenceBundleId || activeVariant?.id || msg.id;
  const hasEvidenceMarker =
    /【(?:本机)?依据:|[\[【]\s*E[1-9][0-9]?(?:\s*[,，、]\s*E?[1-9][0-9]?)*\s*[\]】]/i.test(msg.content) ||
    Boolean(effectiveProvenance && effectiveProvenance.evidenceCount > 0);
  const evidence: TurnEvidenceEntry[] =
    evidenceOwner && hasEvidenceMarker
      ? (() => {
          const primary = readTurnEvidence(evidenceOwner, bundleId);
          if (primary.length > 0) return primary;
          if (bundleId !== msg.id) {
            const fallback = readTurnEvidence(evidenceOwner, msg.id);
            if (fallback.length > 0) return fallback;
          }
          return hydratedEvidenceMap[`${evidenceOwner}::${bundleId}`] ?? [];
        })()
      : [];
  const citationContext: CelestialCitationContext | undefined =
    effectiveProvenance || evidence.length > 0
      ? {
          mountedTechniques: effectiveProvenance?.mountedTechniques,
          evidence,
          chartKind: effectiveProvenance?.chartPremise?.kind,
        }
      : undefined;
  const toolTraces = effectiveProvenance?.toolTraces ?? [];
  const agentSteps: AiAgentStep[] = Array.isArray(msg.agentSteps)
    ? msg.agentSteps.slice(0, 16).flatMap((step, stepIndex) =>
        step &&
        typeof step.label === "string" &&
        (step.state === "sent" || step.state === "approved" || step.state === "denied" || step.state === "error")
          ? [{ id: `${msg.id}-${stepIndex}`, label: step.label.slice(0, 160), state: step.state }]
          : [],
      )
    : [];

  return {
    suggestions,
    variantCount,
    activeVariantIdx,
    effectiveProvenance,
    bundleId,
    evidence,
    citationContext,
    toolTraces,
    agentSteps,
  };
}

export function useChatStreamScroll(args: {
  chatMessages: ChatMessage[];
  isStreaming: boolean;
  streamingText: string;
  streamingReasoning: string;
  agentActivity?: ReactNode;
  awaitingToolDecision: boolean;
}) {
  const { chatMessages, isStreaming, streamingText, streamingReasoning, agentActivity, awaitingToolDecision } = args;
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const followingLatestRef = useRef(true);
  const firstMessageRef = useRef<string | undefined>(undefined);
  const lastUserMessageRef = useRef<string | undefined>(undefined);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);

  useEffect(() => {
    const area = scrollEndRef.current?.closest(".ai-messages-scroll-area");
    if (area instanceof HTMLElement) {
      const hasConversation = chatMessages.length > 0 || isStreaming;
      const firstId = chatMessages[0]?.id;
      const lastUserId = chatMessages.findLast((message) => message.role === "user")?.id;
      if (firstMessageRef.current !== firstId || lastUserMessageRef.current !== lastUserId) {
        followingLatestRef.current = true;
        setShowJumpToLatest(false);
      }
      firstMessageRef.current = firstId;
      lastUserMessageRef.current = lastUserId;
      if (!hasConversation) {
        followingLatestRef.current = true;
        setShowJumpToLatest(false);
      }
      if (hasConversation && !followingLatestRef.current) return;
      const top = hasConversation ? area.scrollHeight : 0;
      if (typeof area.scrollTo === "function") {
        area.scrollTo({
          top,
          behavior: hasConversation && !awaitingToolDecision ? preferredScrollBehavior() : "auto",
        });
      } else {
        area.scrollTop = top;
      }
    }
  }, [chatMessages, isStreaming, streamingText, streamingReasoning, agentActivity, awaitingToolDecision]);

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const area = event.currentTarget;
    const nearBottom = area.scrollHeight - area.clientHeight - area.scrollTop <= 96;
    followingLatestRef.current = nearBottom;
    setShowJumpToLatest(!nearBottom);
  };

  const jumpToLatest = () => {
    const area = scrollEndRef.current?.closest(".ai-messages-scroll-area");
    if (!(area instanceof HTMLElement)) return;
    followingLatestRef.current = true;
    setShowJumpToLatest(false);
    if (typeof area.scrollTo === "function") {
      area.scrollTo({ top: area.scrollHeight, behavior: preferredScrollBehavior() });
    } else {
      area.scrollTop = area.scrollHeight;
    }
  };

  return { scrollEndRef, showJumpToLatest, handleScroll, jumpToLatest };
}
