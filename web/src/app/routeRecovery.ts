import { requiresWorkbenchOptions, resolveWorkbench } from "../design/workbench";
import { resolveTechniqueCapabilities } from "../design/techniqueCapabilities";
import { safeZoneCurrentCivil } from "../design/techniqueCapabilityParams";
import { directionProfileKey as profileKey } from "../profile/profileIdentity";
import { getActiveProfile } from "../profile/profileManager";
import type { Route } from "../routes/appRoute";
import type { Kind, ModuleDefinition } from "../types";

export function sameRoute(a: Route, b: Route): boolean {
  return (
    a.page === b.page &&
    a.step === b.step &&
    a.mode === b.mode &&
    a.menu === b.menu &&
    a.subtab === b.subtab &&
    a.view === b.view &&
    a.referenceDate === b.referenceDate &&
    a.inputKind === b.inputKind &&
    a.viewId === b.viewId &&
    a.localId === b.localId &&
    a.tab === b.tab &&
    a.communityPostId === b.communityPostId &&
    a.inviteCode === b.inviteCode &&
    a.modal === b.modal &&
    a.save === b.save
  );
}

export type UnhydratedRecoveryPlan =
  | { action: "input" }
  | {
      action: "calculate";
      targetKind: string;
      params: Record<string, unknown>;
      name: string;
      profileKey: string;
      menuId?: string;
      subtabId?: string;
    };

export function resolveUnhydratedRecovery(
  next: Route,
  fallbackKind: Kind,
  modules: ModuleDefinition[],
): UnhydratedRecoveryPlan | null {
  if (next.page !== "chart" || next.step !== "result" || next.mode === "direction" || next.menu === "direction") {
    return null;
  }
  const selection = resolveWorkbench(next.menu, next.subtab, fallbackKind);
  const targetKind = selection?.kind || fallbackKind;
  if (!targetKind) return null;
  const targetMenu = selection?.menu.id ?? next.menu;
  const targetSubtab = selection?.subtab?.id ?? next.subtab;
  const targetModule = modules.find((item) => item.kind === targetKind);
  if (targetKind === "synastry" || targetKind === "composite" || (!targetMenu && requiresWorkbenchOptions(targetModule))) {
    return { action: "input" };
  }
  const profile = getActiveProfile();
  const caps = resolveTechniqueCapabilities({ menuId: targetMenu, subtabId: targetSubtab, kind: targetKind });
  const useNow = caps.defaultTimeSource === "now";
  const moment = useNow ? safeZoneCurrentCivil(profile.zone) : null;
  const launchName = useNow ? (selection?.label ?? "排盘") : profile.name;
  return {
    action: "calculate",
    targetKind,
    params: {
      date: moment?.date ?? profile.date,
      time: moment?.time ?? profile.time,
      zone: moment?.zone ?? profile.zone,
      latitude: profile.latitude,
      longitude: profile.longitude,
      ...(caps.requiresGender ? { gender: profile.gender } : {}),
      cityName: profile.cityName,
      place: profile.cityName,
    },
    name: launchName,
    profileKey: profileKey(profile),
    menuId: targetMenu,
    subtabId: targetSubtab,
  };
}
