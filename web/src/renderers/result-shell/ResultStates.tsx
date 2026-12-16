import type { ReactNode } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { cn } from "@/design/cn";

/**
 * 结果页三态（加载 / 空 / 错误）的唯一出口。
 *
 * 口径（与 renderers/degradeCopy.ts 一致，2026-10-23 E12）：
 * - 加载：仍在取数，用 role="status"（读屏会播报但不打断）；
 * - 空：取到响应但后端该段没有数据 → 必须写明缺哪一段，绝不补造示例；
 * - 错误：请求/计算失败 → 用 role="alert" 直出后端原文（可加「取数失败：」前缀）。
 *
 * 组件只渲染单个 <p>，不额外包一层 div：调用方原有的 CSS（如 .taiyi-native-alert、
 * .xy-liuren-alert）与布局完全不变，这是"行为不变"迁移的前提。
 */

export interface ResultStatesProps {
  /** 仍在取数。优先于 error/empty。 */
  loading?: boolean;
  loadingText?: ReactNode;
  /** 后端/引擎失败原因（原文直出，不翻译、不吞掉）。 */
  error?: string | null | false;
  /** 覆盖错误文案（默认直出 error；可传 fetchFailed(...) 的合成文案）。 */
  errorText?: ReactNode;
  /** 取到响应但缺少可渲染数据。 */
  empty?: boolean;
  emptyText?: ReactNode;
  /** 失败后的快捷重试回调。 */
  onRetry?: () => void;
  /** 重试按钮文案（默认「重试」）。 */
  retryLabel?: string;
  /** 三类状态共用的类名（调用方既有 class 原样透传）。 */
  className?: string;
  statusClassName?: string;
  alertClassName?: string;
  testId?: string;
}

export const RESULT_STATE_TEXT = {
  loading: "正在排盘计算…",
  empty: "暂无数据：当前暂无可展示的数据。",
} as const;

export function ResultStates({
  loading,
  loadingText,
  error,
  errorText,
  empty,
  emptyText,
  onRetry,
  retryLabel = "重试",
  className,
  statusClassName,
  alertClassName,
  testId,
}: ResultStatesProps) {
  if (loading) {
    return (
      <p
        role="status"
        aria-live="polite"
        className={cn("inline-flex items-center gap-2", statusClassName ?? className)}
        data-testid={testId}
      >
        <span className="xy-spinner" aria-hidden="true" />
        {loadingText ?? RESULT_STATE_TEXT.loading}
      </p>
    );
  }
  if (error) {
    return (
      <p
        role="alert"
        className={onRetry ? cn("flex flex-wrap items-center gap-2", alertClassName ?? className) : (alertClassName ?? className)}
        data-testid={testId}
      >
        {onRetry ? <span className="min-w-0 flex-1">{errorText ?? error}</span> : (errorText ?? error)}
        {onRetry ? (
          <ShadcnButton type="button" size="sm" variant="outline" onClick={onRetry}>
            {retryLabel}
          </ShadcnButton>
        ) : null}
      </p>
    );
  }
  if (empty) {
    return (
      <p role="status" className={statusClassName ?? className} data-testid={testId}>
        {emptyText ?? RESULT_STATE_TEXT.empty}
      </p>
    );
  }
  return null;
}
