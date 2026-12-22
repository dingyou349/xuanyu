import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";
import * as v from "valibot";
import { DevToolsHost } from "../shell/DevToolsHost";

export interface AppRouterContext {
  queryClient: QueryClient;
}

const rootSearchSchema = v.object({
  modal: v.optional(v.picklist(["auth", "save"])),
  save: v.optional(v.boolean()),
});

export type AppRootSearch = v.InferOutput<typeof rootSearchSchema>;

function validateRootSearch(search: Record<string, unknown>): AppRootSearch {
  const parsed = v.safeParse(rootSearchSchema, {
    modal: search.modal === "auth" || search.modal === "save" ? search.modal : undefined,
    save: search.save === true || search.save === "true" ? true : undefined,
  });
  return parsed.success ? parsed.output : {};
}

export const Route = createRootRouteWithContext<AppRouterContext>()({
  validateSearch: validateRootSearch,
  component: RootRouteComponent,
});

function RootRouteComponent() {
  return (
    <>
      <Outlet />
      <DevToolsHost withRouter />
    </>
  );
}
