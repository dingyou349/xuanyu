import { createFileRoute } from "@tanstack/react-router";
import { useAppRouteView } from "../routes/appRouteOutletContext";

export const Route = createFileRoute("/community/")({
  component: function CommunityIndexRoute() {
    return useAppRouteView("community");
  },
});
