import { Button as ShadcnButton } from "@/components/ui/button";
import { SafeHtml } from "@/components/shared/SafeHtml";
import { GitBranch, RotateCcw } from "lucide-react";
import type { ChatMessage, ChatMessageModelInfo } from "../../aiModelService";
import { triggerHaptic } from "../../platform/tauriBridge";
import { renderMarkdown } from "../../xuanshi/xuanshiMarkdown";
import "../ai-editorial-prose.css";
import type { AiAgentActivity, AiAgentStep } from "../AiAgentRun";
import { evidenceFromLink } from "../AiEvidenceDialog";
import { AiOrchestrationPanel } from "../AiOrchestrationPanel";
import { AiTurnProvenanceCard } from "../AiTurnProvenanceCard";
import type { AiCitationSelectionPayload } from "../AiChatStreamView";
import {
  enhanceCelestialCitationsHtml,
  resolveCelestialChipClick,
  type CelestialCitationContext,
} from "../celestialCitations";
import { dispatchOracleProject, type OracleProjectPayload } from "../oracleBridge";
import { OracleChronicle } from "../oracle/OracleChronicle";
import {
  anchorFromTechniqueRoute,
  resolveTechniqueRoute,
  type TurnProvenanceRecord,
} from "../provenanceContracts";
import { closeStreamingInlineMd, normalizeMarkdown as normalizeReportMarkdown } from "../reportMarkdownNormalize";
import { answerEvidenceMarkdown, type TurnEvidenceEntry } from "../turnEvidence";
import { AnswerLabel, appendStreamingNeedle, hydrateStreamingEvidenceHtml, sanitizeStreamingEvidence } from "./AiAnswerLabel";

export function AiUserStreamRow({
  msg,
  isStreaming,
  onBranch,
  onRewind,
}: {
  msg: ChatMessage;
  isStreaming: boolean;
  onBranch?: (messageId: string) => void;
  onRewind?: (messageId: string) => void;
}) {
  return (
    <div className="ai-message-row is-user">
      <div className="ai-bubble-user">
        {msg.mountedSources && (
          <small className="ai-workspace-field-hint">
            {`本轮关联：本人 ${msg.mountedSources.self}${msg.mountedSources.partner ? ` · 对方 ${msg.mountedSources.partner}` : ""}`}
          </small>
        )}
        <div>{msg.content}</div>
      </div>
      {(onBranch || onRewind) && (
        <div className="ai-user-actions">
          {onRewind && (
            <ShadcnButton
              type="button"
              variant="ghost"
              size="xs"
              className="ai-bubble-btn"
              aria-label="回退到此消息"
              disabled={isStreaming}
              onClick={() => onRewind(msg.id)}
            >
              <RotateCcw size={15} aria-hidden="true" />
              回退
            </ShadcnButton>
          )}
          {onBranch && (
            <ShadcnButton
              type="button"
              variant="ghost"
              size="xs"
              className="ai-bubble-btn ai-fork-btn"
              aria-label="从此消息创建分支"
              disabled={isStreaming}
              onClick={() => onBranch(msg.id)}
            >
              <GitBranch size={15} aria-hidden="true" />
              分支
            </ShadcnButton>
          )}
        </div>
      )}
    </div>
  );
}

export function AiLiveStreamingRow({
  isStreaming,
  streamingText,
  streamingReasoning,
  streamingStartedAt,
  streamingFirstTokenAt,
  streamingModelInfo,
  liveAgentActivity,
  onAgentDecision,
}: {
  isStreaming: boolean;
  streamingText: string;
  streamingReasoning: string;
  streamingStartedAt?: number;
  streamingFirstTokenAt?: number;
  streamingModelInfo?: ChatMessageModelInfo | null;
  liveAgentActivity?: AiAgentActivity | null;
  onAgentDecision?: (id: string, approved: boolean) => void;
}) {
  return (
    <div className="ai-message-row is-assistant">
      <article className="ai-bubble-assistant is-streaming" aria-label="正在生成的问策回答">
        <AnswerLabel
          streaming={isStreaming}
          startedAt={streamingStartedAt}
          firstTokenAt={streamingFirstTokenAt}
          liveOutputText={streamingText}
          liveReasoningText={streamingReasoning}
          modelInfo={streamingModelInfo ?? undefined}
        />
        {(Boolean(liveAgentActivity) || Boolean(streamingReasoning)) && (
          <OracleChronicle
            liveActivity={liveAgentActivity}
            onDecision={onAgentDecision}
            reasoning={streamingReasoning}
            streaming={isStreaming}
            hasAnswerText={Boolean(streamingText.trim())}
            startedAt={streamingStartedAt}
          />
        )}

        {streamingText && (
          <SafeHtml
            className="ai-markdown-body xy-editorial-prose streaming"
            data-streaming="true"
            html={appendStreamingNeedle(
              hydrateStreamingEvidenceHtml(
                renderMarkdown(
                  normalizeReportMarkdown(closeStreamingInlineMd(sanitizeStreamingEvidence(streamingText))),
                  { escapeHtml: true },
                ),
              ),
            )}
          />
        )}
      </article>
    </div>
  );
}

