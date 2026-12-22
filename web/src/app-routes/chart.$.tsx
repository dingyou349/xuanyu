import { createFileRoute } from "@tanstack/react-router";
import { useAppRouteView } from "../routes/appRouteOutletContext";

export const Route = createFileRoute("/chart/$")({
  component: function ChartSplatRoute() {
    return useAppRouteView("chart");
  },
});
