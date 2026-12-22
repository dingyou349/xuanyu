import { Button as ShadcnButton } from "@/components/ui/button";
import { ResultFeedback } from "./ui/feedback";
import { Component, Suspense, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { registerPendingRouteChunk } from "../shell/routeTransitionBus";
import { TechniqueSkeleton, TechniqueSkeletonProvider, type SkeletonSpec } from "./workbench/TechniqueSkeleton";
import {
  readSkeletonPreviewMode,
  resolveAutoSkeletonKey,
} from "./workbench/autoSkeletonBlueprint";
import { observeAndCaptureBlueprint } from "./workbench/autoSkeletonCapture";

export type WorkspaceChunkStatus = "loading" | "ready" | "error";

interface WorkspaceChunkProps {
  label: string;
  children: ReactNode;
  resetOn?: readonly unknown[];
  onStatusChange?: (status: WorkspaceChunkStatus) => void;
  loadingVariant?: "text" | "technique";
  skeleton?: SkeletonSpec;
}

function WorkspaceLoading({
  label,
  onStatusChange,
  onShown,
  loadingVariant,
  trackRouteTransition,
}: Pick<WorkspaceChunkProps, "label" | "onStatusChange" | "loadingVariant"> & {
  onShown: () => void;
  trackRouteTransition: boolean;
}) {
  useLayoutEffect(() => {
    if (!trackRouteTransition) return;
    return registerPendingRouteChunk();
  }, [trackRouteTransition]);
  useEffect(() => {
    onShown();
    onStatusChange?.("loading");
  }, [onShown, onStatusChange]);
  return loadingVariant === "text" ? <p role="status">正在加载{label}…</p> : <TechniqueSkeleton label={label} />;
}

function WorkspaceReady({
  label,
  children,
  onStatusChange,
  consumeSuspended,
  skeleton,
  loadingVariant,
}: Pick<WorkspaceChunkProps, "label" | "children" | "onStatusChange" | "skeleton" | "loadingVariant"> & {
  consumeSuspended: () => boolean;
}) {
  const sentinelRef = useRef<HTMLSpanElement | null>(null);
  const captureKey = loadingVariant === "text" ? null : resolveAutoSkeletonKey(skeleton);
  const previewMode = loadingVariant === "text" ? null : readSkeletonPreviewMode();

  useEffect(() => { onStatusChange?.("ready"); }, [onStatusChange]);

  useEffect(() => {
    const target = sentinelRef.current?.previousElementSibling as HTMLElement | null;
    if (!target) return;

    let revealTimer: number | undefined;
    if (previewMode === null && consumeSuspended()) {
      target.setAttribute("data-xy-skeleton-reveal", "true");
      revealTimer = window.setTimeout(() => {
        target.removeAttribute("data-xy-skeleton-reveal");
      }, 220);
    }

    if (captureKey) {
      target.setAttribute("data-auto-skeleton-key", captureKey);
    }

    if (previewMode === "inplace") {
      target.setAttribute("data-xy-skeleton", "true");
      target.setAttribute("aria-busy", "true");
      target.setAttribute("aria-hidden", "true");
      target.setAttribute("inert", "");
      return () => {
        if (revealTimer !== undefined) window.clearTimeout(revealTimer);
        target.removeAttribute("data-xy-skeleton");
        target.removeAttribute("aria-busy");
        target.removeAttribute("aria-hidden");
        target.removeAttribute("inert");
        if (captureKey) target.removeAttribute("data-auto-skeleton-key");
      };
    }

    if (!captureKey || previewMode !== null) {
      return () => {
        if (revealTimer !== undefined) window.clearTimeout(revealTimer);
        target.removeAttribute("data-xy-skeleton-reveal");
        if (captureKey) target.removeAttribute("data-auto-skeleton-key");
      };
    }

    const stopObserve = observeAndCaptureBlueprint(target, captureKey);
    return () => {
      if (revealTimer !== undefined) window.clearTimeout(revealTimer);
      stopObserve();
      target.removeAttribute("data-xy-skeleton-reveal");
      target.removeAttribute("data-auto-skeleton-key");
    };
  }, [captureKey, previewMode, consumeSuspended]);

  if (previewMode === "blueprint" && captureKey) {
    return <TechniqueSkeleton label={label} {...skeleton} preview />;
  }

  if (!captureKey && previewMode !== "inplace") {
    return <>{children}</>;
  }

  return (
    <>
      {children}
      <span ref={sentinelRef} hidden aria-hidden="true" />
    </>
  );
}

export function WorkspaceFailure({ label, onRetry }: Pick<WorkspaceChunkProps, "label"> & { onRetry?: () => void }) {
  return (
    <ResultFeedback
      error={`${label}加载失败，你可以重试加载或刷新页面。`}
      action={
        <div className="flex flex-wrap items-center gap-2">
          {onRetry ? (
            <ShadcnButton type="button" variant="default" size="sm" onClick={onRetry}>
              重试加载
            </ShadcnButton>
          ) : null}
          <ShadcnButton type="button" variant="outline" size="sm" onClick={() => window.location.reload()}>
            刷新页面
          </ShadcnButton>
        </div>
      }
    />
  );
}

/** Keep the rest of the shell usable if an on-demand workspace fails to load. */
export class WorkspaceChunk extends Component<WorkspaceChunkProps, { failed: boolean; retryKey: number }> {
  state = { failed: false, retryKey: 0 };
  private wasSuspended = false;

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onStatusChange?.("error");
  }

  componentDidUpdate(previous: WorkspaceChunkProps) {
    const before = previous.resetOn ?? [];
    const after = this.props.resetOn ?? [];
    if (this.state.failed && (before.length !== after.length || before.some((value, index) => !Object.is(value, after[index])))) {
      this.props.onStatusChange?.("loading");
      this.setState((prev) => ({ failed: false, retryKey: prev.retryKey + 1 }));
    }
  }

  private markSuspended = () => {
    this.wasSuspended = true;
  };

  private consumeSuspended = () => {
    const hadSuspended = this.wasSuspended;
    this.wasSuspended = false;
    return hadSuspended;
  };

  private handleRetry = () => {
    this.props.onStatusChange?.("loading");
    this.setState((prev) => ({ failed: false, retryKey: prev.retryKey + 1 }));
  };

  render() {
    const { children, label, onStatusChange, loadingVariant, skeleton } = this.props;
    if (this.state.failed) return <WorkspaceFailure label={label} onRetry={this.handleRetry} />;
    return (
      <TechniqueSkeletonProvider value={skeleton}>
        <Suspense
          key={this.state.retryKey}
          fallback={
            <WorkspaceLoading
              label={label}
              onStatusChange={onStatusChange}
              onShown={this.markSuspended}
              loadingVariant={loadingVariant}
              trackRouteTransition={Boolean(skeleton?.page)}
            />
          }
        >
          <WorkspaceReady
            label={label}
            onStatusChange={onStatusChange}
            consumeSuspended={this.consumeSuspended}
            skeleton={skeleton}
            loadingVariant={loadingVariant}
          >
            {children}
          </WorkspaceReady>
        </Suspense>
      </TechniqueSkeletonProvider>
    );
  }
}
