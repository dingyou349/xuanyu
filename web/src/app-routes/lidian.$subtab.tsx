import { createFileRoute } from "@tanstack/react-router";
import { useAppRouteView } from "../routes/appRouteOutletContext";

export const Route = createFileRoute("/lidian/$subtab")({
  component: function LidianSubtabRoute() {
    const { subtab } = Route.useParams();
    const viewKey =
      subtab === "astrodata"
        ? "lidian-astrodata"
        : subtab === "planetarium"
          ? "lidian-planetarium"
          : subtab === "verify"
            ? "lidian-verify"
            : "lidian";
    return useAppRouteView(viewKey, viewKey === "lidian" ? { subtab } : undefined);
  },
});
