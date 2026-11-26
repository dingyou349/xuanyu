import React from "react";
import type { AiJob } from "../types";
import { isJobActive, STATE_LABELS } from "./aiConstants";
import { AiCard } from "./AiCard";
import { AiMiniButton } from "./AiMiniButton";
import { jobStatusBackground, jobStatusColor } from "./aiJobStatus";

export interface AiTaskOutputViewProps {
  job: AiJob | null;
  busy: boolean;
  pollStopped: boolean;
  onRemove: (job: AiJob) => void;
  onResumePoll: () => void;
  onFollowup: () => void;
  onFresh: () => void;
}

export const AiTaskOutputView: React.FC<AiTaskOutputViewProps> = ({
  job,
  busy,
  pollStopped,
  onRemove,
  onResumePoll,
  onFollowup,
  onFresh,
}) => {
  if (!job) return null;

  const isSuccess = job.status === "SUCCEEDED";
  const isFailed = job.status === "FAILED";

  return (
    <AiCard
      title={`任务详情：${job.question}`}
      role="region"
      ariaLabel="分析任务"
      style={{ marginTop: 12 }}
      actions={
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            padding: "2px 8px",
            borderRadius: "var(--xy-radius-full)",
            background: jobStatusBackground(job.status),
            color: jobStatusColor(job.status),
          }}
        >
          {STATE_LABELS[job.status] || job.status}
        </span>
      }
    >

      <div style={{ fontSize: 11, color: "var(--xy-text-muted)" }}>
        {job.providerLabel} · {job.model} · {job.promptVersion}
      </div>

      {job.output && isSuccess && (
        <div
          style={{
            padding: 14,
            borderRadius: 10,
            background: "var(--xy-surface-raised)",
            border: "1px solid var(--xy-border)",
            fontSize: 13,
            lineHeight: 1.7,
            color: "var(--xy-text)",
            whiteSpace: "pre-wrap",
            maxHeight: 280,
            overflowY: "auto",
          }}
        >
          {job.output}
        </div>
      )}

      {isFailed && (
        <div style={{ color: "var(--xy-danger)", fontSize: 12, padding: "8px 12px", borderRadius: 8, background: "var(--xy-term-wash)" }}>
          任务执行未成功（{job.errorCode || "AI_FAILED"}），请重新尝试或直接使用即时流式问答。
        </div>
      )}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
        {isJobActive(job) ? (
          <AiMiniButton tone="danger" disabled={busy} onClick={() => onRemove(job)}>
            取消任务
          </AiMiniButton>
        ) : (
          <AiMiniButton disabled={busy} onClick={() => onRemove(job)}>
            删除记录
          </AiMiniButton>
        )}

        {pollStopped && isJobActive(job) && (
          <AiMiniButton onClick={onResumePoll}>继续查询状态</AiMiniButton>
        )}

        {isSuccess && (
          <AiMiniButton tone="accent" disabled={busy} onClick={onFollowup}>
            追问此分析
          </AiMiniButton>
        )}

        <AiMiniButton disabled={busy} onClick={onFresh}>
          重新准备分析
        </AiMiniButton>
      </div>
    </AiCard>
  );
};
