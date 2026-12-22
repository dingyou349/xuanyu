import { createFileRoute } from "@tanstack/react-router";
import { useAppRouteView } from "../routes/appRouteOutletContext";

export const Route = createFileRoute("/chart/local/$localId")({
  component: function ChartLocalRoute() {
    return useAppRouteView("chart");
  },
});
