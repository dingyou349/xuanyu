import type { PlanToolData, ReadOnlyPlan } from "../actionPlan";
import type { ComplexPlanSource } from "../complexPlan";
import type { ModelRoute } from "../modelRouting";

export interface PendingPlanState {
  goal: string;
  plan: ReadOnlyPlan;
  data: PlanToolData[];
  signature: string;
  authority: string;
  storageSnapshot: string;
  archiveVersion: string;
  model: string;
  route?: ModelRoute;
  complex?: ComplexPlanSource;
}
