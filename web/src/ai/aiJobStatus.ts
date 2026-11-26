/**
 * 任务状态标签：把「成功 / 失败 / 其余」三种状态收成一处。
 *
 * 适用场景：历史分析任务列表（AiHistoryList）与任务详情卡（AiTaskOutputView）
 * 各自渲染同一个后端 job.status，此前两处各写一遍同样的三元表达式，
 * 三色分工一改就得改两遍——失败态尤其容易一路抄成同一个底色。
 *
 * 三色分工：成功用当令色（节气色，界面里表示「气顺」），失败用朱砂
 * （判定与危险态），进行中用墨色层（无言的中性等待）。底色只做 10% 洗淡，
 * 与「忌」框同一套做法，不做实心胶囊。
 */

export type JobStatusTone = "success" | "failed" | "pending";

/** 把 job.status 归类成三种视觉语气。 */
export function jobStatusTone(status: string | undefined | null): JobStatusTone {
  if (status === "SUCCEEDED") return "success";
  if (status === "FAILED") return "failed";
  return "pending";
}

/** 状态标签的底色。 */
export function jobStatusBackground(status: string | undefined | null): string {
  const tone = jobStatusTone(status);
  if (tone === "failed") return "color-mix(in srgb, var(--xy-seal) 10%, transparent)";
  if (tone === "success") return "var(--xy-term-wash)";
  return "var(--xy-surface-sunken)";
}

/** 状态标签的文字色。 */
export function jobStatusColor(status: string | undefined | null): string {
  const tone = jobStatusTone(status);
  if (tone === "failed") return "var(--xy-danger)";
  if (tone === "success") return "var(--xy-success)";
  return "var(--xy-gold)";
}
