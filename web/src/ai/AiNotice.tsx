import { Button as ShadcnButton } from "@/components/ui/button";
import React, { type ReactNode } from "react";

/**
 * 组合装：AIPanel 里十余条「一行状态 + 一个动作按钮」的手写 div，
 * 全部是同一套 <div className="ai-skill-ready">正文 <button>动作</button></div>。
 * 只收外壳与语义，不碰内部排版——样式仍由 ai.css 的 .ai-skill-ready 决定。
 */
export interface AiNoticeAction {
  label: string;
  onClick: () => void;
  ariaLabel?: string;
  title?: string;
  disabled?: boolean;
}

export interface AiNoticeProps {
  children: ReactNode;
  /** 行尾动作按钮；省略则表示这条状态没有可撤销的操作。 */
  action?: AiNoticeAction;
  /** 需要两个动作时用这个（如「压缩 / 关闭」）；给了 actions 就忽略 action。 */
  actions?: AiNoticeAction[];
  /** role="status"：读屏在内容变化时播报。只有「正在算 / 刚刚变了」这类需要被听到的状态才开。 */
  status?: boolean;
  className?: string;
}

export function AiNotice({ children, action, actions, status, className }: AiNoticeProps) {
  const buttons = actions ?? (action ? [action] : []);
  return (
    <div
      className={className ? `ai-skill-ready ${className}` : "ai-skill-ready"}
      {...(status ? { role: "status" } : {})}
    >
      {children}
      {buttons.map((item) => (
        <React.Fragment key={item.label}>
          {" "}
          <ShadcnButton unstyled
            type="button"
            aria-label={item.ariaLabel}
            title={item.title}
            disabled={item.disabled}
            onClick={item.onClick}
          >
            {item.label}
          </ShadcnButton>
        </React.Fragment>
      ))}
    </div>
  );
}

export default AiNotice;
