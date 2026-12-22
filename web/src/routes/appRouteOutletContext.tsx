import type { ReactNode } from "react";
import { createContext, useContext } from "react";

export type AppRouteViewKey =
  | "home"
  | "techniques"
  | "chart"
  | "ai"
  | "community"
  | "lidian"
  | "lidian-astrodata"
  | "lidian-planetarium"
  | "lidian-verify"
  | "dianji"
  | "xuanshi"
  | "profile"
  | "member"
  | "payment-return";

export interface AppRouteOutletContextValue {
  renderView: (view: AppRouteViewKey, params?: { subtab?: string; postId?: string; inviteCode?: string }) => ReactNode;
}

const AppRouteOutletContext = createContext<AppRouteOutletContextValue | null>(null);

export const AppRouteOutletProvider = AppRouteOutletContext.Provider;

export function useAppRouteView(
  view: AppRouteViewKey,
  params?: { subtab?: string; postId?: string; inviteCode?: string },
): ReactNode {
  const ctx = useContext(AppRouteOutletContext);
  if (!ctx) return null;
  return ctx.renderView(view, params);
}
