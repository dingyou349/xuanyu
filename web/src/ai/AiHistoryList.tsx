import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";
import type { AiJob } from "../types";
import { STATE_LABELS } from "./aiConstants";
import { AiCard } from "./AiCard";
import { AiMiniButton } from "./AiMiniButton";
import { jobStatusBackground, jobStatusColor } from "./aiJobStatus";

export interface AiHistoryListProps {
  history: AiJob[];
  busy: boolean;
  onRefresh: () => void;
  onSelectJob: (id: string) => void;
}

export const AiHistoryList: React.FC<AiHistoryListProps> = ({
  history,
  busy,
  onRefresh,
  onSelectJob,
}) => {
  return (
    <AiCard
      title="历史分析任务"
      actions={
        <AiMiniButton disabled={busy} onClick={onRefresh}>
          刷新
        </AiMiniButton>
      }
    >

      {(!Array.isArray(history) || !history.length) && (
        <p style={{ fontSize: 12, color: "var(--xy-text-muted)", margin: "4px 0" }}>
          暂无分析记录。
        </p>
      )}

      {Array.isArray(history) && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 220, overflowY: "auto" }}>
          {history.map((item) => {
            return (
              <ShadcnButton unstyled
                key={item.id}
                type="button"
                aria-label={`查看分析 ${item.question}`}
                disabled={busy}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                  padding: "8px 12px",
                  borderRadius: 10,
                  background: "var(--xy-surface-raised)",
                  border: "1px solid var(--xy-border)",
                  cursor: busy ? "not-allowed" : "pointer",
                  transition: "all 0.15s ease",
                  textAlign: "left",
                  width: "100%",
                }}
                onClick={() => onSelectJob(item.id)}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
                  <span
                    style={{
                      fontSize: 10.5,
                      fontWeight: 600,
                      padding: "2px 6px",
                      borderRadius: 4,
                      background: jobStatusBackground(item.status),
                      color: jobStatusColor(item.status),
                    }}
                  >
                    {STATE_LABELS[item.status] || item.status}
                  </span>
                  <small style={{ fontSize: 10, color: "var(--xy-text-muted)" }}>
                    查看分析 ·{" "}
                    {new Date(item.createdAt).toLocaleDateString("zh-CN", {
                      month: "2-digit",
                      day: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </small>
                </div>
                <p
                  style={{
                    fontSize: 12.5,
                    fontWeight: 500,
                    margin: 0,
                    color: "var(--xy-text)",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    width: "100%",
                  }}
                >
                  {item.question}
                </p>
              </ShadcnButton>
            );
          })}
        </div>
      )}
    </AiCard>
  );
};
