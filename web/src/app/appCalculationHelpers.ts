import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import { getSession, getSessionGeneration, isSessionCurrent } from "../api";
import type { QuantifiedView, TechniqueMenuItem, TechniqueSubtab } from "../design/techniqueMenu";
import { recallSubTab } from "../design/subTabMemory";
import type { TemporaryDirectionSource } from "../direction/temporaryDirectionSource";
import {
  relativePairIdentity,
  rememberRelativeOrbs,
  type RelativeOrbSettings,
} from "../platform/relative/relativeOrbSession";
import type { UserProfile } from "../profile/profileManager";
import { preloadResultWorkspace } from "../resultWorkspaceLoaders";
import { routeHash, type Route } from "../routes/appRoute";
import {
  loadLatestWorkbenchView,
  loadRelativeReturnTarget,
  loadWorkbenchView,
  saveWorkbenchDraft,
  workbenchDraftIdentity,
  type RelativeReturnTarget,
  type WorkbenchSource,
  type WorkbenchView,
} from "../routes/workbenchSession";
import type { Chart, Kind, ModuleDefinition, ResultProvenance, SavedCalculation } from "../types";
import { prepareQuickSynastryLaunch } from "./synastryRecentPair";

export interface AppCalculationActionsDeps {
  kind: Kind;
  setKind: Dispatch<SetStateAction<Kind>>;
  setMenuId: Dispatch<SetStateAction<string | undefined>>;
  setSubtabId: Dispatch<SetStateAction<string | undefined>>;
  page: string;
  step: "input" | "result";
  modules: ModuleDefinition[];
  selectedModule: ModuleDefinition;
  activeMenu?: TechniqueMenuItem;
  activeSubtab?: TechniqueSubtab;
  activeProfile: UserProfile;
  profileIdentity: string;
  chart: Chart | null;
  chartProfileKey: string | null;
  formSource: WorkbenchSource;
  setFormSource: Dispatch<SetStateAction<WorkbenchSource>>;
  formDraft?: Record<string, string>;
  setFormDraft: Dispatch<SetStateAction<Record<string, string>>>;
  formError: string;
  setFormError: Dispatch<SetStateAction<string>>;
  calculating: boolean;
  setCalculating: Dispatch<SetStateAction<boolean>>;
  calculateEpoch: MutableRefObject<number>;
  route: MutableRefObject<Route>;
  views: MutableRefObject<Map<string, WorkbenchView>>;
  currentView: MutableRefObject<WorkbenchView | null>;
  liveSanshiOptions: MutableRefObject<{
    source: Chart;
    options: Record<string, string | number | boolean>;
    workspace: Record<string, string | number>;
  } | null>;
  relativeReturnTarget: MutableRefObject<RelativeReturnTarget | null>;
  readyCount: number;
  setDirectionSource: Dispatch<SetStateAction<TemporaryDirectionSource | null>>;
  setDirectionRecoveryRequired: Dispatch<SetStateAction<boolean>>;
  setNotice: Dispatch<SetStateAction<string>>;
  show: (view: WorkbenchView | null, preserveResultIdentity?: boolean) => void;
  push: (next: Route, retainedAiDirection?: boolean) => void;
  openResult: (
    value: SavedCalculation,
    source: ResultProvenance,
    calculationProfileKey?: string,
    temporaryOwnerKey?: string,
    replaceSource?: Chart,
  ) => void;
  triggerTechnique: (
    targetKind: string,
    params?: Partial<Chart["params"]> | Record<string, unknown>,
    name?: string,
    options?: {
      force?: boolean;
      profileKey?: string;
      fullAstrology?: boolean;
      freshProfile?: boolean;
      updateShuSuan?: boolean;
      temporaryOwnerKey?: string;
      menuId?: string;
      subtabId?: string;
    },
  ) => void;
}

export interface AutoStartTechniqueRequest {
  settings?: Record<string, unknown>;
  fullAstrology?: boolean;
  moment?: { date: string; time: string; zone?: string };
  view?: QuantifiedView;
  referenceDate?: string;
  freshProfile?: boolean;
  profileOverride?: UserProfile;
}

export interface ParkedDivinationEntry {
  view: WorkbenchView;
  viewId?: string;
  localId?: string;
  profile: string;
  generation: number;
}

