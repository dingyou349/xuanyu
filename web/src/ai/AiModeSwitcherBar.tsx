import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";
import type { AiMode, CustomApiConfig } from "../aiModelService";
import type { Session } from "../types";
import { RadioSegmentedControl } from "../components/shared";

export interface AiModeSwitcherBarProps {
  aiMode: AiMode;
  onModeChange: (newMode: AiMode) => void;
  customConfig: CustomApiConfig;
  onOpenConfigModal: () => void;
  serverStatus?: { configured: boolean; model?: string } | null;
  activeServerModel?: string;
  unlimited?: boolean;
  trialAvailable?: boolean;
  session?: Session | null;
  onOpenAuth?: () => void;
  onOpenSubscription?: () => void;
}

const capsuleStyle: React.CSSProperties = {
  fontSize: 11.5,
  fontWeight: 500,
  padding: "4px 10px",
  borderRadius: "var(--xy-radius-full)",
  background: "var(--xy-surface-raised)",
  border: "1px solid var(--xy-border)",
  color: "var(--xy-text-secondary)",
  display: "inline-flex",
  alignItems: "center",
  gap: 5,
};

const ModeCapsule: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span style={capsuleStyle}>{children}</span>
);

export const AiModeSwitcherBar: React.FC<AiModeSwitcherBarProps> = ({
  aiMode,
  onModeChange,
  customConfig,
  onOpenConfigModal,
  serverStatus,
  activeServerModel,
  unlimited = false,
  trialAvailable = false,
  session,
  onOpenAuth,
  onOpenSubscription,
}) => {
  const effectiveMode: "server" | "custom" = aiMode === "custom" ? "custom" : "server";
  const resolvedServerModel = activeServerModel || serverStatus?.model || "";

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        flexWrap: "wrap",
        width: "100%",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <RadioSegmentedControl
          value={effectiveMode}
          onChange={(val) => onModeChange(val as AiMode)}
          options={[
            { value: "custom", label: "自定义 API" },
            { value: "server", label: "云端模型" },
          ]}
          ariaLabel="AI 模型接入模式切换"
        />

        {effectiveMode === "server" ? (
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <ModeCapsule>
              {session
                ? serverStatus?.configured
                  ? `云端模型：${resolvedServerModel || "已就绪"}${unlimited ? " · 不限次数" : ""}`
                  : serverStatus === null
                    ? "正在检查玄语云端模型…"
                    : "云端服务暂不可用 · 可切换自定义 API 或本地速览"
                : trialAvailable
                  ? unlimited
                    ? "云端模型 · 免登录不限次数可用"
                    : "免登录体验可用 · 登录后切换全部云端模型"
                  : "登录后可用 · 每日赠送免费云端额度"}
            </ModeCapsule>
            {!session && onOpenAuth && (
              <ShadcnButton type="button" size="xs" variant="default" onClick={onOpenAuth}>
                登录账号
              </ShadcnButton>
            )}
            {session && onOpenSubscription && !unlimited && (
              <ShadcnButton type="button" size="xs" variant="outline" onClick={onOpenSubscription}>
                订阅与额度
              </ShadcnButton>
            )}
          </div>
        ) : (
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <ModeCapsule>
              {customConfig.model ? `当前模型：${customConfig.model}` : "尚未配置自定义模型"}
            </ModeCapsule>
            <ShadcnButton type="button" size="xs" variant="outline" onClick={onOpenConfigModal}>
              管理供应商与密钥
            </ShadcnButton>
          </div>
        )}
      </div>
    </div>
  );
};
