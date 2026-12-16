import { createContext, useContext, useMemo, type ReactNode } from "react";

export interface MobileSheetScope {
  /** Use Apple Maps minimal gesture sheet on phones (omit detent bar, crisp single-line header). */
  minimalWorkbenchSheet: boolean;
  /** Render FieldSelect as a native iOS bottom Action Sheet picker on phones (< 768px). */
  nativeMobileSelect: boolean;
}

const DEFAULT_MOBILE_SHEET_SCOPE: MobileSheetScope = {
  minimalWorkbenchSheet: false,
  nativeMobileSelect: false,
};

const MobileSheetScopeContext = createContext<MobileSheetScope>(DEFAULT_MOBILE_SHEET_SCOPE);

/** Opt-in provider to activate Apple HIG mobile sheet ergonomics for a specific workbench. */
export function MobileSheetScopeProvider({
  minimalWorkbenchSheet = false,
  nativeMobileSelect = false,
  children,
}: Partial<MobileSheetScope> & { children: ReactNode }) {
  const value = useMemo(
    () => ({ minimalWorkbenchSheet, nativeMobileSelect }),
    [minimalWorkbenchSheet, nativeMobileSelect],
  );
  return (
    <MobileSheetScopeContext.Provider value={value}>
      {children}
    </MobileSheetScopeContext.Provider>
  );
}

export function useMobileSheetScope(): MobileSheetScope {
  return useContext(MobileSheetScopeContext);
}
