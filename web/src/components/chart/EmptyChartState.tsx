import { Button } from "../ui/button";
import { XQEmptyState } from "../xq-ui";
import { TechniqueSkeleton, type SkeletonSpec } from "../workbench/TechniqueSkeleton";

interface EmptyChartStateProps {
  calculating: boolean;
  moduleLabel: string;
  skeleton?: SkeletonSpec;
  error?: string;
  onEditInput?: () => void;
}

export function EmptyChartState({ calculating, moduleLabel, skeleton, error, onEditInput }: EmptyChartStateProps) {
  if (calculating) return <TechniqueSkeleton label={moduleLabel} action="计算" {...skeleton} />;

  return (
    <XQEmptyState
      icon={error ? "warning" : "chart"}
      className="xy-empty-technique"
      title={error ? moduleLabel + "排盘失败" : "尚未生成盘面"}
      description={error ? undefined : "确认当前技法的时间、地点和参数后即可排盘。"}
      action={<>
        {error && <p className="xy-technique-error" role="alert">{error}</p>}
        {onEditInput && <Button type="button" onClick={onEditInput}>编辑排盘资料</Button>}
      </>}
    />
  );
}
