import type { ReactNode } from "react";
import { Alert, AlertDescription } from "../ui/alert";
import { Empty, EmptyDescription } from "../ui/empty";

/** Presentation only: callers keep request, retry, source and stale-result state. */
export function ResultFeedback({ status, className, compact = false, loading, loadingText = "计算中…", error, empty, action }: {
  status?: ReactNode;
  className?: string;
  compact?: boolean;
  loading?: boolean;
  loadingText?: ReactNode;
  error?: ReactNode;
  empty?: ReactNode;
  action?: ReactNode;
}) {
  return <>
    {status && <p role="status" data-inspector-status="notice" className={className}>{status}</p>}
    {loading && <p role="status" data-inspector-status="notice" className={className}>{loadingText}</p>}
    {error && <Alert variant="destructive" data-inspector-status="error" className={className}><AlertDescription>{error}</AlertDescription>{action}</Alert>}
    {empty && <Empty role="status" className={compact ? `p-3 gap-2 ${className ?? ""}` : className}><EmptyDescription>{empty}</EmptyDescription>{action}</Empty>}
  </>;
}
