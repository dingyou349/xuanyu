import { createFileRoute } from "@tanstack/react-router";
import { useAppRouteView } from "../routes/appRouteOutletContext";

export const Route = createFileRoute("/techniques")({
  component: function TechniquesRoute() {
    return useAppRouteView("techniques");
  },
});
