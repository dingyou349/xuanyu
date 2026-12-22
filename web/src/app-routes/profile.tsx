import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { useAppRouteView } from "../routes/appRouteOutletContext";

const profileSearchSchema = v.object({
  tab: v.optional(v.picklist(["profiles", "charts", "journal", "settings", "sages"])),
});

export type ProfileRouteSearch = v.InferOutput<typeof profileSearchSchema>;

function validateProfileSearch(search: Record<string, unknown>): ProfileRouteSearch {
  const parsed = v.safeParse(profileSearchSchema, { tab: search.tab });
  return parsed.success ? { tab: parsed.output.tab } : { tab: undefined };
}

export const Route = createFileRoute("/profile")({
  validateSearch: validateProfileSearch,
  component: function ProfileRoute() {
    const { tab } = Route.useSearch();
    return useAppRouteView("profile", { subtab: tab });
  },
});
