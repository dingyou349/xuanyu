import { useEffect, useRef, type FormEvent } from "react";
import { getSessionGeneration } from "../api";
import { serializeOptions } from "../ModuleForm";
import { hasManticCastOptions, manticCastOptions } from "../platform/manticCastOptions";
import { chartZoneCurrentCivil } from "../components/time/civilZone";
import { resolveWorkbench, requiresWorkbenchOptions } from "../design/workbench";
import { resolveTechniqueCapabilities, techniqueTimeLabels } from "../design/techniqueCapabilities";
import { buildBlankDraftForCapabilities, safeZoneCurrentCivil } from "../design/techniqueCapabilityParams";
import { loadRecentSynastryPair } from "./synastryRecentPair";
import { submitTechniqueCalculation } from "./appCalculationSubmit";
import type { RouteMode } from "../routes/appRoute";
import {
  loadWorkbenchDraft,
  loadWorkbenchSource,
  saveWorkbenchDraft,
  saveWorkbenchSource,
  workbenchDraftIdentity,
} from "../routes/workbenchSession";
import type { RelativeOrbSettings } from "../platform/relative/relativeOrbSession";
import { temporaryDirectionSource } from "../direction/temporaryDirectionSource";
import { directionProfileKey as profileKey } from "../profile/profileIdentity";
import { preloadResultWorkspace } from "../resultWorkspaceLoaders";
import { prefetchTechniqueEntryDependencies } from "../techniquePrewarm";
import { clearSharedTemporaryBirthDraft } from "../pages/technique/techniqueTemporaryDraft";
import type { UserProfile } from "../profile/profileManager";
import type { Kind } from "../types";
import {
  runOpenMultiFromSingle,
  type AppCalculationActionsDeps,
  type AutoStartTechniqueRequest,
  type ParkedDivinationEntry,
} from "./appCalculationHelpers";

export type { AppCalculationActionsDeps } from "./appCalculationHelpers";

