import { createFileRoute } from "@tanstack/react-router";
import { useAppRouteView } from "../routes/appRouteOutletContext";

export const Route = createFileRoute("/ai")({
  component: function AiRoute() {
    return useAppRouteView("ai");
  },
});
