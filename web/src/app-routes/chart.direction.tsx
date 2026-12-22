import { createFileRoute } from "@tanstack/react-router";
import { useAppRouteView } from "../routes/appRouteOutletContext";
import { prefetchTechniqueWorkspace } from "../routes/routePrefetch";

export const Route = createFileRoute("/chart/direction")({
  loader: () => {
    prefetchTechniqueWorkspace("astrology", undefined, "direction");
  },
  component: function ChartDirectionRoute() {
    return useAppRouteView("chart");
  },
});