export function runOpenMultiFromSingle(
  deps: Pick<
    AppCalculationActionsDeps,
    | "profileIdentity"
    | "chart"
    | "activeProfile"
    | "setKind"
    | "setMenuId"
    | "setSubtabId"
    | "setFormDraft"
    | "show"
    | "push"
    | "triggerTechnique"
    | "relativeReturnTarget"
    | "calculateEpoch"
    | "setCalculating"
    | "views"
  > & {
    autoStartTechnique: (nextKind: string, nextMenu?: string, nextSubtab?: string) => void;
  },
  settings?: RelativeOrbSettings,
  secondaryProfile?: UserProfile | null,
) {
  const {
    profileIdentity,
    chart,
    activeProfile,
    setKind,
    setMenuId,
    setSubtabId,
    setFormDraft,
    show,
    push,
    triggerTechnique,
    relativeReturnTarget,
    calculateEpoch,
    setCalculating,
    views,
    autoStartTechnique,
  } = deps;
  const tab = recallSubTab("relativechart");
  if (secondaryProfile) {
    const { primaryName, pairParams, synDraft } = prepareQuickSynastryLaunch(
      profileIdentity,
      chart,
      activeProfile,
      secondaryProfile,
    );
    rememberRelativeOrbs(relativePairIdentity(pairParams), settings);
    setKind("synastry" as Kind);
    setMenuId("relativechart");
    setSubtabId(tab);
    setFormDraft(synDraft);
    saveWorkbenchDraft("synastry", workbenchDraftIdentity(profileIdentity, "profile"), synDraft);
    show(null);
    push({ page: "chart", step: "result", menu: "relativechart", subtab: tab });
    triggerTechnique("synastry", pairParams, primaryName, { force: true });
    preloadResultWorkspace("synastry", "synastry");
    return;
  }
  const target = relativeReturnTarget.current ?? loadRelativeReturnTarget();
  if (target && "localId" in target) {
    rememberRelativeOrbs(target.pairIdentity, settings);
    calculateEpoch.current++;
    setCalculating(false);
    show(null);
    const nextRoute: Route = {
      page: "chart",
      step: "result",
      menu: "relativechart",
      subtab: tab,
      localId: target.localId,
    };
    const prevState = history.state as Record<string, unknown> | null;
    const isAlreadyChart = (prevState?.xuanyu as Route | undefined)?.page === "chart";
    const nextState = isAlreadyChart
      ? { ...prevState, xuanyu: nextRoute }
      : { xuanyu: nextRoute, xuanyuCanBack: true, xuanyuOriginPage: "techniques", xuanyuChartDepth: 0 };
    if (isAlreadyChart) history.replaceState(nextState, "", routeHash(nextRoute));
    else history.pushState(nextState, "", routeHash(nextRoute));
    window.dispatchEvent(new PopStateEvent("popstate"));
    return;
  }
  const userId = getSession()?.user.id;
  const currentGeneration = getSessionGeneration();
  const usable = (view: { chart: Chart; provenance: ResultProvenance } | null | undefined) =>
    view?.chart.kind === "synastry" &&
    (view.provenance.origin !== "cloud" ||
      (view.provenance.userId === userId && isSessionCurrent(view.provenance.generation)));
  const targetView =
    target && "viewId" in target
      ? (views.current.get(target.viewId) ?? loadWorkbenchView(target.viewId, userId, currentGeneration))
      : null;
  const memoryEntry = !target
    ? Array.from(views.current.entries())
        .reverse()
        .find(([, view]) => usable(view))
    : undefined;
  const saved =
    target && "viewId" in target
      ? usable(targetView) && targetView
        ? { id: target.viewId, view: targetView }
        : null
      : memoryEntry
        ? { id: memoryEntry[0], view: memoryEntry[1] }
        : loadLatestWorkbenchView("synastry", userId, currentGeneration);
  if (!saved) {
    autoStartTechnique("synastry", "relativechart", tab);
    return;
  }
  rememberRelativeOrbs(target?.pairIdentity || relativePairIdentity(saved.view.chart.params), settings);
  calculateEpoch.current++;
  setCalculating(false);
  views.current.set(saved.id, saved.view);
  show(saved.view);
  push({
    page: "chart",
    step: "result",
    menu: "relativechart",
    subtab: tab,
    viewId: saved.id,
    ...(saved.view.provenance.origin === "local" ? { localId: saved.view.provenance.id } : {}),
  });
}
