import { AppModal } from "@/components/ui/adaptive-dialog";
import { Button } from "@/components/ui/button";

export interface AgentHubRewindDialogProps {
  open: boolean;
  removedCount: number;
  willDropCompact: boolean;
  error: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function AgentHubRewindDialog({
  open,
  removedCount,
  willDropCompact,
  error,
  onConfirm,
  onCancel,
}: AgentHubRewindDialogProps) {
  return (
    <AppModal open={open} title="回退到这一轮" width={460} onClose={onCancel}>
      <div className="flex flex-col gap-3 text-sm text-xy-text">
        <p>
          确认后将从当前对话中移除 {removedCount} 条消息，仅保留该轮之前的对话内容。
        </p>
        <p className="text-xs text-xy-text-secondary">
          回退仅调整对话记录，不会撤销已执行的操作；主线调整前会自动另存一份回退前备份。
        </p>
        {willDropCompact && (
          <p className="text-xs text-xy-warning">
            回退范围包含已压缩摘要点，确认后当前对话摘要也会取消。
          </p>
        )}
        {error && (
          <div className="rounded-md border border-xy-danger/40 bg-xy-danger/10 p-2 text-xs text-xy-danger" role="alert">
            {error}
          </div>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            取消
          </Button>
          <Button type="button" variant="default" size="sm" onClick={onConfirm}>
            确认回退
          </Button>
        </div>
      </div>
    </AppModal>
  );
}
