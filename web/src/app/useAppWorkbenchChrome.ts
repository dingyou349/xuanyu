import { useEffect, useMemo, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { requestOpenShareExportStudio } from "../components/shareExportEvent";
import type { WorkbenchChromeValue } from "../components/workbench/WorkbenchChromeContext";
import type { TechniqueUiCapabilities } from "../design/techniqueCapabilities";
import { menuById } from "../design/workbench";
import type { ProfileEditorEntry } from "../profile/ProfileModal";
import type { Route } from "../routes/appRoute";

export function formatGlobalTechniqueSwitcherLabel(menuId: string | undefined, topBarKindLabel: string): string {
  if (menuId === "direction" || topBarKindLabel === "星运推运") return "星运";
  const menu = menuById(menuId);
  if (menu?.subtabs && menu.subtabs.length > 1 && menu.label && menu.label !== topBarKindLabel) {
    return `${menu.label} · ${topBarKindLabel}`;
  }
  return topBarKindLabel;
}

export interface UseAppWorkbenchChromeParams {
  isDesktopLayout: boolean;
  page: Route["page"];
  kind?: string;
  menuId?: string;
  subtabId?: string;
  topBarKindLabel: string;
  chartName?: string;
  activeProfileName: string;
  activeCapabilities: TechniqueUiCapabilities;
  hasActiveChart: boolean;
  openTechniquePicker?: () => void;
  openCommandPalette: () => void;
  quickProfileTrigger: MutableRefObject<HTMLElement | undefined>;
  setQuickProfileVisited: Dispatch<SetStateAction<boolean>>;
  setQuickProfileOpen: Dispatch<SetStateAction<boolean>>;
  setPickerOpen: Dispatch<SetStateAction<boolean>>;
  setCommandPaletteOpen: Dispatch<SetStateAction<boolean>>;
  setShowSmallTools: Dispatch<SetStateAction<boolean>>;
  setShowAboutModal: Dispatch<SetStateAction<boolean>>;
  setProfileEditorEntry: Dispatch<SetStateAction<ProfileEditorEntry | undefined>>;
  openProfileModal: (trigger?: HTMLElement) => void;
  openAiForChart: () => void;
  save: () => void;
  recalculateChart: () => void;
  autoStartTechnique?: (kind: string, menuId?: string, subtabId?: string) => void;
  route: MutableRefObject<Route>;
}

export function useAppWorkbenchChrome({
  isDesktopLayout,
  page,
  kind,
  menuId,
  subtabId,
  topBarKindLabel,
  chartName,
  activeProfileName,
  activeCapabilities,
  hasActiveChart,
  openTechniquePicker,
  openCommandPalette,
  quickProfileTrigger,
  setQuickProfileVisited,
  setQuickProfileOpen,
  setPickerOpen,
  setCommandPaletteOpen,
  setShowSmallTools,
  setShowAboutModal,
  setProfileEditorEntry,
  openProfileModal,
  openAiForChart,
  save,
  recalculateChart,
  autoStartTechnique,
  route,
}: UseAppWorkbenchChromeParams): WorkbenchChromeValue | null {
  useEffect(() => {
    setPickerOpen(false);
    setCommandPaletteOpen(false);
    setQuickProfileOpen(false);
    setShowSmallTools(false);
    setShowAboutModal(false);
  }, [page, menuId, subtabId, setCommandPaletteOpen, setPickerOpen, setQuickProfileOpen, setShowAboutModal, setShowSmallTools]);

  useEffect(() => {
    const onOpenQuickProfile = (event: Event) => {
      event.preventDefault();
      setQuickProfileVisited(true);
      setQuickProfileOpen(true);
    };
    const onOpenNewProfile = (event: Event) => {
      event.preventDefault();
      setProfileEditorEntry("new");
      openProfileModal();
    };
    const onGlobalRecalc = (event: Event) => {
      if (event.defaultPrevented || route.current.page !== "chart") return;
      if (hasActiveChart) {
        event.preventDefault();
        recalculateChart();
      }
    };
    window.addEventListener("xuanyu:open-quick-profile", onOpenQuickProfile);
    window.addEventListener("xuanyu:open-new-profile", onOpenNewProfile);
    window.addEventListener("xuanyu:recalculate-chart", onGlobalRecalc);
    return () => {
      window.removeEventListener("xuanyu:open-quick-profile", onOpenQuickProfile);
      window.removeEventListener("xuanyu:open-new-profile", onOpenNewProfile);
      window.removeEventListener("xuanyu:recalculate-chart", onGlobalRecalc);
    };
  }, [hasActiveChart, openProfileModal, recalculateChart, route, setProfileEditorEntry, setQuickProfileOpen, setQuickProfileVisited]);

  const switcherLabel = formatGlobalTechniqueSwitcherLabel(menuId, topBarKindLabel);
  const canNatalQuickSwitch = Boolean(
    activeCapabilities.timeKind === "natal" &&
      activeCapabilities.supportsProfileSwitch &&
      !activeCapabilities.supportsDualPersonInput &&
      menuId !== "direction" &&
      autoStartTechnique,
  );

  return useMemo<WorkbenchChromeValue | null>(
    () =>
      isDesktopLayout && page === "chart"
        ? {
            isDesktop: true,
            kindLabel: topBarKindLabel,
            switcherLabel,
            chartName,
            profileName: activeProfileName,
            canSwitchProfile: activeCapabilities.supportsProfileSwitch,
            canAskAi: hasActiveChart,
            canSave: activeCapabilities.supportsSave && hasActiveChart,
            canExport: activeCapabilities.supportsExport && hasActiveChart,
            onOpenTechniquePicker: openTechniquePicker,
            onOpenCommandPalette: openCommandPalette,
            onSwitchProfile: (trigger) => {
              quickProfileTrigger.current = trigger;
              setQuickProfileVisited(true);
              setQuickProfileOpen(true);
            },
            onAskAi: openAiForChart,
            onSave: save,
            onOpenShareExport: () => requestOpenShareExportStudio({ tab: "poster" }),
            natalQuickSwitch:
              canNatalQuickSwitch && autoStartTechnique
                ? {
                    activeMenuId: menuId,
                    activeKind: kind,
                    profileName: activeProfileName,
                    onSwitch: (nextKind, nextMenuId) => autoStartTechnique(nextKind, nextMenuId),
                  }
                : undefined,
          }
        : null,
    [
      isDesktopLayout,
      page,
      kind,
      menuId,
      topBarKindLabel,
      switcherLabel,
      chartName,
      activeProfileName,
      activeCapabilities.supportsProfileSwitch,
      activeCapabilities.supportsSave,
      activeCapabilities.supportsExport,
      canNatalQuickSwitch,
      autoStartTechnique,
      hasActiveChart,
      openTechniquePicker,
      openCommandPalette,
      quickProfileTrigger,
      setQuickProfileVisited,
      setQuickProfileOpen,
      openAiForChart,
      save,
    ],
  );
}