export function AiAssistantMessageBody({
  msg,
  bundleId,
  evidenceOwner,
  evidence,
  effectiveProvenance,
  provenanceOpen,
  onToggleProvenance,
  agentSteps,
  citationContext,
  onOpenCitation,
  onSelectCitation,
  onProjectCitation,
  onReopenChartFromProvenance,
}: {
  msg: ChatMessage;
  bundleId: string;
  evidenceOwner?: string;
  evidence: TurnEvidenceEntry[];
  effectiveProvenance?: TurnProvenanceRecord;
  provenanceOpen: boolean;
  onToggleProvenance: () => void;
  agentSteps: AiAgentStep[];
  citationContext?: CelestialCitationContext;
  onOpenCitation: (entry: TurnEvidenceEntry, trigger: HTMLElement) => void;
  onSelectCitation?: (payload: AiCitationSelectionPayload) => void;
  onProjectCitation?: (payload: OracleProjectPayload) => void;
  onReopenChartFromProvenance?: (provenance: TurnProvenanceRecord) => void;
}) {
  const toolTraces = effectiveProvenance?.toolTraces ?? [];

  return (
    <>
      <AnswerLabel
        createdAt={msg.createdAt}
        modelInfo={msg.modelInfo}
        provenance={effectiveProvenance}
        provenanceOpen={provenanceOpen}
        onToggleProvenance={onToggleProvenance}
      />
      {effectiveProvenance && (
        <AiTurnProvenanceCard
          provenance={effectiveProvenance}
          evidenceOwner={evidenceOwner}
          modelInfo={msg.modelInfo}
          open={provenanceOpen}
          onReopenChart={onReopenChartFromProvenance}
          onSelectEvidence={(entry, trigger) => {
            const route = resolveTechniqueRoute(entry.techniqueKey || entry.anchor?.techniqueKey || entry.label);
            const anchorRef = entry.anchor ?? (route ? anchorFromTechniqueRoute(route, { label: entry.label }) : undefined);
            const openEvidenceDialog = () => onOpenCitation(entry, trigger);
            if (onSelectCitation) {
              onSelectCitation({
                kind: anchorRef?.kind || "chart",
                menu: anchorRef?.menuId,
                subtab: anchorRef?.subtabId,
                label: anchorRef?.label || entry.label,
                anchor: anchorRef?.highlightText || entry.label,
                anchorRef,
                evidenceId: entry.id,
                subjectSnapshot: effectiveProvenance.chartPremise,
                sourceMessageId: msg.id,
                entry,
                provenance: effectiveProvenance,
                messageId: msg.id,
                openEvidenceDialog,
              });
            } else {
              openEvidenceDialog();
            }
          }}
        />
      )}
      {(agentSteps.length > 0 || toolTraces.length > 0 || Boolean(msg.reasoning)) && (
        <OracleChronicle
          steps={agentSteps}
          toolTraces={toolTraces}
          evidenceOwner={evidenceOwner}
          evidenceBundleId={bundleId}
          reasoning={msg.reasoning}
          durationMs={msg.modelInfo?.reasoningDurationMs ?? msg.modelInfo?.durationMs}
          partial={Boolean(msg.partial)}
        />
      )}

      {msg.orchestration && <AiOrchestrationPanel data={msg.orchestration} />}
      {!msg.comparison && Boolean(msg.content.trim()) && (
        <SafeHtml
          className="ai-markdown-body xy-editorial-prose"
          html={enhanceCelestialCitationsHtml(
            renderMarkdown(normalizeReportMarkdown(answerEvidenceMarkdown(msg.content, evidence)), {
              escapeHtml: true,
            }),
            citationContext,
          )}
          onClick={(event) => {
            const chipPayload = resolveCelestialChipClick(event);
            if (chipPayload) {
              triggerHaptic("selection");
              const matchedEntry = chipPayload.evidenceId
                ? evidence.find((item) => item.id === chipPayload.evidenceId)
                : undefined;
              const triggerEl = event.target instanceof HTMLElement ? event.target : undefined;
              const openEvidenceDialog =
                matchedEntry && triggerEl ? () => onOpenCitation(matchedEntry, triggerEl) : undefined;
              if (onSelectCitation) {
                onSelectCitation({
                  ...chipPayload,
                  subjectSnapshot: effectiveProvenance?.chartPremise,
                  sourceMessageId: msg.id,
                  entry: matchedEntry,
                  provenance: effectiveProvenance,
                  messageId: msg.id,
                  openEvidenceDialog,
                });
              } else if (onProjectCitation) {
                onProjectCitation({
                  ...chipPayload,
                  subjectSnapshot: effectiveProvenance?.chartPremise,
                  sourceMessageId: msg.id,
                });
              } else {
                dispatchOracleProject({
                  ...chipPayload,
                  subjectSnapshot: effectiveProvenance?.chartPremise,
                  sourceMessageId: msg.id,
                });
              }
              return;
            }
            const citationHit = evidenceFromLink(event, evidence);
            if (citationHit) {
              triggerHaptic("selection");
              const openEvidenceDialog = () => onOpenCitation(citationHit.entry, citationHit.trigger);
              if (onSelectCitation) {
                const entry = citationHit.entry;
                const route = resolveTechniqueRoute(entry.techniqueKey || entry.anchor?.techniqueKey || entry.label);
                const anchorRef = entry.anchor ?? (route ? anchorFromTechniqueRoute(route, { label: entry.label }) : undefined);
                onSelectCitation({
                  kind: anchorRef?.kind || "chart",
                  menu: anchorRef?.menuId,
                  subtab: anchorRef?.subtabId,
                  label: entry.label,
                  anchor: anchorRef?.highlightText || entry.label,
                  anchorRef,
                  evidenceId: entry.id,
                  subjectSnapshot: effectiveProvenance?.chartPremise,
                  sourceMessageId: msg.id,
                  entry,
                  provenance: effectiveProvenance,
                  messageId: msg.id,
                  openEvidenceDialog,
                });
              } else if (evidenceOwner) {
                openEvidenceDialog();
              }
            }
          }}
        />
      )}
    </>
  );
}