export function useAppCalculationActions(deps: AppCalculationActionsDeps) {
  const {
    kind,
    setKind,
    setMenuId,
    setSubtabId,
    page,
    step,
    modules,
    selectedModule,
    activeMenu,
    activeSubtab,
    activeProfile,
    profileIdentity,
    chart,
    chartProfileKey,
    formSource,
    setFormSource,
    formDraft = {},
    setFormDraft,
    formError,
    setFormError,
    calculating,
    setCalculating,
    calculateEpoch,
    route,
    views,
    currentView,
    liveSanshiOptions,
    relativeReturnTarget,
    readyCount,
    setDirectionSource,
    setDirectionRecoveryRequired,
    setNotice,
    show,
    push,
    openResult,
    triggerTechnique,
  } = deps;

  const parkedDivination = useRef(new Map<string, ParkedDivinationEntry>());

  const autoStartTechnique = (
    nextKind: string,
    nextMenu?: string,
    nextSubtab?: string,
    request?: AutoStartTechniqueRequest,
  ) => {
    const selection = resolveWorkbench(nextMenu, nextSubtab, nextKind);
    const matchedSubtab = selection?.subtab ?? selection?.menu.subtabs?.find((tab) => tab.kind === nextKind);
    const resolvedKind = (matchedSubtab?.kind ?? nextKind) as Kind;
    const resolvedMenuId = selection?.menu.id ?? nextMenu;

    if (resolvedMenuId === "direction") {
      const previous = route.current;
      const view = currentView.current;
      const explicitTemporary =
        previous.page === "chart" &&
        previous.step === "result" &&
        previous.menu !== "direction" &&
        previous.mode !== "direction" &&
        view?.chart === chart &&
        view.temporaryOwnerKey === profileIdentity;
      const temporary = explicitTemporary ? temporaryDirectionSource(view, previous.viewId, profileIdentity) : null;
      if (explicitTemporary && !temporary) {
        setNotice("临时本命盘的出生资料不完整，无法进入星运；请先检查日期、时区和经纬度。");
        return;
      }
      setKind(resolvedKind);
      setMenuId(resolvedMenuId);
      setSubtabId(matchedSubtab?.id ?? nextSubtab);
      setDirectionSource(temporary);
      setDirectionRecoveryRequired(false);
      push({
        page: "chart",
        step: chart ? "result" : "input",
        mode: "direction",
        menu: "direction",
        ...(temporary ? { viewId: temporary.viewId } : {}),
      });
      return;
    }

    setKind(resolvedKind);
    setMenuId(resolvedMenuId);
    setSubtabId(matchedSubtab?.id ?? nextSubtab);
    const routeMode: RouteMode = "natal";
    const routeMenu = selection?.menu.id ?? nextMenu;
    const siblingNavigation =
      route.current.page === "chart" && route.current.menu === "cnyibu" && routeMenu === "cnyibu";
    const currentKind = currentView.current?.chart.kind;
    if (
      siblingNavigation &&
      currentView.current &&
      currentKind &&
      selection?.menu.subtabs?.some((tab) => tab.kind === currentKind) &&
      resolvedKind !== currentKind
    ) {
      const live = liveSanshiOptions.current;
      const updatedView =
        live?.source === currentView.current.chart && route.current.viewId
          ? views.current.get(route.current.viewId)
          : undefined;
      parkedDivination.current.set(currentKind, {
        view: updatedView ?? currentView.current,
        viewId: route.current.viewId,
        localId: route.current.localId,
        profile: profileIdentity,
        generation: getSessionGeneration(),
      });
    } else if (!siblingNavigation) {
      parkedDivination.current.clear();
    }

    const candidate = parkedDivination.current.get(resolvedKind);
    const parked =
      siblingNavigation && candidate?.profile === profileIdentity && candidate.generation === getSessionGeneration()
        ? candidate
        : null;
    const needsOptionInput = !routeMenu && requiresWorkbenchOptions(modules.find((m) => m.kind === resolvedKind));

    if (resolvedKind === "synastry") {
      const recent = loadRecentSynastryPair(profileIdentity);
      if (recent) {
        const sub = matchedSubtab?.id ?? nextSubtab;
        setFormDraft(recent.synDraft);
        push({
          page: "chart",
          step: "result",
          mode: routeMode,
          ...(routeMenu ? { menu: routeMenu } : {}),
          ...(routeMenu && sub ? { subtab: sub } : {}),
        });
        triggerTechnique("synastry", recent.pairParams, recent.primaryName, {
          force: true,
          menuId: routeMenu,
          subtabId: sub,
        });
        preloadResultWorkspace("synastry", "synastry");
        return;
      }
    }
    if (resolvedKind === "synastry" || needsOptionInput) {
      calculateEpoch.current++;
      setCalculating(false);
      const source = loadWorkbenchSource(resolvedKind, profileIdentity);
      setFormSource(source);
      setFormDraft(loadWorkbenchDraft(resolvedKind, workbenchDraftIdentity(profileIdentity, source)));
      setNotice("");
      push({
        page: "chart",
        step: "input",
        mode: routeMode,
        ...(needsOptionInput ? { inputKind: resolvedKind } : {}),
        ...(routeMenu ? { menu: routeMenu } : {}),
        ...(routeMenu && (matchedSubtab?.id ?? nextSubtab) ? { subtab: matchedSubtab?.id ?? nextSubtab } : {}),
      });
      return;
    }

    const artsBirth =
      ["dongya", "zhufang"].includes(resolvedKind) && chart && ["dongya", "zhufang"].includes(chart.kind)
        ? chart
        : null;

    if (parked) {
      calculateEpoch.current++;
      setCalculating(false);
      setNotice("");
      show(parked.view);
      push({
        page: "chart",
        step: "result",
        mode: routeMode,
        menu: "cnyibu",
        subtab: matchedSubtab?.id ?? nextSubtab,
        ...(parked.viewId ? { viewId: parked.viewId } : {}),
        ...(parked.localId ? { localId: parked.localId } : {}),
      });
      return;
    }

    if (chart && (chart.kind !== resolvedKind || request?.freshProfile)) show(null);
    push({
      page: "chart",
      step: "result",
      mode: routeMode,
      ...(routeMenu ? { menu: routeMenu } : {}),
      ...(routeMenu && (matchedSubtab?.id ?? nextSubtab) ? { subtab: matchedSubtab?.id ?? nextSubtab } : {}),
      ...(request?.view ? { view: request.view } : {}),
      ...(request?.referenceDate ? { referenceDate: request.referenceDate } : {}),
    });

    const targetProfile = request?.profileOverride ?? activeProfile;
    const launchMenuId = routeMenu;
    const launchSubtabId = matchedSubtab?.id ?? nextSubtab;
    const launchCaps = resolveTechniqueCapabilities({ menuId: launchMenuId, subtabId: launchSubtabId, kind: resolvedKind });
    const useNowLaunch = launchCaps.defaultTimeSource === "now" && !request?.moment && !artsBirth;
    const launchMoment = useNowLaunch ? safeZoneCurrentCivil(targetProfile.zone) : request?.moment;
    const defaultEventLabel = matchedSubtab?.label ?? selection?.menu.label ?? "起课";
    const launchName = artsBirth?.name ?? (launchCaps.defaultTimeSource === "now" ? defaultEventLabel : targetProfile.name);
    const launchParams = {
      date: launchMoment?.date ?? targetProfile.date,
      time: launchMoment?.time ?? targetProfile.time,
      zone: launchMoment?.zone ?? targetProfile.zone,
      latitude: targetProfile.latitude,
      longitude: targetProfile.longitude,
      ...(launchCaps.requiresGender ? { gender: targetProfile.gender } : {}),
      cityName: targetProfile.cityName,
      place: targetProfile.cityName,
      ...(artsBirth?.params ?? {}),
      ...(request?.fullAstrology
        ? { ...request.settings, birth: `${targetProfile.date} ${targetProfile.time}`, ad: String(targetProfile.date).startsWith("-") ? -1 : 1 }
        : {}),
    };
    triggerTechnique(resolvedKind, launchParams, launchName, {
      fullAstrology: request?.fullAstrology,
      freshProfile: request?.freshProfile,
      menuId: launchMenuId,
      subtabId: launchSubtabId,
      ...(artsBirth ? { profileKey: chartProfileKey ?? "" } : {}),
    });
    preloadResultWorkspace(
      resolvedKind,
      matchedSubtab?.variant ?? (resolvedKind === "zeri" ? (matchedSubtab?.id ?? nextSubtab) : undefined),
    );
    prefetchTechniqueEntryDependencies(resolvedKind, launchParams, launchName);
  };

  function quickCastQimen() {
    let moment: ReturnType<typeof chartZoneCurrentCivil>;
    try {
      moment = chartZoneCurrentCivil(new Date(), activeProfile.zone);
    } catch {
      setNotice("当前档案的时区无效，请在档案中检查出生城市与时区后重试。");
      return;
    }
    autoStartTechnique("qimen", "dunjia", undefined, { moment });
  }

  const openMultiFromSingle = (settings?: RelativeOrbSettings, secondaryProfile?: UserProfile | null) =>
    runOpenMultiFromSingle(
      {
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
      },
      settings,
      secondaryProfile,
    );

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!modules.some((module) => module.kind === kind)) {
      setFormError("当前技法不在本机目录中，请重新选择后再排盘。");
      return;
    }
    const f = new FormData(event.currentTarget);
    let options;
    try {
      options = manticCastOptions(kind, {
        ...(kind === "jinkou" ? { difen: "auto" } : {}),
        ...(kind === "india" && chart?.kind === "india" ? chart.params.options : {}),
        ...serializeOptions(f, selectedModule),
      });
      setFormError("");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "模块参数无效");
      return;
    }
    if (calculating) return;
    const epoch = ++calculateEpoch.current;
    const calcCapabilities = resolveTechniqueCapabilities({ menuId: activeMenu?.id, subtabId: activeSubtab?.id, kind });
    const profileFields: Record<string, string> = {
      date: activeProfile.date,
      time: activeProfile.time,
      zone: activeProfile.zone,
      latitude: String(activeProfile.latitude),
      longitude: String(activeProfile.longitude),
      ...(calcCapabilities.requiresGender ? { gender: activeProfile.gender } : {}),
      cityName: activeProfile.cityName ?? "",
    };
    const requestProfileKey =
      formSource === "profile" &&
      Object.entries(profileFields).every(([name, value]) => String(f.get(name) ?? "") === value)
        ? profileKey(activeProfile)
        : undefined;
    const temporaryOwnerKey = kind === "astrology" && !requestProfileKey ? profileIdentity : undefined;
    setCalculating(true);
    setNotice("");

    const effCityName =
      (f.get("cityName") as string | null) ?? (f.get("place") as string | null) ?? activeProfile.cityName;
    const astroCalibParams: Record<string, number> = calcCapabilities.usesAstroHouseZodiac
      ? {
          hsys: Number(f.get("hsys") !== null && f.get("hsys") !== "" ? f.get("hsys") : 1),
          zodiacal: Number(f.get("zodiacal") || 0),
        }
      : {};
    const submittedGender = String(
      f.get("gender") ||
        formDraft.gender ||
        (calcCapabilities.requiresGender || !calcCapabilities.supportsDualPersonInput ? activeProfile.gender : "") ||
        "male",
    );

    submitTechniqueCalculation({
      formData: f,
      kind,
      selectedModule,
      options,
      effCityName,
      astroCalibParams,
      submittedGender,
      requestProfileKey,
      temporaryOwnerKey,
      activeProfileName: activeProfile.name,
      profileIdentity,
      epoch,
      calculateEpoch,
      setCalculating,
      setFormError,
      openResult,
      hasManticOptions: hasManticCastOptions(kind),
    });
  }

  function startNewChart() {
    const caps = resolveTechniqueCapabilities({ menuId: activeMenu?.id, subtabId: activeSubtab?.id, kind });
    if (!caps.supportsInputForm) return;
    setFormError("");
    clearSharedTemporaryBirthDraft();
    const draft = buildBlankDraftForCapabilities(caps);
    setFormSource("temporary");
    saveWorkbenchSource(kind, profileIdentity, "temporary");
    setFormDraft(draft);
    saveWorkbenchDraft(kind, workbenchDraftIdentity(profileIdentity, "temporary"), draft);
    push({
      page: "chart",
      step: "input",
      inputKind: kind,
      ...(activeMenu?.id ? { menu: activeMenu.id } : {}),
      ...(activeSubtab?.id ? { subtab: activeSubtab.id } : {}),
    });
    setNotice(techniqueTimeLabels(caps.timeKind).newNotice);
  }

  function recalculateChart() {
    if (chart) triggerTechnique(chart.kind, chart.params, chart.name, chart.kind === "astrology" ? { force: true } : undefined);
  }

  function retryFailedChart() {
    if (calculating) return;
    setFormError("");
    setNotice("");
    if (chart && chart.kind === kind) {
      recalculateChart();
      return;
    }
    triggerTechnique(kind, undefined, undefined, { force: true, menuId: activeMenu?.id, subtabId: activeSubtab?.id });
  }

  const retryFailedChartRef = useRef(retryFailedChart);
  retryFailedChartRef.current = retryFailedChart;
  const chartRecoveryStateRef = useRef({ page, step, formError, calculating });
  chartRecoveryStateRef.current = { page, step, formError, calculating };

  useEffect(() => {
    if (readyCount <= 0) return;
    const state = chartRecoveryStateRef.current;
    if (state.page === "chart" && state.step === "result" && state.formError && !state.calculating) {
      retryFailedChartRef.current();
    }
  }, [readyCount]);

  function editWorkbenchInput() {
    push({ ...route.current, step: "input", inputKind: kind, viewId: undefined, localId: undefined });
  }

  return {
    autoStartTechnique,
    quickCastQimen,
    openMultiFromSingle,
    calculate,
    startNewChart,
    recalculateChart,
    retryFailedChart,
    editWorkbenchInput,
  };
}
