import "@/styles/modules/metaphysics/metaphysics.css";
import "@/styles/modules/metaphysics/metaphysics-ios27.css";
import "./renderers/workbench-renderers.css";
import { GenericFallbackResult } from "./results/GenericResultBlocks";
import { renderEasternModuleResult } from "./results/EasternModuleResults";
import { renderWesternModuleResult } from "./results/WesternModuleResults";
import type { ModuleResultsProps } from "./results/resultTypes";
import { object } from "./utils/resultValue";

export { DataView } from "./components/result/DataView";
export type { ModuleResultsProps } from "./results/resultTypes";

const DEDICATED_STUDIO_KINDS = ["astrology", "bazi", "ziwei", "qizheng", "qizhengkin"];

export function ModuleResults(props: ModuleResultsProps) {
  const { chart } = props;
  if (DEDICATED_STUDIO_KINDS.includes(chart.kind)) {
    // 这五个 kind 在 ResultPanel 中已由专用面板接管，正常分发不会走到本组件；
    // 一旦走到说明分发条件失效，展示可见降级说明而非静默空白。
    return (
      <div role="status" style={{ padding: "12px 4px", fontSize: 12, opacity: 0.75 }}>
        该技法结果请在对应主排盘面板中查看，当前视图暂无可显示内容。
      </div>
    );
  }
  const r = object(chart.result);
  return (
    renderWesternModuleResult(props, r) ??
    renderEasternModuleResult(props, r) ?? (
      <GenericFallbackResult kind={chart.kind} result={r} />
    )
  );
}
