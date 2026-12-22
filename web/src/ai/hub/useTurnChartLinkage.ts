import { useCallback, useEffect, useRef, useState, type FocusEvent, type MouseEvent, type RefObject } from "react";
import type { ChatMessage } from "../../aiModelService";
import { renderMarkdown } from "../../xuanshi/xuanshiMarkdown";
import type { AgentConversationTurn, OrchestrationResult } from "../agent/types";
import { enhanceCelestialCitationsHtml, resolveCelestialChipFromElement } from "../celestialCitations";
import { clearChartReverseHighlight, useChartReverseHighlight } from "../observatoryBus";
import { closeStreamingInlineMd } from "../reportMarkdownNormalize";
import { answerEvidenceMarkdown, readTurnEvidence, type TurnEvidenceEntry } from "../turnEvidence";
import type { ActiveCelestialPreview } from "./CelestialEntityPopover";

export function findTurnAssistantMessage(
  sessionMessages: readonly ChatMessage[],
  turnId: string,
): ChatMessage | undefined {
  const direct = sessionMessages.find(
    (m) => m.role === "assistant" && (m.id === turnId || m.id === `${turnId}-a`),
  );
  if (direct) return direct;
  const uIdx = sessionMessages.findIndex((m) => m.id === turnId || m.id === `${turnId}-u`);
  return uIdx >= 0 && sessionMessages[uIdx + 1]?.role === "assistant"
    ? sessionMessages[uIdx + 1]
    : undefined;
}

