import { createFileRoute } from "@tanstack/react-router";
import { useAppRouteView } from "../routes/appRouteOutletContext";

export const Route = createFileRoute("/lidian/")({
  component: function LidianIndexRoute() {
    return useAppRouteView("lidian");
  },
});
