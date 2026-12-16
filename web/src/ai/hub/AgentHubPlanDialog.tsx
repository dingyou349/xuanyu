import { AppModal } from "@/components/ui/adaptive-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { PlanToolData, ReadOnlyPlan } from "../actionPlan";
import type { AiLocalMaterial } from "../aiWorkspaceStore";
import type { ComplexPlanChoice } from "../complexPlan";

export interface AgentHubPlanDialogProps {
  open: boolean;
  goal: string;
  plan: ReadOnlyPlan | null;
  data: PlanToolData[];
  busy?: boolean;
  complex?: {
    materials: AiLocalMaterial[];
    choice: ComplexPlanChoice;
    prepared: boolean;
    error: string;
    onChangePlan: (next: ReadOnlyPlan) => void;
    onChangeChoice: (next: ComplexPlanChoice) => void;
    onPrepare: () => void;
  } | null;
  onApprove: () => void;
  onCancel: () => void;
}

export function AgentHubPlanDialog({
  open, goal, plan, data, busy = false, complex = null, onApprove, onCancel,
}: AgentHubPlanDialogProps) {
  if (!plan) return null;
  return (
    <AppModal open={open} title="审核只读计划" width={600} onClose={onCancel}>
      <div className="flex flex-col gap-3 text-xs text-xy-text">
        <div>
          <p className="font-semibold text-xy-text">目标：{goal}</p>
          <p className="mt-1 text-xy-text-secondary">{plan.summary}</p>
        </div>

        <div className="flex flex-col gap-2 rounded-lg border border-xy-hairline bg-xy-surface-sunken/40 p-2.5">
          <span className="font-medium text-xy-text">计划步骤（只读）</span>
          <ol className="space-y-1.5">
            {plan.steps.map((step, idx) => (
              <li key={idx} className="flex flex-wrap items-center gap-2">
                {complex ? (
                  <>
                    <Input
                      aria-label={`步骤 ${idx + 1} 内容`}
                      value={step.purpose}
                      onChange={(e) => {
                        const nextSteps = plan.steps.map((s, i) => (i === idx ? { ...s, purpose: e.target.value } : s));
                        complex.onChangePlan({ ...plan, steps: nextSteps });
                      }}
                      className="flex-1 min-w-[180px]"
                    />
                    <NativeSelect
                      aria-label={`步骤 ${idx + 1} 来源`}
                      value={step.tool ?? ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        const nextTool = val ? (val as ReadOnlyPlan["steps"][number]["tool"]) : null;
                        const nextSteps = plan.steps.map((s, i) => (i === idx ? { ...s, tool: nextTool } : s));
                        complex.onChangePlan({ ...plan, steps: nextSteps });
                      }}
                    >
                      <option value="">综合（不调用工具）</option>
                      <option value="search_zeri">黄历择日</option>
                      <option value="get_current_context">当前命盘与技法</option>
                      <option value="read_enabled_materials">已启用资料</option>
                    </NativeSelect>
                  </>
                ) : (
                  <>
                    <span>{idx + 1}. {step.purpose}</span>
                    {step.tool && <span className="text-xy-text-muted">[{step.tool}]</span>}
                  </>
                )}
              </li>
            ))}
          </ol>
        </div>

        {complex && complex.materials.length > 0 && (
          <div className="flex flex-col gap-1.5 rounded-lg border border-xy-hairline p-2.5">
            <span className="font-medium text-xy-text">可选参考资料</span>
            {complex.materials.map((m) => {
              const checked = complex.choice.materials.includes(m.id);
              return (
                <label key={m.id} className="flex items-center gap-2 cursor-pointer">
                  <Checkbox
                    aria-label={m.name}
                    checked={checked}
                    onCheckedChange={(v) => {
                      const nextIds = v
                        ? [...new Set([...complex.choice.materials, m.id])]
                        : complex.choice.materials.filter((id) => id !== m.id);
                      complex.onChangeChoice({ ...complex.choice, materials: nextIds });
                    }}
                  />
                  <span>{m.name}</span>
                </label>
              );
            })}
          </div>
        )}

        {complex?.error && <p className="text-xs text-xy-danger" role="alert">{complex.error}</p>}

        {plan.risks.length > 0 && (
          <div className="rounded-lg border border-xy-hairline p-2.5 text-xy-text-secondary">
            <span className="font-medium text-xy-text">注意事项：</span>
            {plan.risks.join("；")}
          </div>
        )}

        {data.length > 0 && (
          <div className="flex max-h-48 flex-col gap-2 overflow-y-auto rounded-lg border border-xy-hairline p-2.5">
            <span className="font-medium text-xy-text">拟随执行请求发送的只读资料</span>
            {data.map((item, idx) => (
              <div key={`${item.tool}-${idx}`} className="flex flex-col gap-0.5">
                <strong className="text-xy-text">{item.label}</strong>
                <pre className="whitespace-pre-wrap text-[11px] text-xy-text-secondary">{item.content}</pre>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            取消
          </Button>
          {complex && (
            <Button type="button" variant="outline" size="sm" onClick={complex.onPrepare}>
              准备并核对数据
            </Button>
          )}
          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={busy || (Boolean(complex) && !complex?.prepared)}
            onClick={onApprove}
          >
            批准并执行
          </Button>
        </div>
      </div>
    </AppModal>
  );
}