export function buildTurnEvidenceMap(
  turns: readonly AgentConversationTurn[],
  sessionMessages: readonly ChatMessage[],
  evidenceOwner: string,
): Map<string, TurnEvidenceEntry[]> {
  const map = new Map<string, TurnEvidenceEntry[]>();
  for (const turn of turns) {
    if (!turn.markdown || !/【(?:本机)?依据:|[\[【]\s*E[1-9]/i.test(turn.markdown)) continue;
    const msg = findTurnAssistantMessage(sessionMessages, turn.id);
    const candidates = [msg?.id, `${turn.id}-a`, turn.id].filter((v): v is string => Boolean(v));
    let entries: TurnEvidenceEntry[] = [];
    for (const ansId of candidates) {
      const owned = readTurnEvidence(evidenceOwner, ansId);
      entries = owned.length ? owned : readTurnEvidence("guest", ansId);
      if (entries.length) break;
    }
    if (entries.length) map.set(turn.id, entries);
  }
  return map;
}

export function buildTurnEnhancedHtml(params: {
  turn: AgentConversationTurn;
  entries: readonly TurnEvidenceEntry[];
  liveOrchestration: OrchestrationResult | null;
  mountedTechniques: readonly string[];
}): string {
  const { turn, entries, liveOrchestration, mountedTechniques } = params;
  const evidenceMd =
    turn.markdown && entries.length
      ? answerEvidenceMarkdown(closeStreamingInlineMd(turn.markdown), entries)
      : turn.markdown
        ? closeStreamingInlineMd(turn.markdown)
        : "";
  if (!evidenceMd) return "";
  const rawHtml = renderMarkdown(evidenceMd, { escapeHtml: true });
  const turnTechniques = turn.plan?.recommendedTechniques.map((t) => t.key) ?? [];
  const fallbackTechniques = turnTechniques.length
    ? turnTechniques
    : [...(liveOrchestration?.plan.recommendedTechniques.map((t) => t.key) ?? []), ...mountedTechniques];
  const chartKind = turn.orchestration?.projection.primaryKind ?? liveOrchestration?.projection.primaryKind;
  const citationCtx =
    fallbackTechniques.length || entries.length || chartKind
      ? { mountedTechniques: fallbackTechniques, evidence: entries, chartKind }
      : undefined;
  return enhanceCelestialCitationsHtml(rawHtml, citationCtx);
}

/**
 * 统一管理 AI 回答与本地实盘的双向交互：
 * 1. 正向（AI → 实盘）：悬停或键盘聚焦行内彩墨词条时，延迟 180ms 展示真实盘面微卡，移入浮卡时保持打开；
 * 2. 反向（实盘 → AI）：监听右侧盘面/概览/浑天仪发出的反向聚焦信号，为匹配词条及所在段落添加柔光高亮并滚动定位。
 */
export function useTurnChartLinkage(rootRef: RefObject<HTMLDivElement | null>, turnSignature: string) {
  const [preview, setPreview] = useState<ActiveCelestialPreview | null>(null);
  const [reverseMatchCount, setReverseMatchCount] = useState(0);
  const reverseHighlight = useChartReverseHighlight();
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const scheduleClose = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      setPreview(null);
      closeTimerRef.current = null;
    }, 180);
  }, []);

  const keepPopoverOpen = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closePopoverNow = useCallback(() => {
    clearTimers();
    setPreview(null);
  }, [clearTimers]);

  const openForChip = useCallback(
    (chip: HTMLButtonElement, immediate = false) => {
      const payload = resolveCelestialChipFromElement(chip);
      if (!payload) return;
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      const commit = () => {
        const rect = chip.getBoundingClientRect();
        setPreview({
          payload,
          rect: { top: rect.top, bottom: rect.bottom, left: rect.left, width: rect.width },
        });
      };
      if (immediate) {
        if (openTimerRef.current !== null) {
          window.clearTimeout(openTimerRef.current);
          openTimerRef.current = null;
        }
        commit();
        return;
      }
      if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
      openTimerRef.current = window.setTimeout(() => {
        openTimerRef.current = null;
        commit();
      }, 170);
    },
    [],
  );

  const handleProseMouseOver = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      if (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const chip = target.closest<HTMLButtonElement>("button.xy-celestial-chip");
      if (chip) openForChip(chip, false);
    },
    [openForChip],
  );

  const handleProseMouseOut = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      if (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const chip = target.closest<HTMLButtonElement>("button.xy-celestial-chip");
      if (!chip) return;
      const related = event.relatedTarget;
      if (related instanceof Element && related.closest(".xy-entity-popover")) return;
      scheduleClose();
    },
    [scheduleClose],
  );

  const handleProseFocus = useCallback(
    (event: FocusEvent<HTMLDivElement>) => {
      if (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const chip = target.closest<HTMLButtonElement>("button.xy-celestial-chip");
      if (chip) openForChip(chip, true);
    },
    [openForChip],
  );

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    root.querySelectorAll(".is-reverse-active").forEach((el) => el.classList.remove("is-reverse-active"));
    root.querySelectorAll(".is-reverse-highlight").forEach((el) => el.classList.remove("is-reverse-highlight"));

    if (!reverseHighlight || !reverseHighlight.terms.length) {
      setReverseMatchCount(0);
      return;
    }

    const terms = reverseHighlight.terms.filter(Boolean);
    const kind = reverseHighlight.kind;
    const matchedBlocks = new Set<HTMLElement>();

    root.querySelectorAll<HTMLButtonElement>("button.xy-celestial-chip").forEach((chip) => {
      const text = chip.textContent?.trim() || "";
      const chipKind = chip.getAttribute("data-celestial-kind") || "";
      const hit =
        (kind && chipKind === kind) ||
        terms.some((term) => term.length >= 2 && (text.includes(term) || term.includes(text)));
      if (!hit) return;
      chip.classList.add("is-reverse-active");
      const block = chip.closest<HTMLElement>("p, li, blockquote");
      if (block) {
        block.classList.add("is-reverse-highlight");
        matchedBlocks.add(block);
      }
    });

    setReverseMatchCount(matchedBlocks.size);
    const first = matchedBlocks.values().next().value as HTMLElement | undefined;
    if (first && typeof first.scrollIntoView === "function") {
      first.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [reverseHighlight, rootRef, turnSignature]);

  return {
    preview,
    reverseHighlight,
    reverseMatchCount,
    clearReverseHighlight: clearChartReverseHighlight,
    openForChip,
    keepPopoverOpen,
    scheduleClose,
    closePopoverNow,
    handleProseMouseOver,
    handleProseMouseOut,
    handleProseFocus,
  };
}
