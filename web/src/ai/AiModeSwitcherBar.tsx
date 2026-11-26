import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";
import type { AiMode, CustomApiConfig } from "../aiModelService";
import { XQSegmentedControl } from "../components/xq-ui";

export interface AiModeSwitcherBarProps {
  aiMode: AiMode;
  onModeChange: (newMode: AiMode) => void;
  customConfig: CustomApiConfig;
  onOpenConfigModal: () => void;
  serverStatus?: { configured: boolean; model?: string } | null;
}

/**
 * 模式胶囊：三处原本各写一遍带 fallback 的内联样式（还混着 xq-* 老令牌与金色），
 * 收成一个内部小组件，颜色统一走 --xy-* 令牌——这样墨夜/宣纸两档都跟得上主题。
 */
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
}) => {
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
        <XQSegmentedControl
          value={aiMode}
          onChange={(val) => onModeChange(val as AiMode)}
          options={[
            { value: "server", label: "服务端模型" },
            { value: "platform", label: "平台内置引擎" },
            { value: "custom", label: "自定义 API" },
          ]}
          ariaLabel="AI 模型接入模式切换"
        />

        {aiMode === "platform" ? (
          <ModeCapsule>
            <span
              aria-hidden="true"
              style={{
                width: 6,
                height: 6,
                borderRadius: "50%",
                background: "var(--xy-term-accent)",
              }}
            />
            平台内置命理规则引擎（离线生成，非大模型）
          </ModeCapsule>
        ) : aiMode === "server" ? (
          <ModeCapsule>
            {serverStatus?.configured ? `服务端模型：${serverStatus.model || "已配置"}` : "登录并配置服务端模型后可用"}
          </ModeCapsule>
        ) : (
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <ModeCapsule>
              {customConfig.model ? `模型：${customConfig.model}` : "未配置自定义模型"}
            </ModeCapsule>
            <ShadcnButton unstyled
              type="button"
              onClick={onOpenConfigModal}
              style={{
                fontSize: 11.5,
                padding: "4px 10px",
                borderRadius: "var(--xy-radius-full)",
                background: "var(--xy-surface-sunken)",
                border: "1px solid var(--xy-border)",
                color: "var(--xy-text)",
                cursor: "pointer",
                transition: "background var(--xy-motion-fast) var(--xy-ease)",
              }}
            >
              配置 API 密钥
            </ShadcnButton>
          </div>
        )}
      </div>

      {aiMode === "custom" && (
        <ShadcnButton unstyled
          type="button"
          onClick={onOpenConfigModal}
          style={{
            fontSize: 12,
            fontWeight: 600,
            padding: "5px 12px",
            borderRadius: "var(--xy-radius-full)",
            background: "var(--xy-surface-raised)",
            border: "1px solid var(--xy-border-strong)",
            color: "var(--xy-text)",
            cursor: "pointer",
          }}
        >
          端点与鉴权设置
        </ShadcnButton>
      )}
    </div>
  );
};
