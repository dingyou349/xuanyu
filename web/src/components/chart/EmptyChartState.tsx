import { Button } from "../ui/button";
import { EmptyState } from "../ui/feedback";
import { TechniqueSkeleton, type SkeletonSpec } from "../workbench/TechniqueSkeleton";

interface EmptyChartStateProps {
  calculating: boolean;
  moduleLabel: string;
  skeleton?: SkeletonSpec;
  error?: string;
  onEditInput?: () => void;
  onRetry?: () => void;
  onStartNow?: () => void;
}

export function EmptyChartState({ calculating, moduleLabel, skeleton, error, onEditInput, onRetry, onStartNow }: EmptyChartStateProps) {
  if (calculating) return <TechniqueSkeleton label={moduleLabel} action="计算" {...skeleton} />;

  const hasPrimaryAction = Boolean((error && onRetry) || (!error && onStartNow));
  return (
    <EmptyState
      icon={error ? "warning" : "chart"}
      className="xy-empty-technique"
      title={error ? moduleLabel + "排盘失败" : "尚未生成盘面"}
      description={error ? undefined : "确认当前技法的时间、地点和参数后即可排盘。"}
      action={<>
        {error && <p className="xy-technique-error" role="alert">{error}</p>}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {error && onRetry && <Button type="button" onClick={onRetry}>重试计算</Button>}
          {!error && onStartNow && <Button type="button" onClick={onStartNow}>立即排盘</Button>}
          {onEditInput && <Button type="button" variant={hasPrimaryAction ? "outline" : "default"} onClick={onEditInput}>编辑排盘资料</Button>}
        </div>
      </>}
    />
  );
}
