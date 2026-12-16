import type { ReactNode } from "react"
import { cn } from "@/design/cn"
import { Icon, type IconName } from "@/design/icons"
import { Alert, AlertDescription, AlertTitle } from "./alert"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "./empty"

export type FeedbackState = "loading" | "empty" | "error" | "notice"

export interface FeedbackProps {
  state: FeedbackState
  title?: ReactNode
  description?: ReactNode
  icon?: IconName
  action?: ReactNode
  compact?: boolean
  className?: string
}

/**
 * 统一四态反馈原语（loading / empty / error / notice）：
 * - error 使用 role="alert" + aria-live="assertive"
 * - notice / empty 使用 role="status" + aria-live="polite"
 * - loading 仅使用 aria-busy="true"，不滥用 live region 播报瞬时加载态
 */
export function Feedback({
  state,
  title,
  description,
  icon = "sparkle",
  action,
  compact = false,
  className,
}: FeedbackProps) {
  if (state === "loading") {
    return (
      <div
        data-slot="feedback"
        data-state="loading"
        aria-busy="true"
        className={cn(
          "flex items-center justify-center gap-2 rounded-(--xy-r-card,14px) border border-xy-hairline bg-xy-surface text-xs text-xy-text-secondary",
          compact ? "px-3 py-2.5" : "px-4 py-6",
          className,
        )}
      >
        <span className="xy-spinner" aria-hidden="true" />
        <span>{title ?? description ?? "加载中…"}</span>
      </div>
    )
  }

  if (state === "error") {
    return (
      <Alert
        variant="destructive"
        aria-live="assertive"
        data-slot="feedback"
        data-state="error"
        data-inspector-status="error"
        className={cn(compact && "px-2.5 py-2 text-xs", className)}
      >
        {title ? <AlertTitle>{title}</AlertTitle> : null}
        {description ? <AlertDescription>{description}</AlertDescription> : null}
        {action ? <div className="mt-2">{action}</div> : null}
      </Alert>
    )
  }

  if (state === "notice") {
    return (
      <div
        role="status"
        aria-live="polite"
        data-slot="feedback"
        data-state="notice"
        data-inspector-status="notice"
        className={cn(
          "flex flex-wrap items-center justify-between gap-2 rounded-(--xy-r-card,14px) border border-xy-hairline bg-xy-surface px-3.5 py-2.5 text-xs text-xy-text-secondary",
          compact && "px-2.5 py-2",
          className,
        )}
      >
        <div className="min-w-0 flex-1">
          {title ? <div className="font-medium text-xy-text">{title}</div> : null}
          {description ? <div>{description}</div> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    )
  }

  return (
    <Empty
      role="status"
      aria-live="polite"
      data-slot="feedback"
      data-state="empty"
      className={cn(
        "xy-card xy-tone-default xy-empty flex flex-col items-center justify-center gap-3 rounded-(--xy-r-card,14px) border border-xy-hairline bg-xy-surface text-center",
        compact ? "px-4 py-4 gap-2" : "px-6 py-10",
        className,
      )}
    >
      <EmptyHeader className="flex flex-col items-center gap-3">
        {!compact && (
          <EmptyMedia
            className="xy-empty-seal inline-flex size-14 items-center justify-center rounded-full border border-xy-accent bg-xy-accent-soft text-xy-accent"
            aria-hidden="true"
          >
            <Icon name={icon} size={26} />
          </EmptyMedia>
        )}
        {title ? (
          <EmptyTitle>
            <h2 className="m-0 font-[family-name:var(--xy-font-display)] text-lg font-semibold text-xy-text">
              {title}
            </h2>
          </EmptyTitle>
        ) : null}
        {description ? (
          <EmptyDescription className="m-0 max-w-[36ch] text-sm leading-relaxed text-xy-text-secondary">
            {description}
          </EmptyDescription>
        ) : null}
      </EmptyHeader>
      {action ? <EmptyContent className="xy-empty-action mt-2">{action}</EmptyContent> : null}
    </Empty>
  )
}

export interface EmptyStateProps {
  icon?: IconName
  title: string
  description?: string
  action?: ReactNode
  className?: string
}

export function EmptyState({ icon = "sparkle", title, description, action, className = "" }: EmptyStateProps) {
  return <Feedback state="empty" icon={icon} title={title} description={description} action={action} className={className} />
}

/** Presentation only: callers keep request, retry, source and stale-result state. */
export function ResultFeedback({
  status,
  className,
  compact = false,
  loading,
  loadingText = "计算中…",
  error,
  empty,
  action,
}: {
  status?: ReactNode
  className?: string
  compact?: boolean
  loading?: boolean
  loadingText?: ReactNode
  error?: ReactNode
  empty?: ReactNode
  action?: ReactNode
}) {
  return (
    <>
      {status && (
        <p role="status" aria-live="polite" data-inspector-status="notice" className={className}>
          {status}
        </p>
      )}
      {loading && (
        <p role="status" aria-busy="true" data-inspector-status="notice" className={className}>
          {loadingText}
        </p>
      )}
      {error && (
        <Alert variant="destructive" aria-live="assertive" data-inspector-status="error" className={className}>
          <AlertDescription>{error}</AlertDescription>
          {action}
        </Alert>
      )}
      {empty && (
        <Empty role="status" aria-live="polite" className={compact ? cn("p-3 gap-2", className) : className}>
          <EmptyDescription>{empty}</EmptyDescription>
          {action}
        </Empty>
      )}
    </>
  )
}
