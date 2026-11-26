import { Button as ShadcnButton } from "@/components/ui/button";
import { ResultFeedback } from "./shared/ResultFeedback";
import { Component, Suspense, useEffect, type ReactNode } from "react";
import { TechniqueSkeleton, TechniqueSkeletonProvider, type SkeletonSpec } from "./workbench/TechniqueSkeleton";

export type WorkspaceChunkStatus = "loading" | "ready" | "error";

interface WorkspaceChunkProps {
  label: string;
  children: ReactNode;
  resetOn?: readonly unknown[];
  onStatusChange?: (status: WorkspaceChunkStatus) => void;
  loadingVariant?: "text" | "technique";
  skeleton?: SkeletonSpec;
}

function WorkspaceLoading({ label, onStatusChange, loadingVariant }: Pick<WorkspaceChunkProps, "label" | "onStatusChange" | "loadingVariant">) {
  useEffect(() => { onStatusChange?.("loading"); }, [onStatusChange]);
  return loadingVariant === "text" ? <p role="status">正在加载{label}…</p> : <TechniqueSkeleton label={label} />;
}

function WorkspaceReady({ children, onStatusChange }: Pick<WorkspaceChunkProps, "children" | "onStatusChange">) {
  useEffect(() => { onStatusChange?.("ready"); }, [onStatusChange]);
  return children;
}

export function WorkspaceFailure({ label }: Pick<WorkspaceChunkProps, "label">) {
  return (
    <ResultFeedback error={`${label}加载失败，请刷新页面重试。`} action={
      <ShadcnButton type="button" variant="outline" onClick={() => window.location.reload()}>刷新页面</ShadcnButton>
    } />
  );
}

/** Keep the rest of the shell usable if an on-demand workspace fails to load. */
export class WorkspaceChunk extends Component<WorkspaceChunkProps, { failed: boolean }> {
  state = { failed: false };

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
      this.setState({ failed: false });
    }
  }

  render() {
    const { children, label, onStatusChange, loadingVariant, skeleton } = this.props;
    if (this.state.failed) return <WorkspaceFailure label={label} />;
    return (
      <TechniqueSkeletonProvider value={skeleton}><Suspense fallback={<WorkspaceLoading label={label} onStatusChange={onStatusChange} loadingVariant={loadingVariant} />}>
        <WorkspaceReady onStatusChange={onStatusChange}>{children}</WorkspaceReady>
      </Suspense></TechniqueSkeletonProvider>
    );
  }
}
