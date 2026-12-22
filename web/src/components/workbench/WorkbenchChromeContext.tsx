import { createContext, useContext, type ReactNode } from "react";

export interface WorkbenchChromeValue {
  isDesktop: boolean;
  /** Optional explicit opt-out for callers that mount their own global technique picker. */
  hideTechniqueButton?: boolean;
  kindLabel: string;
  /** Label rendered inside the global technique switcher button (e.g. "辅盘 · 择日盘" / "星运"). */
  switcherLabel?: string;
  chartName?: string;
  profileName?: string;
  canSwitchProfile: boolean;
  canAskAi: boolean;
  canSave: boolean;
  canExport: boolean;
  onOpenTechniquePicker?: () => void;
  onOpenCommandPalette: () => void;
  onSwitchProfile: (trigger?: HTMLElement) => void;
  onAskAi: () => void;
  onSave: () => void;
  onOpenShareExport: () => void;
  /** Desktop standalone natal-only quick switcher (strictly capability-isolated). */
  natalQuickSwitch?: {
    activeMenuId?: string;
    activeKind?: string;
    profileName?: string;
    onSwitch: (kind: string, menuId: string) => void;
  };
}

const WorkbenchChromeContext = createContext<WorkbenchChromeValue | null>(null);

export function WorkbenchChromeProvider({
  value,
  children,
}: {
  value: WorkbenchChromeValue | null;
  children: ReactNode;
}) {
  return (
    <WorkbenchChromeContext.Provider value={value}>
      {children}
    </WorkbenchChromeContext.Provider>
  );
}

export function useWorkbenchChrome(): WorkbenchChromeValue | null {
  return useContext(WorkbenchChromeContext);
}

const EmbeddedPreviewContext = createContext<boolean>(false);

/** Marks charts mounted inside `#home` DualCoreObservatory side stage for streamlined embedded chrome. */
export function EmbeddedPreviewProvider({
  value = true,
  children,
}: {
  value?: boolean;
  children: ReactNode;
}) {
  return (
    <EmbeddedPreviewContext.Provider value={value}>
      {children}
    </EmbeddedPreviewContext.Provider>
  );
}

export function useIsEmbeddedPreview(): boolean {
  return useContext(EmbeddedPreviewContext);
}
